import { Chess } from 'chess.js';
import { AUTH_REPERTOIRE } from '../data/repertoire';
import type {
  AuthoredOpening, Color, CompiledMove, CompiledOpening, CompiledRepertoire,
  CompiledVariation, OutlineNode, PositionKey,
} from '../types';

export function normalizeFen(fen: string): PositionKey {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

export function makeCardId(openingId: string, side: Color, positionKey: PositionKey): string {
  return `${openingId}:${side}:${positionKey}`;
}

function play(board: Chess, san: string) {
  const move = board.move(san, { strict: true });
  if (move.san !== san) throw new Error(`Expected ${move.san}, got ${san}`);
  return { san, uci: move.from + move.to + (move.promotion ?? ''), from: move.from, to: move.to };
}

function indexMove(index: CompiledOpening['positions'], move: CompiledMove, weight: number) {
  const edges = index[move.beforeKey] ??= [];
  const existing = edges.find(edge => edge.uci === move.uci);
  if (existing) {
    existing.weight += weight;
    if (!existing.variationIds.includes(move.variationId)) existing.variationIds.push(move.variationId);
    return;
  }
  const { uci, san, afterKey, afterFen, isStudentMove, openingId, variationId, why,
    watchOut, arrows, threatArrows, acceptableAlternatives, ideaCheck } = move;
  edges.push({
    uci, san, toKey: afterKey, afterFen, isStudentMove, openingId, variationIds: [variationId],
    weight, why, watchOut, arrows, threatArrows, acceptableAlternatives, ideaCheck,
  });
}

function addLine(tree: OutlineNode[], variation: CompiledVariation) {
  let siblings = tree;
  for (const move of variation.moves) {
    let node = siblings.find(child => child.uci === move.uci);
    if (!node) {
      const { openingId, ply, turn, san, uci, beforeFen, afterFen, beforeKey, afterKey,
        isStudentMove, why, watchOut, arrows, threatArrows } = move;
      node = {
        id: `${variation.id}:${ply}`, openingId, ply, turn, san, uci, beforeFen, afterFen,
        beforeKey, afterKey, isStudentMove, why, watchOut, arrows, threatArrows,
        cardId: isStudentMove ? makeCardId(openingId, turn, beforeKey) : null,
        variationIds: [], primaryVariationId: variation.id, children: [],
      };
      siblings.push(node);
    }
    node.variationIds.push(variation.id);
    siblings = node.children;
  }
}

export function compileRepertoire(openings: AuthoredOpening[] = AUTH_REPERTOIRE): CompiledRepertoire {
  const result: CompiledRepertoire = {
    openings: [], openingById: {}, variationById: {}, globalIndex: { w: {}, b: {} },
  };
  for (const source of openings) {
    const { id: openingId, side } = source;
    if (!source.variations.length || result.openingById[openingId]) {
      throw new Error(`Empty or duplicate opening: ${openingId}`);
    }
    const positions: CompiledOpening['positions'] = {};
    const tree: OutlineNode[] = [];
    const variations = source.variations.map(line => {
      if (!line.moves.length || result.variationById[line.id]) {
        throw new Error(`Empty or duplicate variation: ${line.id}`);
      }
      const board = new Chess();
      const studentCardIds: string[] = [];
      const moves = line.moves.map((entry, i): CompiledMove => {
        const beforeFen = board.fen();
        const beforeKey = normalizeFen(beforeFen);
        const turn = board.turn();
        const isStudentMove = turn === side;
        if (isStudentMove) studentCardIds.push(makeCardId(openingId, side, beforeKey));
        try {
          const acceptableAlternatives = (entry.acceptableAlternatives ?? []).map(san => {
            const alt = play(new Chess(beforeFen), san);
            return { san, uci: alt.uci };
          });
          if (entry.trapDemo) {
            const demo = new Chess(beforeFen);
            play(demo, entry.trapDemo.wrongSan);
            for (const san of entry.trapDemo.punishment) play(demo, san);
          }
          const played = play(board, entry.san);
          const afterFen = board.fen();
          const move = {
            ...entry, ...played, ply: i + 1, turn, beforeFen, beforeKey, afterFen,
            afterKey: normalizeFen(afterFen), isStudentMove, acceptableAlternatives,
            arrows: entry.arrows ?? [], threatArrows: entry.threatArrows ?? [],
            openingId, variationId: line.id,
          };
          indexMove(positions, move, line.weight);
          indexMove(result.globalIndex[side], move, line.weight);
          return move;
        } catch (error) {
          throw new Error(`${line.id} ply ${i + 1}: ${error}`);
        }
      });
      const variation: CompiledVariation = {
        ...line, openingId, side, moves, studentCardIds, trapBadge: line.trapBadge ?? false,
        branchPly: moves.length,
      };
      result.variationById[line.id] = variation;
      addLine(tree, variation);
      return variation;
    });

    // Only the complete tree tells us where even the first line becomes unique.
    for (const line of variations) {
      let siblings = tree;
      for (const move of line.moves) {
        const node = siblings.find(child => child.uci === move.uci)!;
        if (node.variationIds.length === 1 || move.ply === line.moves.length) {
          line.branchPly = move.ply;
          node.branchLabel = line.name;
          node.spotCue = line.spotCue;
          node.frequencyLabel = line.frequencyLabel;
          node.trapBadge = line.trapBadge;
          break;
        }
        siblings = node.children;
      }
    }
    const first = variations[0].moves;
    const opening = {
      ...source, starter: source.starter ?? false, positions, variations, tree,
      signatureFen: source.signatureFen ?? first[Math.min(5, first.length - 1)].afterFen,
    };
    result.openings.push(opening);
    result.openingById[openingId] = opening;
  }
  return result;
}

let cached: CompiledRepertoire | undefined;
export function getCompiledRepertoire(): CompiledRepertoire {
  return cached ??= compileRepertoire();
}
