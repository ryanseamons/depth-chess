// Builds eval/public/items.json from two public Hugging Face datasets:
//   1. Lichess/chess-puzzles (CC0-1.0): 90 single-motif club-level puzzles, given Stockfish's winning line.
//   2. wieeii/ChessQA-Benchmark (MIT): all 100 hard semantic_embedding commentary questions.
// Usage: node eval/public/build.mjs <path-to-sources.json>
import fs from 'node:fs';
import { Chess, random } from '../lib.mjs';

const at = (f) => new URL(f, import.meta.url);
const srcPath = process.argv[2];
if (!srcPath) {
  console.error('Usage: node eval/public/build.mjs <path-to-sources.json>');
  process.exit(1);
}

const MOTIFS = [
  ['fork', 'fork', 'one piece attacks two or more enemy pieces (or king and piece) at the same time'],
  ['pin', 'pin', 'a piece cannot move (or loses material if it moves) because it shields a more valuable piece or the king behind it'],
  ['skewer', 'skewer', 'a valuable piece (or the king) is attacked and must move, exposing a piece behind it to capture'],
  ['discoveredAttack', 'discovered_attack', 'moving one piece uncovers an attack from a friendly piece behind it'],
  ['backRankMate', 'back_rank_mate', 'checkmate (or a forced mate threat) on the back rank because the king is trapped behind its own pawns'],
  ['trappedPiece', 'trapped_piece', 'an enemy piece has no safe squares left and gets won'],
];
const PER_MOTIF = 15;
const { shuffle } = random(20261231);

function toSanLine(fen, uciMoves) {
  const c = new Chess(fen);
  const bl = uciMoves[0];
  const blunder = c.move({ from: bl.slice(0, 2), to: bl.slice(2, 4), promotion: bl[4] });
  if (!blunder) return null;
  const fenAfter = c.fen();
  const sideBlunder = blunder.color === 'w' ? 'White' : 'Black';
  const sidePunish = c.turn() === 'w' ? 'White' : 'Black';
  const moveNum = Number(fen.split(' ')[5]) || 1;
  const blunderLabel = `${moveNum}${blunder.color === 'b' ? '...' : '.'} ${blunder.san}`;
  const line = [];
  for (const u of uciMoves.slice(1)) {
    const num = c.moveNumber();
    const turn = c.turn();
    const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (!mv) return null;
    line.push(turn === 'w' ? `${num}. ${mv.san}` : (line.length === 0 ? `${num}... ${mv.san}` : mv.san));
  }
  return { blunderLabel, sideBlunder, sidePunish, fenAfter, line: line.join(' ') };
}

function makeMotifPrompt(info, fen, options, alt = false) {
  const menu = options.map(([, key, desc]) => `- ${key}: ${desc}`).join('\n');
  if (!alt) {
    return `You are coaching a club player. Here is a real game position right before a mistake, the mistake played, and Stockfish's winning punishment line.

Position before the mistake (FEN): ${fen}
${info.sideBlunder} played: ${info.blunderLabel}
Position after the mistake (FEN): ${info.fenAfter}
Stockfish's punishment for ${info.sidePunish}: ${info.line}

Which single tactical motif best explains WHY Stockfish's punishment works? Pick exactly one from this list:
${menu}

Reply with only this JSON:
{"motif": "<one of the six names above>", "why": "one short sentence"}`;
  }
  return `A club player just made a mistake and Stockfish found the winning reply. Explain what kind of tactic it is.

FEN before ${info.sideBlunder}'s move: ${fen}
Move played: ${info.blunderLabel}
FEN after the move: ${info.fenAfter}
Winning line for ${info.sidePunish}: ${info.line}

Choose the single motif from this list that best describes why that line wins:
${menu}

Reply with JSON only:
{"motif": "<one of the six names above>", "why": "one short sentence"}`;
}

const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8'));

// 1. Lichess tactical motifs (15 per motif = 90 total)
const motifItems = [];
for (const [lichessTag, key] of MOTIFS) {
  const rows = (raw.lichess[lichessTag] || []).map((row) => {
    const moves = (row.Moves || '').split(' ').filter(Boolean);
    const info = moves.length >= 2 ? toSanLine(row.FEN, moves) : null;
    return info ? { row, info } : null;
  }).filter(Boolean);
  if (rows.length < PER_MOTIF) throw new Error(`Only ${rows.length} valid puzzles for ${lichessTag}`);
  for (const { row, info } of shuffle(rows).slice(0, PER_MOTIF)) {
    motifItems.push({
      id: `motif-${key}-${row.PuzzleId}`,
      test: 'motif',
      prompt: makeMotifPrompt(info, row.FEN, MOTIFS, false),
      prompt_b: makeMotifPrompt(info, row.FEN, shuffle(MOTIFS), true),
      truth: key,
      meta: {
        puzzle_id: row.PuzzleId,
        rating: row.Rating,
        popularity: row.Popularity,
        nb_plays: row.NbPlays,
        lichess_themes: row.Themes,
        blunder: info.blunderLabel,
        line: info.line,
      },
    });
  }
}

// 2. ChessQA hard commentary (all 100 semantic_embedding items)
const letters = ['A', 'B', 'C', 'D'];
const chessqaItems = raw.chessqa.map((row) => {
  const meta = JSON.parse(row.metadata_json);
  const opts = meta.options.map((text, idx) => `${letters[idx]}. ${text}`).join('\n');
  const prompt = `You are given a chess position in FEN: ${meta.fen_before}
A player makes the move: ${meta.move_uci}
Select the commentary that best describes this position and move.

Options:
${opts}

Reply with only this JSON:
{"choice": "A"}`;
  return {
    id: `chessqa-${row.task_id}`,
    test: 'chessqa',
    prompt,
    prompt_b: prompt,
    truth: row.correct_answer.trim().toUpperCase(),
    meta: {
      task_id: row.task_id,
      fen_before: meta.fen_before,
      move_uci: meta.move_uci,
    },
  };
});

const all = [...shuffle(motifItems), ...chessqaItems];
fs.writeFileSync(at('items.json'), JSON.stringify(all, null, 1));
console.log(`Wrote ${all.length} items (${motifItems.length} motif + ${chessqaItems.length} chessqa) to eval/public/items.json`);
