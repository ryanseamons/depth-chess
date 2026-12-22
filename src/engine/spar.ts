import { Chess } from 'chess.js';
import type { CompiledOpening, PositionKey, ProgressStore, UCI } from '../types';
import { getCardHeatScore } from './srs';
import { type Bot, botById, instinctMove, thinkOfMove } from './bots';
import { browserEngine } from './stockfish';
import { winChance } from './uci';

interface SparMove {
  uci: UCI;
  san: string;
  fromBook: boolean;
  variationIds: string[];
  isTrap?: boolean;
  comment?: string;
  /** The book had a reply here and they played something else. */
  surprise?: boolean;
}

function sample<T>(items: T[], weights: number[]): T {
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (const [i, weight] of weights.entries()) {
    roll -= weight;
    if (roll < 0) return items[i];
  }
  return items[items.length - 1];
}

const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Material count from one side's point of view. */
export function materialLead(fen: string, side: 'w' | 'b'): number {
  let lead = 0;
  for (const c of fen.split(' ')[0]) {
    const worth = value[c.toLowerCase() as keyof typeof value];
    if (worth) lead += (c === c.toUpperCase()) === (side === 'w') ? worth : -worth;
  }
  return lead;
}

/** When the engine can't load, a natural-looking move keeps Spar going. */
function casualMove(fen: string): SparMove | null {
  const board = new Chess(fen);
  if (board.isGameOver()) return null;
  const move = instinctMove(board);
  return { uci: move.lan, san: move.san, fromBook: false, variationIds: [] };
}

export function pickSparOpponentMove({ opening, fen, positionKey, store, allowedVariationIds }: {
  opening: CompiledOpening; fen: string; positionKey: PositionKey;
  store: ProgressStore; allowedVariationIds?: string[];
}): SparMove | null {
  const edges = opening.positions[positionKey];
  if (!edges?.length) return casualMove(fen);
  const candidates = edges.filter(edge => !edge.isStudentMove &&
    (!allowedVariationIds || edge.variationIds.some(id => allowedVariationIds.includes(id))));
  if (!candidates.length) return null;

  const counts = store.observedOpponentMoves[positionKey] ?? {};
  const observations = candidates.reduce((sum, edge) => sum + (counts[edge.uci] ?? 0), 0);
  const priorTotal = candidates.reduce((sum, edge) => sum + edge.weight, 0);
  const weaknesses = candidates.map(edge => {
    const next = store.reviews[`${opening.id}:${opening.side}:${edge.toKey}`];
    return 1 - getCardHeatScore(next) / 100;
  });
  const weaknessTotal = weaknesses.reduce((a, b) => a + b, 0);
  const weights = candidates.map((edge, i) => {
    const prior = priorTotal ? edge.weight / priorTotal : 1 / candidates.length;
    const frequency = observations ? (counts[edge.uci] ?? 0) / observations : prior;
    const weakness = weaknessTotal ? weaknesses[i] / weaknessTotal : prior;
    return 0.55 * frequency + 0.30 * prior + 0.15 * weakness;
  });
  const edge = sample(candidates, weights);
  const variationIds = edge.variationIds.filter(id => !allowedVariationIds || allowedVariationIds.includes(id));
  return {
    uci: edge.uci, san: edge.san, fromBook: true, variationIds, comment: edge.why,
    isTrap: variationIds.length > 0 && variationIds.every(id => opening.variations.some(v => v.id === id && v.trapBadge)),
  };
}

export function getBranchQuiz(opening: CompiledOpening, currentVariationId: string) {
  const current = opening.variations.find(v => v.id === currentVariationId);
  const siblings = opening.variations.filter(v => v.id !== currentVariationId);
  if (!current || siblings.length < 2) return null;
  const pickSibling = () => siblings.splice(Math.floor(Math.random() * siblings.length), 1)[0];
  const lines = [pickSibling(), pickSibling()];
  lines.splice(Math.floor(Math.random() * 3), 0, current);
  return {
    question: 'Which line is this?',
    choices: lines.map(({ id, name, spotCue }) => ({ variationId: id, name, spotCue })),
    correctVariationId: currentVariationId,
  };
}

const OPPONENT: Bot = { ...botById.gus, greed: 1.4 };
const SURPRISE = 0.2;

/** What a real opponent would do: usually your book's reply, sometimes a move the book doesn't have. */
export async function sparReply(input: Parameters<typeof pickSparOpponentMove>[0] & { offBook: boolean; ply: number }): Promise<SparMove | null> {
  const board = new Chess(input.fen);
  if (board.isGameOver()) return null;
  const booked = input.offBook ? null : pickSparOpponentMove(input);
  // The first couple of moves stay in book, so there's always an opening to play.
  if (booked?.fromBook && (input.ply < 3 || Math.random() > SURPRISE)) return booked;
  try {
    const uci = await thinkOfMove(OPPONENT, board, await browserEngine());
    if (booked?.fromBook && booked.uci === uci) return booked;
    const edge = input.offBook ? undefined : input.opening.positions[input.positionKey]?.find((e) => !e.isStudentMove && e.uci === uci);
    if (edge) return { uci, san: edge.san, fromBook: true, variationIds: edge.variationIds, comment: edge.why };
    const move = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { uci, san: move.san, fromBook: false, variationIds: [], surprise: Boolean(booked?.fromBook) };
  } catch {
    return booked ?? casualMove(input.fen);
  }
}

/** How one of your moves went: your winning chance before and after, and what the engine would have played. */
export async function judgeMove(before: string, after: string): Promise<{ from: number; to: number; best: string } | null> {
  try {
    const search = await browserEngine();
    const [best] = await search(before, { depth: 12 });
    const [reply] = await search(after, { depth: 12 });
    if (!best) return null;
    const board = new Chess(before);
    const move = board.move({ from: best.uci.slice(0, 2), to: best.uci.slice(2, 4), promotion: best.uci[4] });
    const over = new Chess(after);
    const to = over.isCheckmate() ? 100 : over.isDraw() ? 50 : 100 - winChance(reply);
    return { from: Math.round(winChance(best)), to: Math.round(to), best: move.san };
  } catch {
    return null;
  }
}
