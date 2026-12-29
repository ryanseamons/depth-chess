export type Color = 'w' | 'b';
export type Square = string; // 'a1' .. 'h8'
export type UCI = string; // 'e2e4', 'e7e8q'
export type PositionKey = string; // Normalized FEN (first 4 fields)

export type ArrowKind = 'plan' | 'play' | 'idea' | 'threat';
export type BoardTheme = 'auto' | 'linen' | 'walnut' | 'green' | 'slate';
export type StudioEdition =
  | 'neon-noir'
  | 'gris-paper'
  | 'hades-gold'
  | 'frontier-leather'
  | 'swiss-graphite';

export interface BoardArrow {
  from: Square;
  to: Square;
  kind: ArrowKind;
}

export interface IdeaCheck {
  prompt: string;
  targetSquare: Square;
  explain: string;
}

export interface TrapDemo {
  title: string;
  wrongSan: string;
  punishment: string[]; // SAN moves showing why wrongSan fails
  lesson: string;
}

export interface AuthoredMove {
  san: string;
  why: string; // Max 2 crisp sentences naming exact squares/pieces
  watchOut?: string; // Concrete danger & punishing move
  arrows?: BoardArrow[];
  threatArrows?: BoardArrow[]; // Shown on first mistake or watch-out preview
  acceptableAlternatives?: string[]; // Sound SAN moves outside this exact line
  ideaCheck?: IdeaCheck;
  trapDemo?: TrapDemo;
}

export interface MiddlegamePlan {
  goals: [string, string, string];
  dangerSquare: Square;
  dangerNote: string;
  question: string;
  answers: [string, string, string];
  correctIndex: 0 | 1 | 2;
}

export interface AuthoredVariation {
  id: string;
  name: string;
  spotCue: string; // e.g. "Black plays ...Nf6 and hits e4"
  frequencyLabel: string; // e.g. "1 in 3 games"
  weight: number; // Beginner 700-Elo prior probability weight (0.05..1.0)
  trapBadge?: boolean;
  moves: AuthoredMove[];
  plan: MiddlegamePlan;
}

export interface AuthoredOpening {
  id: string;
  name: string;
  shortName: string;
  side: Color;
  starter?: boolean;
  eco: string[];
  tagline: string;
  goldenRules: [string, string, string];
  signatureFen?: string; // Optional override; otherwise derived from first variation ply 6
  variations: AuthoredVariation[];
}

export interface CompiledMove {
  ply: number; // 1-based ply index
  turn: Color; // Color that made this move
  san: string;
  uci: UCI;
  from: Square;
  to: Square;
  beforeFen: string;
  afterFen: string;
  beforeKey: PositionKey;
  afterKey: PositionKey;
  isStudentMove: boolean;
  why: string;
  watchOut?: string;
  arrows: BoardArrow[];
  threatArrows: BoardArrow[];
  acceptableAlternatives: Array<{ san: string; uci: UCI }>;
  ideaCheck?: IdeaCheck;
  trapDemo?: TrapDemo;
  variationId: string;
  openingId: string;
}

export interface CompiledVariation {
  id: string;
  openingId: string;
  side: Color;
  name: string;
  spotCue: string;
  frequencyLabel: string;
  weight: number;
  trapBadge: boolean;
  moves: CompiledMove[];
  branchPly: number; // Ply index where this variation splits from siblings
  plan: MiddlegamePlan;
  studentCardIds: string[]; // Canonical cardIds (`${openingId}:${side}:${beforeKey}`)
}

export interface OutlineNode {
  id: string;
  openingId: string;
  ply: number;
  turn: Color;
  san: string;
  uci: UCI;
  beforeFen: string;
  afterFen: string;
  beforeKey: PositionKey;
  afterKey: PositionKey;
  isStudentMove: boolean;
  cardId: string | null; // Non-null when student decision
  why: string;
  watchOut?: string;
  arrows: BoardArrow[];
  threatArrows: BoardArrow[];
  variationIds: string[];
  primaryVariationId: string;
  branchLabel?: string; // Set at nodes where a named variation starts
  spotCue?: string;
  frequencyLabel?: string;
  trapBadge?: boolean;
  children: OutlineNode[];
}

export interface PositionEdge {
  uci: UCI;
  san: string;
  toKey: PositionKey;
  afterFen: string;
  isStudentMove: boolean;
  openingId: string;
  variationIds: string[];
  weight: number;
  why: string;
  watchOut?: string;
  arrows: BoardArrow[];
  threatArrows: BoardArrow[];
  acceptableAlternatives: Array<{ san: string; uci: UCI }>;
  ideaCheck?: IdeaCheck;
}

export interface CompiledOpening {
  id: string;
  name: string;
  shortName: string;
  side: Color;
  starter: boolean;
  eco: string[];
  tagline: string;
  goldenRules: [string, string, string];
  signatureFen: string;
  variations: CompiledVariation[];
  tree: OutlineNode[]; // Root moves
  // Keyed by normalized positionKey (first 4 FEN fields)
  positions: Record<PositionKey, PositionEdge[]>;
}

export interface CompiledRepertoire {
  openings: CompiledOpening[];
  openingById: Record<string, CompiledOpening>;
  variationById: Record<string, CompiledVariation>;
  // Global index by side + positionKey for fast Chess.com matching
  globalIndex: {
    w: Record<PositionKey, PositionEdge[]>;
    b: Record<PositionKey, PositionEdge[]>;
  };
}

// --- Spaced Repetition & Heat ---

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';
export type HeatLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface CardReview {
  cardId: string; // `${openingId}:${side}:${beforeKey}`
  openingId: string;
  variationId: string; // Most recent variation where card was seen
  side: Color;
  positionKey: PositionKey;
  stability: number; // Days (0.1 .. 180)
  difficulty: number; // 1 .. 10
  lastReviewed: number; // epoch ms
  due: number; // epoch ms
  attempts: number;
  correct: number;
  lapses: number;
  streak: number; // independentCorrect since latest lapse
  lastMistake?: UCI;
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD local date
  reps: number;
  correct: number;
  blitzBest?: number;
}

export interface ProgressStore {
  version: 1;
  reviews: Record<string, CardReview>;
  daily: Record<string, DailyActivity>;
  blitzHighScore: number;
  soundEnabled: boolean;
  boardTheme?: BoardTheme;
  studioEdition?: StudioEdition;
  chesscomUsername: string;
  observedOpponentMoves: Record<PositionKey, Record<UCI, number>>; // From Chess.com games
  walkthroughs?: Record<string, { count: number; last: number }>; // variationId -> guided run-throughs finished
  bots?: Record<string, { games: number; wins: number }>; // games against each bot, and wins without help
  settingsAt?: number; // when sound, board or username last changed, so the newest choice wins a merge
}

// --- Chess.com Scout ---

export interface ScoutGameSummary {
  url: string;
  endTime: number; // epoch ms
  side: Color;
  opponent: string;
  opponentRating: number;
  playerRating: number;
  result: 'win' | 'loss' | 'draw';
  timeClass: string;
  pgn: string;
  eco: string;
  openingName: string;
  matchedOpeningId: string | null;
  matchedVariationId: string | null;
  lastBookPly: number;
  firstDeviation: {
    ply: number;
    fen: string;
    playedSan: string;
    playedUci: UCI;
    expectedSan: string;
    expectedUci: UCI;
    why: string;
    openingId: string;
    variationId: string;
    isOpponentDeviation: boolean;
  } | null;
}

export interface OpeningScoutStat {
  openingId: string | null;
  name: string;
  side: Color;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  avgDeparturePly: number;
  sampleGame: ScoutGameSummary;
  topDeviation: ScoutGameSummary['firstDeviation'];
}

export interface ScoutReport {
  username: string;
  fetchedAt: number;
  totalGames: number;
  stats: OpeningScoutStat[];
  biggestLeak: {
    openingId: string | null;
    variationId: string | null;
    headline: string;
    subline: string;
    sampleGame: ScoutGameSummary;
  } | null;
  games: ScoutGameSummary[];
  observedOpponentMoves: Record<PositionKey, Record<UCI, number>>;
}

export type AppView = 'dashboard' | 'studio' | 'play' | 'games';
export type StudioMode = 'guide' | 'outline' | 'learn' | 'drill' | 'blitz' | 'spar';

export interface VideoLesson {
  youtubeId: string;
  title: string;
  channel: string;
  focus: string;
}

export interface GambitCounter {
  name: string;
  threat: string;
  counter: string;
  variationId: string;
}

export interface OpeningGuide {
  openingId: string;
  whyItWorks: string[];
  benefits: [string, string, string];
  howItWorks: Array<{
    phase: string;
    title: string;
    detail: string;
  }>;
  counters: GambitCounter[];
  keyTrap?: {
    title: string;
    summary: string;
    variationId: string;
  };
  videos: VideoLesson[];
}
