import { Chess } from 'chess.js';
import type {
  CompiledRepertoire, OpeningScoutStat, ScoutGameSummary, ScoutReport,
} from '../types';

type GameInput = Pick<ScoutGameSummary, 'pgn' | 'side'> & Partial<Pick<ScoutGameSummary,
  'url' | 'endTime' | 'opponent' | 'opponentRating' | 'playerRating' | 'result' | 'timeClass'>> & { name?: string };

function summarize(input: GameInput, repertoire: CompiledRepertoire,
  observed: ScoutReport['observedOpponentMoves']): ScoutGameSummary | null {
  const board = new Chess();
  try {
    board.loadPgn(input.pgn);
  } catch {
    return null;
  }
  const moves = board.history({ verbose: true });
  if (!moves.length) return null;
  const headers = board.getHeaders();
  const { side } = input;
  const player = side === 'w' ? 'White' : 'Black';
  const opponent = side === 'w' ? 'Black' : 'White';
  const won = side === 'w' ? '1-0' : '0-1';
  const result = headers.Result === won ? 'win' : headers.Result === '1-0' || headers.Result === '0-1' ? 'loss' : 'draw';
  const eco = headers.ECO ?? '';
  const name = input.name || headers.Opening || headers.ECOUrl?.split('/').pop()?.replaceAll('-', ' ') || eco || 'Other openings';
  let matchedOpeningId: string | null = null;
  let matchedVariationId: string | null = null;
  let lastBookPly = 0;
  let firstDeviation: ScoutGameSummary['firstDeviation'] = null;

  for (const [i, move] of moves.entries()) {
    const key = move.before.split(' ').slice(0, 4).join(' ');
    const isOpponentDeviation = move.color !== side;
    const edges = repertoire.globalIndex[side][key];
    if (!edges?.length) continue;
    // Only positions in the book: that's all Spar looks at, and this is saved with their progress.
    if (isOpponentDeviation) {
      const counts = observed[key] ??= {};
      counts[move.lan] = (counts[move.lan] ?? 0) + 1;
    }
    if (firstDeviation && !firstDeviation.isOpponentDeviation) continue;
    const matches = edges.filter(edge => edge.uci === move.lan);
    const candidates = matches.length ? matches : edges;
    const preferred = candidates.find(edge => edge.openingId === matchedOpeningId);
    const edge = preferred ?? candidates.reduce((a, b) => a.weight >= b.weight ? a : b);
    const variationId: string = matchedVariationId && edge.variationIds.includes(matchedVariationId)
      ? matchedVariationId : edge.variationIds[0];
    if (matches.length) {
      if (!firstDeviation) {
        lastBookPly = i + 1;
        matchedOpeningId = edge.openingId;
        matchedVariationId = variationId;
      }
      continue;
    }
    if (firstDeviation && isOpponentDeviation) continue;
    // A different first move from either side is a different opening, not a departure from this one.
    if (i < 2) {
      matchedOpeningId = matchedVariationId = null;
      lastBookPly = 0;
      continue;
    }
    if (!matchedOpeningId && edges.some(e => e.openingId !== edge.openingId)) continue;
    matchedOpeningId = edge.openingId;
    matchedVariationId = variationId;
    firstDeviation = {
      ply: i + 1, fen: move.before, playedSan: move.san, playedUci: move.lan,
      expectedSan: edge.san, expectedUci: edge.uci, why: edge.why,
      openingId: edge.openingId, variationId, isOpponentDeviation,
    };
    lastBookPly = i;
  }
  return {
    pgn: input.pgn, side, url: input.url ?? headers.Link ?? '', endTime: input.endTime ?? 0,
    opponent: input.opponent ?? headers[opponent] ?? 'Opponent',
    opponentRating: input.opponentRating ?? (Number(headers[opponent + 'Elo']) || 0),
    playerRating: input.playerRating ?? (Number(headers[player + 'Elo']) || 0),
    result: input.result ?? result, timeClass: input.timeClass ?? 'unknown', eco,
    openingName: (matchedOpeningId && repertoire.openingById[matchedOpeningId]?.name) || name,
    matchedOpeningId, matchedVariationId, lastBookPly, firstDeviation,
  };
}

function openingStat(group: ScoutGameSummary[]): OpeningScoutStat {
  const first = group[0];
  const departures = group.filter(game => game.firstDeviation);
  const counts = new Map<string, number>();
  const key = (game: ScoutGameSummary) => game.firstDeviation?.fen.split(' ').slice(0, 4).join(' ')
    + '/' + game.firstDeviation?.playedUci;
  for (const game of departures) counts.set(key(game), (counts.get(key(game)) ?? 0) + 1);
  departures.sort((a, b) =>
    Number(a.firstDeviation?.isOpponentDeviation) - Number(b.firstDeviation?.isOpponentDeviation)
    || (counts.get(key(b)) ?? 0) - (counts.get(key(a)) ?? 0)
    || Number(b.result === 'loss') - Number(a.result === 'loss'));
  const sampleGame = departures[0] ?? group.find(game => game.result === 'loss') ?? first;
  const wins = group.filter(game => game.result === 'win').length;
  const losses = group.filter(game => game.result === 'loss').length;
  return {
    openingId: first.matchedOpeningId, name: first.openingName, side: first.side,
    games: group.length, wins, losses, draws: group.length - wins - losses,
    avgDeparturePly: departures.reduce((sum, game) => sum + (game.firstDeviation?.ply ?? 0), 0)
      / (departures.length || 1),
    sampleGame, topDeviation: sampleGame.firstDeviation,
  };
}

export function analyzePgns(pgns: GameInput[], username: string, repertoire: CompiledRepertoire): ScoutReport {
  const observedOpponentMoves: ScoutReport['observedOpponentMoves'] = {};
  const games: ScoutGameSummary[] = [];
  const groups = new Map<string, ScoutGameSummary[]>();
  for (const input of pgns) {
    const game = summarize(input, repertoire, observedOpponentMoves);
    if (!game) continue;
    games.push(game);
    const key = game.side + '/' + (game.matchedOpeningId ?? game.openingName);
    const group = groups.get(key) ?? [];
    group.push(game);
    groups.set(key, group);
  }
  const weakness = (a: OpeningScoutStat, b: OpeningScoutStat) =>
    b.losses / b.games - a.losses / a.games || b.losses - a.losses;
  const stats = [...groups.values()].map(openingStat).sort((a, b) => b.games - a.games || weakness(a, b));
  // One or two games prove nothing. Look for an opening they play often and lose more than they win.
  const enough = Math.max(3, Math.ceil(games.length * 0.08));
  const leak = stats.filter(stat => stat.games >= enough && stat.losses > stat.wins).sort(weakness)[0];
  const deviation = leak?.topDeviation;
  return {
    username, fetchedAt: Date.now(), games, totalGames: games.length, stats, observedOpponentMoves,
    biggestLeak: leak ? {
      openingId: leak.openingId, variationId: leak.sampleGame.matchedVariationId,
      headline: `${leak.name} · Lost ${leak.losses} of ${leak.games}`,
      subline: deviation
        ? `${deviation.isOpponentDeviation ? 'Your opponent' : 'You'} played ${deviation.playedSan} on move ${Math.ceil(deviation.ply / 2)}. The book move is ${deviation.expectedSan}.`
        : 'Replay the game to see where the opening went wrong.',
      sampleGame: leak.sampleGame,
    } : null,
  };
}
