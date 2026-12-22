// Where a player stands, worked out from their games. Every number keeps its count, so a thin sample never looks like a verdict.
import { TAGS } from './tagger.mjs';
import { movesOf } from './analyze.mjs';

const round = (n, places = 0) => (n == null || Number.isNaN(n) ? null : +n.toFixed(places));
const record = (games) => {
  const count = (outcome) => games.filter((g) => g.outcome === outcome).length;
  const [wins, losses, draws] = ['win', 'loss', 'draw'].map(count);
  return { games: games.length, wins, losses, draws, score: games.length ? round((100 * (wins + draws / 2)) / games.length) : null };
};
const groupBy = (items, key) => {
  const out = new Map();
  for (const item of items) {
    const k = key(item);
    if (k == null) continue;
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(item);
  }
  return out;
};
const NOT_MISTAKES = new Set(['found-mate', 'punished', 'won-material']);

function moveQuality(moves) {
  const share = (grade) => round((100 * moves.filter((m) => m.grade === grade).length) / moves.length, 1);
  return moves.length
    ? { moves: moves.length, chanceLostPerMove: round(moves.reduce((s, m) => s + m.lost, 0) / moves.length, 1), blunderPercent: share('Blunder'), mistakePercent: share('Mistake'), bestMovePercent: share('Best') }
    : null;
}

/** Their own analysed moves, with the clock and the game each came from. */
function ownMoves(games) {
  return games.flatMap((g) => {
    const clocks = g.clocks ? JSON.parse(g.clocks) : null;
    return JSON.parse(g.analysis).flatMap((m, ply) => {
      if ((ply % 2 === 0) !== ((g.you === 'w') === !g.start_fen?.includes(' b '))) return [];
      const spent = clocks && ply >= 2 ? Math.max(0, clocks[ply - 2] - clocks[ply]) : null;
      return [{ ...m, ply, game: g, left: clocks?.[ply] ?? null, spent }];
    });
  });
}

const opening = (g) => (g.opening ? g.opening.split(' ').slice(0, 4).join(' ').replace(/\b(Opening|Game|Defense|System|Attack|Gambit)\b.*$/, '$1') : null);

export function statsOf(db, userId) {
  const all = db.prepare('SELECT * FROM games WHERE user_id = ? ORDER BY played_at').all(userId);
  const real = all.filter((g) => g.source !== 'bot');
  const bots = all.filter((g) => g.source === 'bot');
  const analysed = real.filter((g) => g.analyzed > 0 && g.analysis);
  const moves = ownMoves(analysed);
  const stories = analysed.map((g) => ({ g, story: JSON.parse(g.story ?? 'null') })).filter((x) => x.story);

  const ratings = [...groupBy(real.filter((g) => g.rated && g.my_rating && g.time_class), (g) => g.time_class)].map(([timeClass, games]) => ({
    timeClass, games: games.length, now: games.at(-1).my_rating, first: games[0].my_rating,
    peak: Math.max(...games.map((g) => g.my_rating)), thirtyGamesAgo: games.length > 30 ? games.at(-31).my_rating : null,
  })).sort((a, b) => b.games - a.games);

  const mistakes = moves.filter((m) => m.tag && !NOT_MISTAKES.has(m.tag));
  const patterns = [...groupBy(mistakes, (m) => (m.tag === 'unclear' ? null : m.tag))]
    .map(([tag, list]) => ({
      tag, label: TAGS[tag] ?? tag, times: list.length, games: new Set(list.map((m) => m.game.id)).size,
      chanceLost: round(list.reduce((s, m) => s + m.lost, 0) / list.length),
    }))
    .sort((a, b) => b.games - a.games || b.times - a.times);

  const half = Math.floor(analysed.length / 2);
  const cut = analysed[half]?.played_at;
  const timed = moves.filter((m) => m.spent != null);
  const blunders = timed.filter((m) => m.grade === 'Blunder');
  const quick = (list) => (list.length ? round((100 * list.filter((m) => m.spent <= 3).length) / list.length) : null);

  const openings = [...groupBy(real.filter(opening), (g) => `${g.you}/${opening(g)}`)]
    .map(([key, games]) => {
      const after10 = stories.filter((x) => games.includes(x.g) && x.story.at10 != null).map((x) => x.story.at10);
      return {
        color: key[0] === 'w' ? 'White' : 'Black', name: key.slice(2), ...record(games),
        chanceAfterMove10: after10.length ? round(after10.reduce((a, b) => a + b, 0) / after10.length) : null, analysed: after10.length,
      };
    })
    .sort((a, b) => b.games - a.games);

  const winning = stories.filter((x) => x.story.ahead);
  const lost = real.filter((g) => g.outcome === 'loss');
  return {
    totals: { all: record(real), last30: record(real.slice(-30)), asWhite: record(real.filter((g) => g.you === 'w')), asBlack: record(real.filter((g) => g.you === 'b')) },
    from: real[0]?.played_at ?? null, to: real.at(-1)?.played_at ?? null,
    ratings,
    analysedGames: analysed.length,
    quality: moveQuality(moves),
    phases: Object.fromEntries(['opening', 'middlegame', 'endgame'].map((p) => [p, moveQuality(moves.filter((m) => m.phase === p))])),
    trend: analysed.length >= 20 ? { older: moveQuality(moves.filter((m) => m.game.played_at < cut)), newer: moveQuality(moves.filter((m) => m.game.played_at >= cut)), gamesInEachHalf: half } : null,
    patterns,
    openings,
    winningPositions: { games: winning.length, won: winning.filter((x) => x.g.outcome === 'win').length },
    comebacks: { badOpenings: stories.filter((x) => x.story.at10 != null && x.story.at10 < 35).length, won: stories.filter((x) => x.story.at10 != null && x.story.at10 < 35 && x.g.outcome === 'win').length },
    howGamesAreLost: [...groupBy(lost, (g) => g.ended ?? 'unknown')].map(([how, games]) => ({ how, games: games.length })).sort((a, b) => b.games - a.games),
    clock: timed.length
      ? { moves: timed.length, movesIn3SecondsPercent: quick(timed), blundersIn3SecondsPercent: quick(blunders), blunders: blunders.length }
      : null,
    bots: [...groupBy(bots, (g) => g.opponent)].map(([name, games]) => ({ name, ...record(games.filter((g) => !g.helped)), withHints: games.filter((g) => g.helped).length })),
  };
}

/** The moves that cost the most, one per run of trouble, newest games first. */
export function costliest(db, userId, limit = 40) {
  const games = db.prepare('SELECT * FROM games WHERE user_id = ? AND analyzed > 0 AND analysis IS NOT NULL ORDER BY played_at DESC LIMIT 60').all(userId);
  const out = [];
  for (const g of games) {
    const analysis = JSON.parse(g.analysis);
    const taken = [];
    const costly = movesOf(g)
      .map((m) => ({ ...m, a: analysis[m.ply] }))
      .filter((m) => m.by_you && m.a && m.a.lost >= 15 && m.a.win + m.a.lost > 15)
      .sort((a, b) => b.a.lost - a.a.lost);
    for (const m of costly) {
      if (taken.length === 3) break;
      if (taken.some((t) => Math.abs(t.ply - m.ply) <= 6)) continue;
      taken.push(m);
    }
    for (const m of taken.sort((a, b) => a.ply - b.ply)) {
      out.push({
        gameId: g.id, date: new Date(g.played_at).toISOString().slice(0, 10), opponent: g.opponent, color: g.you === 'w' ? 'White' : 'Black',
        move: Math.floor(m.ply / 2) + 1, fen: m.fen_before, played: m.san, better: m.a.bestSan, betterLine: m.a.pv, punishedBy: m.a.reply,
        winningChanceBefore: Math.round(m.a.win + m.a.lost), winningChanceAfter: m.a.win, pattern: m.a.tag === 'unclear' ? null : TAGS[m.a.tag] ?? null, phase: m.a.phase,
      });
    }
    if (out.length >= limit) break;
  }
  return out;
}
