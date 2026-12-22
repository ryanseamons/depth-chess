// Stockfish looks at every move the app teaches and fails if one gives away a real advantage.
import { Chess } from 'chess.js';
import { getCompiledRepertoire } from '../src/engine/compiler';
import { winChance } from '../src/engine/uci';
import { WORKERS, localEngine } from './local-stockfish';

const DEPTH = 15;
const LIMIT = 10; // points of winning chance, where the app starts calling a move a mistake

const jobs = new Map<string, { line: string; fen: string; san: string }>();
for (const opening of getCompiledRepertoire().openings)
  for (const variation of opening.variations) {
    const board = new Chess();
    for (const move of variation.moves) {
      if (move.isStudentMove) jobs.set(`${board.fen()} ${move.san}`, { line: `${opening.id}/${variation.id} ${board.moveNumber()}. ${move.san}`, fen: board.fen(), san: move.san });
      board.move(move.san);
    }
  }

const queue = [...jobs.values()];
const found: Array<{ line: string; lost: number; best: string }> = [];
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    const { search, quit } = localEngine();
    for (let job = queue.pop(); job; job = queue.pop()) {
      const [best] = await search(job.fen, { depth: DEPTH });
      const board = new Chess(job.fen);
      board.move(job.san);
      const lost = board.isCheckmate() ? 0 : winChance(best) - (100 - winChance((await search(board.fen(), { depth: DEPTH }))[0]));
      const bestSan = new Chess(job.fen).move({ from: best.uci.slice(0, 2), to: best.uci.slice(2, 4), promotion: best.uci[4] }).san;
      found.push({ line: job.line, lost, best: bestSan });
    }
    quit();
  })
);
found.sort((a, b) => b.lost - a.lost);
console.log(`${found.length} taught moves checked at depth ${DEPTH}. The costliest:`);
for (const f of found.slice(0, 5)) console.log(`  ${f.line}: ${f.lost.toFixed(1)} points behind ${f.best}`);
const bad = found.filter((f) => f.lost >= LIMIT);
if (bad.length) throw new Error(`${bad.length} taught move(s) lose real ground:\n${bad.map((b) => `${b.line}, better ${b.best}`).join('\n')}`);
