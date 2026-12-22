// Every game a player has: imported from Chess.com, played against a bot here, or pasted in.
import crypto from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Chess, DEFAULT_POSITION } from 'chess.js';

const USER_AGENT = 'offbook-local/1.0 (personal study tool)';
const DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);
const MAX_GAMES = 3000;
const HOUR = 3_600_000;

export function createTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS games (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      source TEXT NOT NULL,          -- chesscom, bot or pasted
      played_at INTEGER NOT NULL,
      you TEXT NOT NULL,             -- w or b
      me TEXT,
      opponent TEXT,
      my_rating INTEGER,
      opponent_rating INTEGER,
      time_class TEXT,
      rated INTEGER,
      outcome TEXT NOT NULL,         -- win, loss or draw
      ended TEXT,                    -- checkmated, resigned, timeout, abandoned, agreed...
      opening TEXT,
      url TEXT,
      start_fen TEXT,
      san TEXT NOT NULL,
      clocks TEXT,                   -- { left: seconds left after each move, inc: seconds added per move }; not for daily games
      bot_id TEXT,
      helped INTEGER NOT NULL DEFAULT 0,
      analyzed INTEGER NOT NULL DEFAULT 0,
      analysis TEXT,
      story TEXT,
      PRIMARY KEY (user_id, id)
    );
    CREATE INDEX IF NOT EXISTS games_newest ON games(user_id, played_at DESC);
    CREATE TABLE IF NOT EXISTS chesscom (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      username TEXT NOT NULL,
      checked_at INTEGER NOT NULL DEFAULT 0,
      months TEXT NOT NULL DEFAULT '[]'  -- finished months already read
    );
    CREATE TABLE IF NOT EXISTS agent_links (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      last_read INTEGER
    );
  `);
}

const COLUMNS = ['user_id', 'id', 'source', 'played_at', 'you', 'me', 'opponent', 'my_rating', 'opponent_rating', 'time_class', 'rated',
  'outcome', 'ended', 'opening', 'url', 'start_fen', 'san', 'clocks', 'bot_id', 'helped'];

/** Adds a game unless it's already there. */
export function addGame(db, game) {
  return db.prepare(`INSERT INTO games (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')}) ON CONFLICT DO NOTHING`)
    .run(...COLUMNS.map((c) => game[c] ?? (c === 'helped' ? 0 : null))).changes > 0;
}

const text = (value, max) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null);

/** A game sent by the page. Replays it, so only a legal game gets in. */
export function gameFromPage(userId, body) {
  if (!['bot', 'pasted'].includes(body?.source) || !['w', 'b'].includes(body.you)) throw new Error('That game is missing something.');
  const board = new Chess();
  const san = String(body.san ?? '').split(' ').filter(Boolean).slice(0, 600);
  if (!san.length) throw new Error('That game has no moves.');
  for (const move of san) board.move(move);
  if (!['win', 'loss', 'draw'].includes(body.outcome)) throw new Error('That game has no result.');
  return {
    user_id: userId, id: `${body.source}:${text(body.id, 60) ?? crypto.randomUUID()}`, source: body.source,
    played_at: Math.min(Date.now(), Number(body.playedAt) || Date.now()), you: body.you, me: text(body.me, 60),
    opponent: text(body.opponent, 60) ?? 'Opponent', outcome: body.outcome, ended: text(body.ended, 30), opening: text(body.opening, 120),
    san: board.history().join(' '), bot_id: text(body.botId, 30), helped: Math.max(0, Math.min(999, Number(body.helped) || 0)),
    my_rating: Number(body.myRating) || null, opponent_rating: Number(body.opponentRating) || null, time_class: text(body.timeClass, 20),
  };
}

async function getJson(url) {
  for (let retry = 0; ; retry++) {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20_000) });
    if (response.status === 429 && retry < 3) {
      await response.body?.cancel();
      await delay(Math.max(2000 * 2 ** retry, (Number(response.headers.get('retry-after')) || 0) * 1000));
      continue;
    }
    if (response.status === 404) throw new Error('Chess.com couldn’t find that player. Check the spelling.');
    if (!response.ok) throw new Error('Chess.com couldn’t send the games. Try again later.');
    return response.json();
  }
}

function fromChesscom(userId, username, game) {
  const you = game.white?.username?.toLowerCase() === username ? 'w' : game.black?.username?.toLowerCase() === username ? 'b' : null;
  if (!you || game.rules !== 'chess' || !game.pgn || !game.end_time) return null;
  const [me, them] = you === 'w' ? [game.white, game.black] : [game.black, game.white];
  const outcome = me.result === 'win' ? 'win' : them.result === 'win' ? 'loss' : DRAWS.has(me.result) ? 'draw' : null;
  if (!outcome) return null;
  const custom = game.initial_setup && game.initial_setup !== DEFAULT_POSITION ? game.initial_setup : null;
  const board = new Chess();
  board.loadPgn(custom
    ? `[SetUp "1"]\n[FEN "${custom}"]\n${game.pgn.replace(/^\s*\[(?:SetUp|FEN)\s+"[^"\r\n]*"\]\s*$/gmi, '')}`
    : game.pgn);
  const san = board.history();
  if (!san.length) return null;
  const clocks = [...game.pgn.matchAll(/\[%clk (\d+):(\d+):([\d.]+)\]/g)].map(([, h, m, s]) => Math.round(+h * 3600 + +m * 60 + +s));
  const slug = board.getHeaders().ECOUrl?.split('/').pop();
  return {
    user_id: userId, id: `chesscom:${game.uuid || String(game.url).split('/').pop()}`, source: 'chesscom', played_at: game.end_time * 1000,
    you, me: me.username, opponent: them.username, my_rating: me.rating ?? null, opponent_rating: them.rating ?? null,
    time_class: game.time_class ?? null, rated: game.rated ? 1 : 0, outcome,
    ended: outcome === 'win' ? them.result : me.result,
    // "Italian-Game-Two-Knights-Defense-4.Ng5-d5" reads better without the move list on the end.
    opening: slug ? slug.replace(/-(?:with-)?\d+[.-].*$/, '').replaceAll('-', ' ').trim() || null : null,
    url: game.url, start_fen: custom, san: san.join(' '), // Daily games report days, not a running clock.
    clocks: game.time_class !== 'daily' && clocks.length === san.length ? JSON.stringify({ left: clocks, inc: Number(String(game.time_control).split('+')[1]) || 0 }) : null,
  };
}

/** Brings in Chess.com games, newest month first, and looks for new ones about once an hour. */
export class Importer {
  constructor(db, onGames) {
    this.db = db;
    this.onGames = onGames;
    this.jobs = new Map(); // user id -> { running, added, error }
  }

  link(userId) {
    return this.db.prepare('SELECT * FROM chesscom WHERE user_id = ?').get(userId) ?? null;
  }

  status(userId) {
    const link = this.link(userId);
    const job = this.jobs.get(userId);
    return { username: link?.username ?? null, checkedAt: link?.checked_at || null, running: Boolean(job?.running), added: job?.added ?? 0, error: job?.error ?? null };
  }

  async connect(userId, rawName) {
    const username = String(rawName ?? '').trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9_-]{2,40}$/.test(username)) throw new Error('Enter a Chess.com username.');
    const link = this.link(userId);
    if (link?.username !== username) {
      if (this.jobs.get(userId)?.running) throw new Error('Still bringing in the last player’s games. Try again in a minute.');
      const { archives } = await getJson(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`);
      if (!archives?.length) throw new Error('That player hasn’t finished any games on Chess.com yet.');
      // A different name means different games. The old ones can be imported again any time.
      if (link) this.db.prepare("DELETE FROM games WHERE user_id = ? AND source = 'chesscom'").run(userId);
      this.db.prepare(`INSERT INTO chesscom (user_id, username) VALUES (?, ?)
        ON CONFLICT(user_id) DO UPDATE SET username = excluded.username, checked_at = 0, months = '[]'`).run(userId, username);
    }
    void this.run(userId);
  }

  /** Called whenever someone looks at their games. */
  refresh(userId) {
    const link = this.link(userId);
    if (link && Date.now() - link.checked_at > HOUR) void this.run(userId);
  }

  async run(userId) {
    if (this.jobs.get(userId)?.running) return;
    const job = { running: true, added: 0, error: null };
    this.jobs.set(userId, job);
    const { username, months } = this.link(userId);
    const read = new Set(JSON.parse(months));
    const thisMonth = new Date().toISOString().slice(0, 7);
    try {
      const { archives } = await getJson(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`);
      let total = this.db.prepare("SELECT COUNT(*) n FROM games WHERE user_id = ? AND source = 'chesscom'").get(userId).n;
      for (const url of archives.sort().reverse()) {
        const month = url.split('/').slice(-2).join('-');
        if (read.has(month)) continue;
        if (total >= MAX_GAMES) break;
        const { games } = await getJson(url);
        for (const raw of games.reverse()) {
          let game = null;
          try {
            game = fromChesscom(userId, username, raw);
          } catch { /* one broken record shouldn't stop the rest */ }
          if (game && addGame(this.db, game)) { job.added++; total++; }
        }
        if (month < thisMonth) {
          read.add(month);
          this.db.prepare('UPDATE chesscom SET months = ? WHERE user_id = ?').run(JSON.stringify([...read]), userId);
        }
        this.onGames();
      }
    } catch (error) {
      job.error = error.name === 'TimeoutError' || error instanceof TypeError ? 'Chess.com didn’t answer. Your saved games are still here.' : error.message;
    }
    this.db.prepare('UPDATE chesscom SET checked_at = ? WHERE user_id = ?').run(Date.now(), userId);
    job.running = false;
    this.onGames();
  }
}
