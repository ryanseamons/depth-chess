import { Chess } from 'chess.js';
import type {
  Color, CompiledRepertoire, OpeningScoutStat, ScoutGameSummary, ScoutReport,
} from '../types';

type GameInput = Pick<ScoutGameSummary, 'pgn' | 'side'> & Partial<Pick<ScoutGameSummary,
  'url' | 'endTime' | 'opponent' | 'opponentRating' | 'playerRating' | 'result' | 'timeClass'>>;

interface ArchivePlayer {
  username: string;
  rating: number;
  result: string;
}

interface ArchiveGame {
  white: ArchivePlayer;
  black: ArchivePlayer;
  url: string;
  end_time: number;
  time_class: string;
  rules: string;
  pgn?: string;
}

async function fetchJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error('Couldn’t reach Chess.com. Check your connection and try again.');
  }
  if (response.status === 404) throw new Error('Chess.com couldn’t find that player. Check the username.');
  if (response.status === 429) throw new Error('Chess.com is limiting requests. Try again in a minute.');
  if (!response.ok) throw new Error('Chess.com couldn’t load your games. Try again later.');
  try {
    return await response.json();
  } catch {
    throw new Error('Chess.com sent an incomplete reply. Try again later.');
  }
}

export async function fetchChessComReport(username: string, repertoire: CompiledRepertoire): Promise<ScoutReport> {
  const name = username.trim().toLowerCase();
  if (!name) throw new Error('Enter your Chess.com username.');
  const url = `https://api.chess.com/pub/player/${encodeURIComponent(name)}/games/archives`;
  const { archives } = await fetchJson<{ archives: string[] }>(url);
  const inputs: GameInput[] = [];
  for (const archive of archives.sort().reverse().slice(0, 2)) {
    const { games } = await fetchJson<{ games: ArchiveGame[] }>(archive);
    for (const game of games.sort((a, b) => b.end_time - a.end_time)) {
      if (game.rules !== 'chess' || !game.pgn?.trim() || !game.end_time) continue;
      const white = game.white.username.toLowerCase() === name;
      const [player, opponent] = white ? [game.white, game.black] : [game.black, game.white];
      inputs.push({
        pgn: game.pgn, url: game.url, endTime: game.end_time * 1000, side: white ? 'w' : 'b',
        opponent: opponent.username, opponentRating: opponent.rating, playerRating: player.rating,
        result: player.result === 'win' ? 'win' : opponent.result === 'win' ? 'loss' : 'draw',
        timeClass: game.time_class,
      });
      if (inputs.length === 50) break;
    }
    if (inputs.length === 50) break;
  }
  return analyzePgns(inputs, name, repertoire);
}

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
  const name = headers.Opening || headers.ECOUrl?.split('/').pop()?.replaceAll('-', ' ') || eco || 'Other openings';
  let matchedOpeningId: string | null = null;
  let matchedVariationId: string | null = null;
  let lastBookPly = 0;
  let firstDeviation: ScoutGameSummary['firstDeviation'] = null;

  for (const [i, move] of moves.entries()) {
    const key = move.before.split(' ').slice(0, 4).join(' ');
    const isOpponentDeviation = move.color !== side;
    if (isOpponentDeviation) {
      const counts = observed[key] ??= {};
      counts[move.lan] = (counts[move.lan] ?? 0) + 1;
    }
    if (firstDeviation && !firstDeviation.isOpponentDeviation) continue;
    const edges = repertoire.globalIndex[side][key];
    if (!edges?.length) continue;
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
    // An unmatched first move gives no evidence for a particular opening.
    if (!matchedOpeningId && (i === 0 || edges.some(e => e.openingId !== edge.openingId))) continue;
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

export function analyzePgns(pgns: GameInput[], username: string, repertoire: CompiledRepertoire,
  isDemo = false): ScoutReport {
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
    username, fetchedAt: Date.now(), isDemo, games, totalGames: games.length, stats, observedOpponentMoves,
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

export function buildDemoScoutReport(repertoire: CompiledRepertoire): ScoutReport {
  const games: GameInput[] = [];
  const now = Date.now();
  const opponents = [
    'QueenBee', 'CastleKing', 'ChessKid42', 'KnightOwl', 'FourMoves', 'RedRook',
    'PawnPilot', 'BishopBen', 'LuckyKnight', 'CoachCat', 'SkyBlue', 'FastPawns',
    'QuietMove', 'FileOpener', 'ForkFinder', 'ChessFox', 'MiniMaster', 'CheckAgain',
  ];
  function add(name: string, eco: string, side: Color, lines: [ScoutGameSummary['result'], string][]) {
    for (const [result, line] of lines) {
      const i = games.length;
      const board = new Chess();
      for (const san of line.split(' ')) board.move(san, { strict: true });
      const score = result === 'draw' ? '1/2-1/2' : (result === 'win') === (side === 'w') ? '1-0' : '0-1';
      board.setHeader('Result', score);
      board.setHeader('Opening', name);
      board.setHeader('ECO', eco);
      board.setHeader('White', side === 'w' ? 'Sample750' : opponents[i]);
      board.setHeader('Black', side === 'b' ? 'Sample750' : opponents[i]);
      games.push({
        pgn: board.pgn(), side, result, opponent: opponents[i], opponentRating: 680 + i * 37 % 155,
        playerRating: 750 + i * 17 % 41 - 20, timeClass: i % 3 ? 'rapid' : 'blitz',
        endTime: now - (i + 1) * 19_800_000,
      });
    }
  }
  add('Early Queen Attack', 'C20', 'b', [
    ['loss', 'e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#'],
    ['loss', 'e4 e5 Qh5 Nc6 Bc4 Bc5 Qxf7#'],
    ['loss', 'e4 e5 Qh5 g6 Qxe5+ Qe7 Qxh8'],
    ['loss', 'e4 e5 Bc4 Nc6 Qf3 d6 Qxf7#'],
    ['loss', 'e4 e5 Bc4 Nc6 Qf3 Bc5 Qxf7#'],
  ]);
  add('Italian Game', 'C57', 'w', [
    ['win', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Ne7'],
    ['loss', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Ba4 h6 Nf3 e4'],
    ['win', 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O d6 Nc3 Nf6 d3 O-O Bg5 h6 Bxf6 Qxf6 Nd5'],
    ['loss', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Nc3 Nxe4 Nxe4 d5 Bd3 dxe4 Bxe4 Bd6'],
  ]);
  add('London System', 'D02', 'w', [
    ['win', 'd4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bxd6 Qxd6 Bd3 O-O O-O c5 c3'],
    ['draw', 'd4 d5 Bf4 c5 e3 Nc6 c3 Nf6 Nd2 e6 Ngf3 Bd6 Bxd6 Qxd6'],
    ['loss', 'd4 d5 Bf4 Nf6 Nc3 e6 Nb5 Na6 e3 c6 Nc3 Bd6'],
    ['win', 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Bd3 d6 O-O Nc6 c3'],
  ]);
  add('Sicilian Bowdler', 'B20', 'b', [
    ['loss', 'e4 c5 Bc4 Nc6 Qh5 g6 Qxc5 d6 Qe3 Bg7 Nf3'],
    ['win', 'e4 c5 Bc4 e6 Nf3 d5 exd5 exd5 Bb5+ Nc6 O-O Bd6'],
    ['win', 'e4 c5 Bc4 e6 Nc3 a6 a4 Nc6 Nf3 Nf6 d3 d5'],
  ]);
  add('Queen’s Gambit Declined', 'D30', 'b', [
    ['win', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Bd3 dxc4'],
    ['loss', 'd4 d5 c4 e6 Nc3 Bb4 Qa4+ Nc6 Nf3 Nf6 Bg5 O-O'],
  ]);
  return analyzePgns(games, 'Sample750', repertoire, true);
}
