import { Chess } from 'chess.js';
import type { CompiledOpening, PositionKey, ProgressStore, UCI } from '../types';
import { getCardHeatScore } from './srs';

interface SparMove {
  uci: UCI;
  san: string;
  fromBook: boolean;
  variationIds: string[];
  isTrap?: boolean;
  comment?: string;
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

function casualMove(fen: string): SparMove | null {
  const board = new Chess(fen);
  if (board.isGameOver()) return null;
  const moves = board.moves({ verbose: true });
  const weights = moves.map(move => {
    if (move.san.endsWith('#')) return 1000;
    const enemy = move.color === 'w' ? 'b' : 'w';
    const unsafe = board.isAttacked(move.to, enemy);
    const gain = move.captured ? value[move.captured] : 0;
    const risk = unsafe ? value[move.piece] : 0;
    let score = 0.25 + Math.random() * 0.35;
    if (move.promotion === 'q') score += 15;
    if (move.san.endsWith('+')) score += 3;
    if (move.san.startsWith('O-O')) score += 5;
    if (/[nb]/.test(move.piece) && /[18]/.test(move.from)) score += 2;
    if (/^[c-f][3-6]$/.test(move.to)) score += 1;
    if (gain) score += 2 + 4 * Math.max(0, gain - risk);
    return gain < risk ? score * 0.18 : score;
  });
  const move = sample(moves, weights);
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
