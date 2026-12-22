import type {
  CardReview, CompiledOpening, CompiledRepertoire, CompiledVariation, DailyActivity,
  HeatLevel, PositionKey, ProgressStore, ReviewGrade, UCI,
} from '../types';

// Each player's progress has its own slot in the browser, so two players can share one computer.
// The plain key belongs to someone who hasn't given a name yet.
const GUEST_KEY = 'offbook.progress.v1';
const LAST_KEY = 'offbook.lastPlayer';
const keyFor = (owner: string | null) => (owner ? `${GUEST_KEY}:${owner}` : GUEST_KEY);
const DAY = 86_400_000;
const dailyGoal = 5;

export function createEmptyStore(): ProgressStore {
  return {
    version: 1, reviews: {}, daily: {}, blitzHighScore: 0, soundEnabled: true,
    chesscomUsername: '', observedOpponentMoves: {}, walkthroughs: {},
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && !Object.keys(value).some(key => ['__proto__', 'prototype', 'constructor'].includes(key));
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function uci(value: unknown) {
  return typeof value === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(value);
}

function validReview(id: string, r: unknown) {
  return record(r) && nonempty(id) && r.cardId === id && nonempty(r.openingId)
    && nonempty(r.variationId) && nonempty(r.positionKey) && (r.side === 'w' || r.side === 'b')
    && typeof r.stability === 'number' && r.stability >= 0.1 && r.stability <= 180
    && typeof r.difficulty === 'number' && r.difficulty >= 1 && r.difficulty <= 10
    && count(r.lastReviewed) && count(r.due) && count(r.attempts) && count(r.correct)
    && r.correct <= r.attempts && count(r.lapses) && r.lapses <= r.attempts
    && count(r.streak) && r.streak <= r.correct && (r.lastMistake === undefined || uci(r.lastMistake));
}

function validDay(key: string, day: unknown) {
  return record(day) && day.date === key && /^\d{4}-\d\d-\d\d$/.test(key)
    && Number.isFinite(Date.parse(key)) && new Date(key).toISOString().startsWith(key)
    && count(day.reps) && count(day.correct) && day.correct <= day.reps
    && (day.blitzBest === undefined || count(day.blitzBest));
}

function validStore(data: unknown): data is ProgressStore {
  if (!record(data) || data.version !== 1 || !count(data.blitzHighScore)
    || typeof data.soundEnabled !== 'boolean' || typeof data.chesscomUsername !== 'string'
    || !record(data.reviews) || !Object.entries(data.reviews).every(([k, v]) => validReview(k, v))
    || !record(data.daily) || !Object.entries(data.daily).every(([k, v]) => validDay(k, v))
    || !record(data.observedOpponentMoves)
    || !Object.entries(data.observedOpponentMoves).every(([key, moves]) =>
      nonempty(key) && record(moves) && Object.entries(moves).every(([m, n]) => uci(m) && count(n)))
    || (data.walkthroughs !== undefined && (!record(data.walkthroughs)
      || !Object.values(data.walkthroughs).every(w => record(w) && count(w.count) && count(w.last))))
    || (data.settingsAt !== undefined && !count(data.settingsAt))
  ) return false;
  return true;
}

function parseStore(raw: string): ProgressStore | null {
  const data: unknown = JSON.parse(raw);
  return validStore(data) ? data : null;
}

export function lastPlayer(): string | null {
  try {
    return localStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
}

export function rememberPlayer(owner: string | null): void {
  try {
    if (owner) localStorage.setItem(LAST_KEY, owner);
    else localStorage.removeItem(LAST_KEY);
  } catch { /* Storage can be unavailable. */ }
}

/** Has anything worth keeping happened in this progress? */
export function hasProgress(store: ProgressStore): boolean {
  return Object.keys(store.reviews).length > 0 || Object.keys(store.daily).length > 0
    || Object.keys(store.walkthroughs ?? {}).length > 0;
}

export function clearGuestProgress(): void {
  try {
    localStorage.removeItem(GUEST_KEY);
  } catch { /* Storage can be unavailable. */ }
}

export function loadProgress(owner: string | null): ProgressStore {
  try {
    const raw = localStorage.getItem(keyFor(owner));
    if (raw) return parseStore(raw) ?? createEmptyStore();
  } catch { /* Storage can be unavailable or corrupt. */ }
  return createEmptyStore();
}

export function saveProgress(owner: string | null, store: ProgressStore): void {
  try {
    localStorage.setItem(keyFor(owner), JSON.stringify(store));
  } catch { /* Keep the session usable when storage is blocked or full. */ }
}

export function exportProgressJson(store: ProgressStore): string {
  return JSON.stringify(store, null, 2);
}

export function importProgressJson(raw: string, existing: ProgressStore):
  | { ok: true; store: ProgressStore; mergedCards: number }
  | { ok: false; error: string } {
  let data: ProgressStore | null;
  try {
    data = parseStore(raw);
  } catch {
    return { ok: false, error: 'Couldn’t read the JSON file.' };
  }
  if (!data) return { ok: false, error: 'Choose a valid Offbook v1 progress file.' };

  const reviews = { ...existing.reviews };
  let mergedCards = 0;
  for (const [id, review] of Object.entries(data.reviews)) {
    if (!Object.hasOwn(reviews, id) || reviews[id].lastReviewed < review.lastReviewed) {
      reviews[id] = review;
      mergedCards++;
    }
  }
  const daily = { ...existing.daily };
  for (const [date, day] of Object.entries(data.daily)) {
    const old = daily[date];
    daily[date] = old ? {
      date, reps: old.reps + day.reps, correct: old.correct + day.correct,
      blitzBest: Math.max(old.blitzBest ?? 0, day.blitzBest ?? 0),
    } : day;
  }
  const observedOpponentMoves = { ...existing.observedOpponentMoves };
  for (const [key, moves] of Object.entries(data.observedOpponentMoves)) {
    const merged = { ...observedOpponentMoves[key] };
    for (const [move, n] of Object.entries(moves)) merged[move] = Math.max(n, merged[move] ?? 0);
    observedOpponentMoves[key] = merged;
  }
  return { ok: true, mergedCards, store: {
    ...existing, reviews, daily, observedOpponentMoves,
    walkthroughs: { ...data.walkthroughs, ...existing.walkthroughs },
    bots: { ...data.bots, ...existing.bots },
    chesscomUsername: existing.chesscomUsername || data.chesscomUsername,
    blitzHighScore: Math.max(existing.blitzHighScore, data.blitzHighScore),
  } };
}

function localDate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function activity(store: ProgressStore, now: number): DailyActivity {
  const date = localDate(new Date(now));
  return store.daily[date] ?? { date, reps: 0, correct: 0 };
}

type ReviewParams = Pick<CardReview, 'cardId' | 'openingId' | 'variationId' | 'side' | 'positionKey'> & {
  grade: ReviewGrade; mistakeUci?: UCI; now?: number; updateSchedule?: boolean;
};

export function reviewCard(store: ProgressStore, params: ReviewParams): ProgressStore {
  const { grade, mistakeUci, now = Date.now(), updateSchedule = true, ...identity } = params;
  const day = activity(store, now);
  const success = Number(grade !== 'again');
  const daily = { ...store.daily, [day.date]: { ...day, reps: day.reps + 1, correct: day.correct + success } };
  if (!updateSchedule) return { ...store, daily };

  const prev = store.reviews[identity.cardId];
  const difficulty = prev?.difficulty ?? 5;
  const growth = 1 + (5 - difficulty) * 0.08;
  const factor = { again: 0.35, hard: 1.2 * growth, good: 2 * growth, easy: 3 * growth }[grade];
  const delta = { again: 1, hard: 0.3, good: -0.2, easy: -0.5 }[grade];
  const stability = Math.min(180, Math.max(0.1, (prev?.stability ?? 1) * factor));
  const interval = grade === 'again' ? 600_000 : stability * DAY * (grade === 'hard' ? 0.6 : 1);
  const review: CardReview = {
    ...identity, stability, difficulty: Math.min(10, Math.max(1, difficulty + delta)),
    lastReviewed: now, due: now + Math.round(interval), attempts: (prev?.attempts ?? 0) + 1,
    correct: (prev?.correct ?? 0) + success, lapses: (prev?.lapses ?? 0) + (1 - success),
    streak: success ? (prev?.streak ?? 0) + 1 : 0, lastMistake: mistakeUci ?? prev?.lastMistake,
  };
  return { ...store, daily, reviews: { ...store.reviews, [review.cardId]: review } };
}

export function getCardHeatScore(review: CardReview | undefined, now = Date.now()): number {
  if (!review?.attempts) return 0;
  const elapsed = Math.max(0, (now - review.lastReviewed) / DAY);
  const retention = Math.pow(0.9, elapsed / review.stability);
  return Math.round(100 * retention * Math.min(1, Math.max(0.25, review.streak / 4)));
}

export function getCardHeatLevel(review: CardReview | undefined, now = Date.now()): HeatLevel {
  if (!review?.attempts) return 0;
  if (review.lapses && !review.streak) return 1;
  const s = review.stability;
  const level = s < 1 ? 1 : s < 3 ? 2 : s < 10 ? 3 : s < 30 ? 4 : 5;
  return Math.max(1, level - Number(now > review.due)) as HeatLevel;
}

function quartile(values: number[]) {
  return values.sort((a, b) => a - b)[Math.ceil(values.length / 4) - 1] ?? 0;
}

export function getVariationHeat(variation: CompiledVariation, store: ProgressStore, now = Date.now()) {
  const cards = variation.studentCardIds.map(id => store.reviews[id]);
  const seen = cards.filter(card => card?.attempts);
  return {
    score: quartile(cards.map(card => getCardHeatScore(card, now))),
    level: quartile(cards.map(card => getCardHeatLevel(card, now))) as HeatLevel,
    seenCount: seen.length, totalCount: cards.length, dueCount: seen.filter(card => card.due <= now).length,
  };
}

export function getOpeningHeat(opening: CompiledOpening, store: ProgressStore, now = Date.now()) {
  const lines = opening.variations.map(v => getVariationHeat(v, store, now));
  const ids = new Set(opening.variations.flatMap(v => v.studentCardIds));
  return {
    score: Math.round(lines.reduce((sum, line) => sum + line.score, 0) / (lines.length || 1)),
    level: quartile(lines.map(line => line.level)) as HeatLevel,
    dueCount: [...ids].filter(id => store.reviews[id]?.attempts && store.reviews[id].due <= now).length,
    masteredVariations: lines.filter(line => line.level >= 4).length, totalVariations: lines.length,
  };
}

export function getDueQueue(repertoire: CompiledRepertoire, store: ProgressStore,
  filter: { openingId?: string; variationId?: string; includeNew?: boolean } = {}, now = Date.now()) {
  const queue = new Map<string, {
    cardId: string; openingId: string; variationId: string; positionKey: PositionKey;
    due: number; heatLevel: HeatLevel; isNew: boolean;
  }>();
  for (const opening of repertoire.openings) {
    if (filter.openingId && filter.openingId !== opening.id) continue;
    for (const line of opening.variations) {
      if (filter.variationId && filter.variationId !== line.id) continue;
      for (const cardId of line.studentCardIds) {
        const review = store.reviews[cardId];
        if (!review?.attempts && !filter.includeNew) continue;
        if (queue.has(cardId) || (review?.attempts && review.due > now)) continue;
        queue.set(cardId, {
          cardId, openingId: opening.id, variationId: line.id,
          positionKey: cardId.slice(`${opening.id}:${opening.side}:`.length),
          due: review?.attempts ? review.due : now, isNew: !review?.attempts,
          heatLevel: getCardHeatLevel(review, now),
        });
      }
    }
  }
  return [...queue.values()].sort(
    (a, b) =>
      (a.cardId.includes(':w:') ? 0 : 1) - (b.cardId.includes(':w:') ? 0 : 1) ||
      a.due - b.due ||
      Number(a.isNew) - Number(b.isNew)
  );
}

export function getStreakInfo(store: ProgressStore, now = Date.now()) {
  const date = new Date(now);
  const todayReps = activity(store, now).reps;
  let currentStreak = 0;
  let lastMiss = -Infinity;
  let freeMissUsedThisWeek = false;
  // Walk calendar days, including across daylight saving changes. Today is still in progress.
  for (let offset = 0; ; offset++, date.setDate(date.getDate() - 1)) {
    if ((store.daily[localDate(date)]?.reps ?? 0) >= dailyGoal) {
      currentStreak++;
      if (lastMiss > 0 && lastMiss < 7) freeMissUsedThisWeek = true;
    } else if (offset > 0) {
      if (offset - lastMiss < 7) break;
      lastMiss = offset;
    }
  }
  return { currentStreak, todayReps, dailyGoal, freeMissUsedThisWeek };
}

/** A finished guided walkthrough. It isn't recall, so it never touches the review schedule. */
export function recordWalkthrough(store: ProgressStore, variationId: string, now = Date.now()): ProgressStore {
  const prev = store.walkthroughs?.[variationId];
  return { ...store, walkthroughs: { ...store.walkthroughs, [variationId]: { count: (prev?.count ?? 0) + 1, last: now } } };
}

/** Guided moves count toward the day, and nothing else. */
export function countGuidedMove(store: ProgressStore, now = Date.now()): ProgressStore {
  const day = activity(store, now);
  return { ...store, daily: { ...store.daily, [day.date]: { ...day, reps: day.reps + 1, correct: day.correct + 1 } } };
}

export interface NextStep {
  kind: 'due' | 'walk' | 'solo' | 'spar';
  openingId: string;
  variationId: string;
}

/** The one thing to do next: due reviews, then finish a line you started, then the next new line. */
export function getNextStep(repertoire: CompiledRepertoire, store: ProgressStore, now = Date.now()): NextStep {
  const due = getDueQueue(repertoire, store, {}, now)[0];
  if (due) return { kind: 'due', openingId: due.openingId, variationId: due.variationId };
  const lines = [...repertoire.openings].sort((a, b) => Number(b.starter) - Number(a.starter))
    .flatMap(opening => opening.variations.map(variation => ({ opening, variation })));
  // "Played alone" means every one of your moves in the line has been recalled at least once.
  const solo = (v: CompiledVariation) => v.studentCardIds.every(id => store.reviews[id]?.attempts);
  const walked = (v: CompiledVariation) => Boolean(store.walkthroughs?.[v.id]);
  const step = (kind: NextStep['kind'], hit: (typeof lines)[number]): NextStep =>
    ({ kind, openingId: hit.opening.id, variationId: hit.variation.id });
  const half = lines.filter(l => walked(l.variation) && !solo(l.variation))
    .sort((a, b) => (store.walkthroughs?.[b.variation.id]?.last ?? 0) - (store.walkthroughs?.[a.variation.id]?.last ?? 0))[0];
  if (half) return step('solo', half);
  const fresh = lines.find(l => !walked(l.variation) && !solo(l.variation));
  return fresh ? step('walk', fresh) : step('spar', lines[0]);
}

export function recordBlitzScore(store: ProgressStore, score: number, now = Date.now()): ProgressStore {
  const day = activity(store, now);
  const blitzBest = Math.max(day.blitzBest ?? 0, score);
  return { ...store, blitzHighScore: Math.max(store.blitzHighScore, score),
    daily: { ...store.daily, [day.date]: { ...day, blitzBest } } };
}
