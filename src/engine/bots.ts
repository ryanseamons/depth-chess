import { Chess, type Move } from 'chess.js';
import type { Color } from '../types';
import { type Search, centipawns, winChance } from './uci';

export interface Bot {
  id: string;
  name: string;
  level: number;
  /** One line for the picker. */
  tagline: string;
  /** What to expect, shown when the game starts. */
  about: string;
  color: string;
  /** Opening lines they like, as moves from the start. */
  book: Record<Color, string[]>;
  depth: number;
  /** How far off the best move they'll wander, in points of winning chance. */
  drift: number;
  /** How often they play by instinct and don't look at what it allows. */
  careless: number;
  /** Extra pull toward taking things. */
  greed?: number;
  /** Extra pull toward early queen moves. */
  queen?: number;
}

export const BOTS: Bot[] = [
  {
    id: 'pip', name: 'Pip', level: 1, color: '#7fb069',
    tagline: 'Just learned how the pieces move',
    about: 'Pip leaves pieces loose all the time. Before each move, look for something free to take.',
    book: { w: ['e4', 'd4', 'a4', 'Nh3', 'h4'], b: [] },
    depth: 2, drift: 45, careless: 0.88,
  },
  {
    id: 'queenie', name: 'Queenie', level: 2, color: '#e06c9f',
    tagline: 'Brings the queen out right away',
    about: 'Queenie goes for a quick mate on f7 or f2. Guard that square, then chase the queen while you develop.',
    book: {
      w: ['e4 e5 Qh5 Nc6 Bc4', 'e4 e5 Bc4 Nc6 Qf3', 'e4 c5 Bc4 Nc6 Qf3', 'e4 e6 Qh5', 'e4 c6 Bc4 d5 exd5 cxd5 Qh5'],
      b: ['e4 e5 Nf3 Qf6', 'e4 e5 Nc3 Qh4', 'e4 e5 Bc4 Qh4', 'd4 e5 dxe5 Qh4', 'd4 d5 c4 e5'],
    },
    depth: 3, drift: 28, careless: 0.68, queen: 2.5,
  },
  {
    id: 'gus', name: 'Gus', level: 3, color: '#d98e4a',
    tagline: 'Takes everything he sees',
    about: 'Gus can’t resist a capture. Leave some bait that’s guarded, and count the trades before he does.',
    book: {
      w: ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5', 'd4 d5 c4 dxc4 e4', 'e4 d5 exd5 Qxd5 Nc3'],
      b: ['e4 d5 exd5 Qxd5', 'd4 d5 c4 dxc4', 'e4 e5 Nf3 Nc6 Bc4 Nd4'],
    },
    depth: 4, drift: 23, careless: 0.56, greed: 3,
  },
  {
    id: 'lonnie', name: 'Lonnie', level: 4, color: '#5b8dbf',
    tagline: 'Plays the London every single time',
    about: 'Lonnie sets up the same way in every game. A good chance to test your plan against d4.',
    book: {
      w: ['d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3', 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2', 'd4 d5 Bf4 c5 e3 Nc6 c3 Nf6 Nd2', 'd4 e6 Bf4 d5 e3'],
      b: ['e4 c6 d4 d5 e5 Bf5', 'e4 c6 d4 d5 exd5 cxd5', 'e4 c6 Nf3 d5', 'd4 d5 c4 c6', 'd4 d5 Bf4 Bf5'],
    },
    depth: 5, drift: 14, careless: 0.36,
  },
  {
    id: 'rosa', name: 'Rosa', level: 5, color: '#c9504f',
    tagline: 'Gives up pawns to attack you',
    about: 'Rosa plays gambits. Take the pawn if it’s safe, then finish developing before you go looking for more.',
    book: {
      w: ['e4 e5 f4 exf4 Nf3', 'e4 e5 d4 exd4 c3', 'e4 e5 Nf3 Nc6 d4 exd4 Bc4', 'e4 c5 d4 cxd4 c3', 'e4 e5 Nf3 d6 d4'],
      b: ['e4 e5 Nf3 d5', 'e4 e5 Nf3 f5', 'd4 e5 dxe5 Nc6', 'e4 e5 Nf3 Nc6 Bc4 Nd4', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nd4'],
    },
    depth: 6, drift: 10, careless: 0.25,
  },
  {
    id: 'dex', name: 'Dex', level: 6, color: '#8f6fd1',
    tagline: 'Fights for the win from move one',
    about: 'Dex plays the Sicilian and pushes pawns at your king. Castle early and hit back in the center.',
    book: {
      w: ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3', 'e4 e6 d4 d5 e5', 'e4 c6 d4 d5 e5', 'e4 e5 Nc3 Nf6 f4'],
      b: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6', 'e4 c5 Bc4 e6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', 'd4 Nf6 Bf4 g6'],
    },
    depth: 8, drift: 6, careless: 0.12,
  },
  {
    id: 'nora', name: 'Nora', level: 7, color: '#3fa796',
    tagline: 'Gives nothing away',
    about: 'Nora rarely drops a piece. Play solid, trade when it helps you, and wait for a real chance.',
    book: {
      w: ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4', 'd4 d5 c4 e6 Nc3 Nf6 Bg5', 'e4 c6 d4 d5 Nc3'],
      b: ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', 'd4 d5 c4 e6 Nc3 Nf6', 'd4 Nf6 Bf4 e6', 'd4 d5 Bf4 Nf6 e3 c5'],
    },
    depth: 9, drift: 3.2, careless: 0.055,
  },
  {
    id: 'stockfish', name: 'Stockfish', level: 8, color: '#9aa7b5',
    tagline: 'The strongest engine there is',
    about: 'You won’t win this one, and neither would a world champion. See how many moves you can hold on.',
    book: { w: ['e4', 'd4', 'Nf3', 'c4'], b: [] },
    depth: 14, drift: 0, careless: 0,
  },
];

export const botById = Object.fromEntries(BOTS.map((bot) => [bot.id, bot]));

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function pick<T>(items: T[], weights: number[], random: () => number): T {
  let roll = random() * weights.reduce((a, b) => a + b, 0);
  for (const [i, weight] of weights.entries()) {
    roll -= weight;
    if (roll < 0) return items[i];
  }
  return items[items.length - 1];
}

/** A move that looks natural to someone who isn't checking what it allows. */
export function instinctMove(board: Chess, random: () => number = Math.random, greed = 1): Move {
  const moves = board.moves({ verbose: true });
  const early = board.moveNumber() <= 10;
  const weights = moves.map((move) => {
    const enemy = move.color === 'w' ? 'b' : 'w';
    const unsafe = board.isAttacked(move.to, enemy);
    const gain = move.captured ? VALUE[move.captured] : 0;
    const risk = unsafe ? VALUE[move.piece] : 0;
    let score = 0.5;
    if (move.promotion) score += move.promotion === 'q' ? 20 : 0;
    if (move.san.endsWith('+')) score += 2.5;
    if (move.san.startsWith('O-O')) score += 5;
    if (early && /[nb]/.test(move.piece) && /[18]/.test(move.from[1])) score += 2.5;
    if (early && move.piece === 'p' && /^[de][3-6]$/.test(move.to)) score += 1.5;
    if (early && move.piece === 'k' && !move.san.startsWith('O-O')) score *= 0.2;
    if (gain) score += 1.5 * greed + 4 * Math.max(0, gain - risk);
    // They usually see that a big piece would be taken, just not always.
    return risk > gain ? score * (risk >= 5 ? 0.12 : 0.3) : score;
  });
  return pick(moves, weights, random);
}

/** The next move they'd play by habit, if this game still follows one of their openings. */
function bookMove(bot: Bot, history: string[], color: Color, random: () => number): string | null {
  const next = bot.book[color]
    .map((line) => line.split(' '))
    .filter((line) => line.length > history.length && history.every((san, i) => line[i] === san))
    .map((line) => line[history.length]);
  return next.length ? next[Math.floor(random() * next.length)] : null;
}

const toUci = (move: Move) => move.from + move.to + (move.promotion ?? '');

/** Choose the bot's move. `history` is the moves so far, from the normal starting position. */
export async function chooseBotMove(
  bot: Bot,
  history: string[],
  search: Search,
  random: () => number = Math.random
): Promise<string> {
  const board = new Chess();
  for (const san of history) board.move(san);

  const habit = bookMove(bot, history, board.turn(), random);
  if (habit) return toUci(board.move(habit));
  return thinkOfMove(bot, board, search, random);
}

/** A move at the bot's own level, from any position. */
export async function thinkOfMove(bot: Bot, board: Chess, search: Search, random: () => number = Math.random): Promise<string> {
  if (random() < bot.careless) {
    const mate = board.moves({ verbose: true }).find((move) => move.san.endsWith('#'));
    return toUci(mate && random() < 0.5 ? mate : instinctMove(board, random, bot.greed));
  }

  if (!bot.drift) return (await search(board.fen(), { depth: bot.depth }))[0].uci;

  const lines = await search(board.fen(), { depth: bot.depth, multipv: 14 });
  const best = lines[0];
  const early = board.moveNumber() <= 8;
  const legal = new Map(board.moves({ verbose: true }).map((move) => [toUci(move), move]));
  const weights = lines.map((line) => {
    // Winning chance goes flat when a side is far ahead, so a little plain material counts too.
    const loss = winChance(best) - winChance(line) + Math.min(20, (centipawns(best) - centipawns(line)) / 60);
    const move = legal.get(line.uci);
    let weight = Math.exp(-Math.max(0, loss) / bot.drift);
    if (bot.greed && move?.captured) weight *= bot.greed;
    if (bot.queen && early && move?.piece === 'q') weight *= bot.queen;
    return weight;
  });
  return pick(lines, weights, random).uci;
}
