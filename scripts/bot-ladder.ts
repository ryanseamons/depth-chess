// Checks that each bot is stronger than the one below it, and how costly its moves are next to real games.
// Needs a local Stockfish: brew install stockfish. Run: npm run verify:bots
import { Chess } from 'chess.js';
import { BOTS, type Bot, chooseBotMove } from '../src/engine/bots';
import { winChance } from '../src/engine/uci';
import { WORKERS, localEngine } from './local-stockfish';

const GAMES = Number(process.argv[2] ?? 16);

for (const bot of BOTS)
  for (const color of ['w', 'b'] as const)
    for (const line of bot.book[color]) {
      const board = new Chess();
      for (const san of line.split(' ')) board.move(san, { strict: true });
    }

const loss = new Map(BOTS.map((bot) => [bot.id, { sum: 0, n: 0, blunders: 0 }]));
const score = new Map<string, number>();
const jobs: Array<{ low: Bot; high: Bot; highIsWhite: boolean }> = [];
// Name a bot to check only that one against the bot below it: npm run verify:bots 40 dex
const only = process.argv[3];
for (let i = 1; i < BOTS.length; i++)
  if (!only || BOTS[i].id === only)
  for (let g = 0; g < (BOTS[i].drift ? GAMES : 4); g++) jobs.push({ low: BOTS[i - 1], high: BOTS[i], highIsWhite: g % 2 === 0 });

async function worker() {
  const { search, quit } = localEngine();
  for (let job = jobs.pop(); job; job = jobs.pop()) {
    const { low, high, highIsWhite } = job;
    const board = new Chess();
    let before = 50;
    while (!board.isGameOver() && board.history().length < 110) {
      const bot = (board.turn() === 'w') === highIsWhite ? high : low;
      const uci = await chooseBotMove({ ...bot, depth: Math.min(bot.depth, 11) }, board.history(), search);
      board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (board.isGameOver()) break;
      const after = 100 - winChance((await search(board.fen(), { depth: 8 }))[0]);
      const lost = Math.max(0, before - after);
      if (board.history().length > 6) {
        const tally = loss.get(bot.id)!;
        tally.sum += lost; tally.n++; if (lost >= 20) tally.blunders++;
      }
      before = 100 - after;
    }
    const highWon = board.isCheckmate() ? ((board.turn() === 'b') === highIsWhite ? 1 : 0)
      : board.isGameOver() ? 0.5 : ((before > 50) === ((board.turn() === 'w') === highIsWhite) ? 1 : 0);
    score.set(high.id, (score.get(high.id) ?? 0) + highWon);
  }
  quit();
}
await Promise.all(Array.from({ length: WORKERS }, worker));

let bad = 0;
const played = BOTS.filter((bot) => loss.get(bot.id)!.n);
for (const bot of played) {
  const i = score.has(bot.id) || !only ? BOTS.indexOf(bot) : 0;
  const { sum, n, blunders } = loss.get(bot.id)!;
  const beat = i ? Math.round((100 * (score.get(bot.id) ?? 0)) / (bot.drift ? GAMES : 4)) : null;
  if (beat !== null && beat < 55) bad++;
  console.log(`${bot.level} ${bot.name.padEnd(10)} loses ${(sum / n).toFixed(1)} per move, ${((100 * blunders) / n).toFixed(0)}% blunders${beat === null ? '' : `, scores ${beat}% against ${BOTS[i - 1].name}`}`);
}
if (bad) throw new Error(`${bad} bot(s) aren’t clearly stronger than the one below.`);
