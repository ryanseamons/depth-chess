// One merge for the browser and the server. Merging never drops a review, a day or a walkthrough,
// so a stale tab or a device that was offline can't erase anything.

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** @param {any} a @param {any} b */
export function mergeStores(a, b) {
  if (!a) return b;
  if (!b) return a;

  const reviews = { ...obj(a.reviews) };
  for (const [id, r] of Object.entries(obj(b.reviews))) {
    const prev = reviews[id];
    const newer = !prev || (r.lastReviewed ?? 0) > (prev.lastReviewed ?? 0)
      || ((r.lastReviewed ?? 0) === (prev.lastReviewed ?? 0) && (r.attempts ?? 0) > (prev.attempts ?? 0));
    if (newer) reviews[id] = r;
  }

  const daily = { ...obj(a.daily) };
  for (const [date, day] of Object.entries(obj(b.daily))) {
    const prev = daily[date];
    if (!prev) {
      daily[date] = day;
      continue;
    }
    const best = Math.max(prev.blitzBest || 0, day.blitzBest || 0);
    const reps = Math.max(prev.reps || 0, day.reps || 0);
    daily[date] = {
      date,
      reps,
      correct: Math.min(reps, Math.max(prev.correct || 0, day.correct || 0)),
      ...(best ? { blitzBest: best } : {}),
    };
  }

  const observedOpponentMoves = { ...obj(a.observedOpponentMoves) };
  for (const [key, moves] of Object.entries(obj(b.observedOpponentMoves))) {
    const merged = { ...observedOpponentMoves[key] };
    for (const [uci, n] of Object.entries(obj(moves))) merged[uci] = Math.max(merged[uci] || 0, n || 0);
    observedOpponentMoves[key] = merged;
  }

  const walkthroughs = { ...obj(a.walkthroughs) };
  for (const [id, w] of Object.entries(obj(b.walkthroughs))) {
    const prev = walkthroughs[id];
    walkthroughs[id] = prev
      ? { count: Math.max(prev.count || 0, w.count || 0), last: Math.max(prev.last || 0, w.last || 0) }
      : w;
  }

  const bots = { ...obj(a.bots) };
  for (const [id, n] of Object.entries(obj(b.bots))) {
    const prev = obj(bots[id]);
    bots[id] = { games: Math.max(prev.games || 0, n.games || 0), wins: Math.max(prev.wins || 0, n.wins || 0) };
  }

  // Settings move together: the side that changed them last wins.
  const settings = (b.settingsAt ?? 0) >= (a.settingsAt ?? 0) ? b : a;
  const fallback = settings === b ? a : b;
  return {
    version: 1,
    reviews,
    daily,
    walkthroughs,
    ...(Object.keys(bots).length ? { bots } : {}),
    blitzHighScore: Math.max(a.blitzHighScore || 0, b.blitzHighScore || 0),
    soundEnabled: settings.soundEnabled ?? fallback.soundEnabled ?? true,
    ...(settings.boardTheme ?? fallback.boardTheme ? { boardTheme: settings.boardTheme ?? fallback.boardTheme } : {}),
    ...(settings.studioEdition ?? fallback.studioEdition ? { studioEdition: settings.studioEdition ?? fallback.studioEdition } : {}),
    chesscomUsername: settings.chesscomUsername || fallback.chesscomUsername || '',
    ...(settings.settingsAt ? { settingsAt: settings.settingsAt } : {}),
    observedOpponentMoves,
  };
}
