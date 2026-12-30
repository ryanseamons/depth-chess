// Stockfish looks at every position of a finished game with the same settings, so games can be compared.
// Adapted from my earlier analyzer.
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { Engine, negate, winPct } from './engine.mjs';
import { sanOf } from './facts.mjs';
import { storyOf } from './story.mjs';
import { tagMove } from './tagger.mjs';

export const ANALYSIS_VERSION = 1;
export const DEPTH = 14;

// STOCKFISH_PATH, then anything called stockfish on the PATH, then the usual places (background services get a short PATH).
const EXE = process.platform === 'win32' ? 'stockfish.exe' : 'stockfish';
const BIN = [process.env.STOCKFISH_PATH, process.env.OFFBOOK_STOCKFISH,
  ...(process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((dir) => path.join(dir, EXE)),
  '/opt/homebrew/bin/stockfish', '/usr/local/bin/stockfish', '/usr/games/stockfish', '/usr/bin/stockfish']
  .find((file) => file && fs.statSync(file, { throwIfNoEntry: false })?.isFile());
export const engineAvailable = Boolean(BIN);

export function gradeOf(loss, isTop) {
  if (isTop) return 'Best';
  if (loss < 5) return 'Good';
  if (loss < 10) return 'Inaccuracy';
  if (loss < 20) return 'Mistake';
  return 'Blunder';
}

function phaseOf(fen, ply) {
  const pieces = fen.split(' ')[0].replace(/[^nbrqNBRQ]/g, '').length;
  if (pieces <= 6) return 'endgame';
  return ply < 20 && pieces >= 12 ? 'opening' : 'middlegame';
}

// Three quiet single-thread engines. Each search starts fresh, so the same game always gets the same answer.
class Pool {
  constructor(n) {
    this.engines = Array.from({ length: n }, () => new Engine({ threads: 1, hash: 32, bin: BIN }));
    this.free = [...this.engines];
    this.waiting = [];
    this.seq = 0;
  }
  async search(fen, multipv = 1) {
    const engine = this.free.pop() ?? (await new Promise((resolve) => this.waiting.push(resolve)));
    try {
      return await engine.analyze(fen, { multipv, depth: DEPTH, fresh: true, lane: `a${this.seq++}` });
    } finally {
      const next = this.waiting.shift();
      if (next) next(engine);
      else this.free.push(engine);
    }
  }
  quit() {
    for (const engine of this.engines) engine.quit();
  }
}

async function evaluate(pool, fen) {
  const board = new Chess(fen);
  if (board.isCheckmate()) return { line: { mate: 0, cp: null, pv: [] }, terminal: 'mate' };
  if (board.isStalemate() || board.isInsufficientMaterial()) return { line: { mate: null, cp: 0, pv: [] }, terminal: 'draw' };
  return { line: (await pool.search(fen))?.lines[0] ?? null };
}

/** The moves of a saved game with the position before and after each one. */
export function movesOf(game) {
  const board = new Chess(game.start_fen || undefined);
  return game.san.split(' ').filter(Boolean).map((san, ply) => {
    const move = board.move(san);
    return {
      ply, san: move.san, uci: move.from + move.to + (move.promotion || ''),
      by_you: move.color === game.you, fen_before: move.before, fen_after: move.after,
    };
  });
}

async function analyzeGame(game, pool) {
  const moves = movesOf(game);
  if (!moves.length) return { moves: [], story: null };
  const evals = await Promise.all([moves[0].fen_before, ...moves.map((m) => m.fen_after)].map((fen) => evaluate(pool, fen)));
  const rows = moves.map((m, i) => {
    const before = evals[i].line;
    const theirs = evals[i + 1].line;
    const mated = evals[i + 1].terminal === 'mate';
    const after = mated ? { mate: 1, cp: null } : negate(theirs);
    const best = before?.pv[0] ?? null;
    const isTop = best === m.uci || mated;
    const wb = winPct(before);
    const wa = winPct(after);
    const loss = isTop ? 0 : Math.max(0, wb - wa);
    return {
      m, best, before, after, wb, wa, loss, grade: gradeOf(loss, isTop), phase: phaseOf(m.fen_before, m.ply),
      bestSan: best ? sanOf(m.fen_before, best) : null, bestPv: (before?.pv ?? []).slice(0, 12).join(' '),
      reply: theirs?.pv?.[0] ?? null, replyPv: (theirs?.pv ?? []).slice(0, 12).join(' '),
    };
  });
  // Patterns need the move before, such as a blunder that went unpunished.
  for (let i = 0; i < rows.length; i++) rows[i].tags = await tagMove(rows[i], rows[i - 1] ?? null, pool);
  const story = storyOf(game, rows.map((r) => ({
    ply: r.m.ply, san: r.m.san, by_you: r.m.by_you, win_before: r.wb, win_after: r.wa, win_lost: r.loss,
  })), game.ended);
  return {
    story,
    moves: rows.map((r) => ({
      best: r.best, bestSan: r.bestSan, pv: r.bestPv, reply: r.replyPv,
      cp: r.after?.cp ?? null, mate: r.after?.mate ?? null, // for the side that just moved
      win: Math.round(r.wa), lost: +r.loss.toFixed(1), grade: r.grade, phase: r.phase, tag: r.tags.primary, tags: r.tags.all,
    })),
  };
}

export const AUTO = 100; // newest games per player analysed without being asked

/** Works through finished games in the background, any game someone opens first. */
export class Analyzer {
  constructor(db, log = console.log) {
    this.db = db;
    this.log = log;
    this.first = []; // [userId, gameId] someone is looking at
    this.running = false;
  }

  next() {
    while (this.first.length) {
      const [user, id] = this.first.shift();
      const game = this.db.prepare('SELECT * FROM games WHERE user_id = ? AND id = ? AND analyzed < ?').get(user, id, ANALYSIS_VERSION);
      if (game) return game;
    }
    return this.db.prepare(`SELECT * FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY played_at DESC) AS place FROM games)
      WHERE place <= ${AUTO} AND analyzed < ? AND analyzed >= 0 ORDER BY played_at DESC LIMIT 1`).get(ANALYSIS_VERSION);
  }

  /** Games still waiting for this player. */
  waiting(userId) {
    if (!engineAvailable) return 0;
    return this.db.prepare(`SELECT COUNT(*) n FROM (SELECT analyzed FROM games WHERE user_id = ? ORDER BY played_at DESC LIMIT ${AUTO})
      WHERE analyzed < ? AND analyzed >= 0`).get(userId, ANALYSIS_VERSION).n;
  }

  open(userId, gameId) {
    this.first.unshift([userId, gameId]);
    void this.run();
  }

  async run() {
    if (this.running || !engineAvailable) return;
    this.running = true;
    let pool = null;
    try {
      for (let game = this.next(); game; game = this.next()) {
        pool ??= new Pool(3);
        try {
          const result = await analyzeGame(game, pool);
          this.db.prepare('UPDATE games SET analysis = ?, story = ?, analyzed = ? WHERE user_id = ? AND id = ?')
            .run(JSON.stringify(result.moves), JSON.stringify(result.story), ANALYSIS_VERSION, game.user_id, game.id);
        } catch (error) {
          this.log(`[depth] could not analyse ${game.id}: ${error.message}`);
          this.db.prepare('UPDATE games SET analyzed = -1 WHERE user_id = ? AND id = ?').run(game.user_id, game.id);
        }
      }
    } finally {
      pool?.quit();
      this.running = false;
    }
  }
}
