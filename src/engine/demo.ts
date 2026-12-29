import type { CardReview, Color, CompiledRepertoire, ProgressStore, ScoutReport } from '../types';
import { analyzePgns } from './chesscom';
import { createEmptyStore } from './srs';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === '1';

const SAMPLE_GAMES: Array<{ side: Color; opponent: string; oppRating: number; result: 'win' | 'loss' | 'draw'; pgn: string }> = [
  { side: 'b', opponent: 'QueenBee740', oppRating: 745, result: 'loss', pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#' },
  { side: 'b', opponent: 'EarlyQ_720', oppRating: 720, result: 'loss', pgn: '1. e4 e5 2. Qh5 g6 3. Qxe5+ Qe7 4. Qxh8' },
  { side: 'b', opponent: 'Scholar99', oppRating: 710, result: 'loss', pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#' },
  { side: 'w', opponent: 'PianoClub', oppRating: 760, result: 'win', pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O' },
  { side: 'w', opponent: 'KnightJump', oppRating: 755, result: 'loss', pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nf3 Qxg2' },
  { side: 'w', opponent: 'PyramidFan', oppRating: 780, result: 'win', pgn: '1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 c5 5. c3 Nc6 6. Nbd2' },
  { side: 'w', opponent: 'CenterPush', oppRating: 770, result: 'draw', pgn: '1. d4 d5 2. Bf4 c5 3. e3 Nc6 4. c3 Nf6 5. Nd2 e6 6. Ngf3' },
  { side: 'b', opponent: 'Bowdler730', oppRating: 730, result: 'loss', pgn: '1. e4 c5 2. Bc4 Nc6 3. Nf3 e6 4. O-O a6 5. Nc3 d5 6. exd5 exd5 7. Nxd5' },
  { side: 'b', opponent: 'QueenGambit7', oppRating: 765, result: 'win', pgn: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7' },
];

export function buildDemoScoutReport(repertoire: CompiledRepertoire): ScoutReport {
  const now = Date.now();
  return analyzePgns(
    SAMPLE_GAMES.map((g, idx) => ({
      pgn: g.pgn,
      side: g.side,
      url: `demo:${idx + 1}`,
      endTime: now - (idx + 1) * 86_400_000,
      opponent: g.opponent,
      opponentRating: g.oppRating,
      playerRating: 750,
      result: g.result,
      timeClass: 'rapid',
    })),
    'Sample750',
    repertoire
  );
}

function localDateOffset(daysAgo: number, now: number): string {
  const d = new Date(now - daysAgo * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Seeds a realistic, visually alive starter state for first-time static demo visitors:
 * - Warm thermal heat across 3 starter openings (Italian, Open Game, London)
 * - 12 learned moves so 60s Blitz is unlocked right away
 * - 3 reps due right now so "Start reps" works in one click
 * - Pip beaten on the bot ladder so the progression feels real
 */
export function seedDemoStore(repertoire: CompiledRepertoire, now = Date.now()): ProgressStore {
  const store = createEmptyStore();
  const reviews: Record<string, CardReview> = {};

  const seedVariation = (
    openingId: string,
    variationId: string,
    count: number,
    stability: number,
    streak: number,
    makeDueIndices: number[] = []
  ) => {
    const op = repertoire.openingById[openingId];
    const v = op?.variations.find((item) => item.id === variationId);
    if (!op || !v) return;
    const studentMoves = v.moves.filter((m) => m.isStudentMove).slice(0, count);
    studentMoves.forEach((mv, idx) => {
      const cardId = `${op.id}:${op.side}:${mv.beforeKey}`;
      const isDue = makeDueIndices.includes(idx);
      const lastReviewed = now - (isDue ? 2.5 : 0.4) * 86_400_000;
      const due = isDue ? now - 3_600_000 : now + stability * 86_400_000;
      reviews[cardId] = {
        cardId,
        openingId: op.id,
        variationId: v.id,
        side: op.side,
        positionKey: mv.beforeKey,
        stability,
        difficulty: 4.5,
        lastReviewed,
        due,
        attempts: streak + 1,
        correct: streak + 1,
        lapses: 0,
        streak,
      };
    });
  };

  // Italian Giuoco Piano -> Hot orange, 1 card due; Two Knights -> Active magenta
  seedVariation('italian-game', 'giuoco-piano', 6, 16, 5, [4]);
  seedVariation('italian-game', 'two-knights-quiet', 6, 6.5, 3, []);
  // London Classical -> Warming purple, 1 card due
  seedVariation('london-system', 'london-classical', 6, 2.2, 2, [2]);
  // Open Game Early Queen -> Active magenta, 1 card due; Scholar's Mate walked through
  seedVariation('open-game-survival', 'early-queen', 6, 6.5, 3, [3]);

  const today = localDateOffset(0, now);
  const yesterday = localDateOffset(1, now);
  const twoDaysAgo = localDateOffset(2, now);

  store.reviews = reviews;
  store.walkthroughs = {
    'giuoco-piano': { count: 1, last: now - 86_400_000 },
    'scholars-mate': { count: 1, last: now - 43_200_000 },
  };
  store.daily = {
    [twoDaysAgo]: { date: twoDaysAgo, reps: 7, correct: 6 },
    [yesterday]: { date: yesterday, reps: 9, correct: 8, blitzBest: 140 },
    [today]: { date: today, reps: 3, correct: 3 },
  };
  store.blitzHighScore = 140;
  store.bots = { pip: { games: 1, wins: 1 } };
  store.studioEdition = 'neon-noir';
  store.boardTheme = 'auto';
  store.settingsAt = now;
  return store;
}
