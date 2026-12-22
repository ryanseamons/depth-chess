import type { Color } from '../types';
import { jsonFetch } from './sync';

export type Outcome = 'win' | 'loss' | 'draw';

export interface GameStory {
  chances: number[];
  at10: number | null;
  ahead: boolean;
  final: number;
  lists: Array<'openings' | 'wins'>;
}

export interface ListedGame {
  id: string;
  source: 'chesscom' | 'bot' | 'pasted';
  playedAt: number;
  you: Color;
  me: string | null;
  opponent: string;
  myRating: number | null;
  opponentRating: number | null;
  timeClass: string | null;
  outcome: Outcome;
  ended: string | null;
  opening: string | null;
  url: string | null;
  botId: string | null;
  helped: number;
  analyzed: boolean;
  story: GameStory | null;
  startFen: string | null;
  san: string;
}

export interface GameMove {
  san: string;
  uci: string;
  mine: boolean;
  before: string;
  after: string;
  clock: number | null;
  best?: string | null;
  bestSan?: string | null;
  pv?: string;
  reply?: string;
  win?: number;
  lost?: number;
  grade?: 'Best' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Blunder';
  phase?: string;
  tag?: string | null;
}

export interface GameDetail {
  id: string;
  analyzed: boolean;
  failed: boolean;
  moves: GameMove[];
}

export interface GamesStatus {
  chesscom: { username: string | null; checkedAt: number | null; running: boolean; added: number; error: string | null };
  waiting: number;
  engine: boolean;
  count: number;
}

/** A game finished in this browser, on its way to the server. */
export interface FinishedGame {
  id: string;
  source: 'bot' | 'pasted';
  playedAt: number;
  you: Color;
  me?: string;
  opponent: string;
  outcome: Outcome;
  ended: string;
  san: string;
  opening?: string;
  botId?: string;
  helped?: number;
  myRating?: number;
  opponentRating?: number;
  timeClass?: string;
}

/** A bot game that's still going. */
export interface GameInProgress {
  id: string;
  botId: string;
  color: Color;
  moves: string[];
  helped: number;
  startedAt: number;
}

const slot = (name: string, owner: string | null) => `offbook.${name}:${owner ?? 'guest'}`;

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows can refuse storage. The game still works, it just won't be remembered.
  }
}

export const loadGameInProgress = (owner: string | null) => read<GameInProgress | null>(slot('playing', owner), null);
export const saveGameInProgress = (owner: string | null, game: GameInProgress | null) => write(slot('playing', owner), game);

/** Finished games wait here until the server has them, so being offline or not signed in loses nothing. */
export function queueGame(owner: string | null, game: FinishedGame) {
  write(slot('outbox', owner), [...read<FinishedGame[]>(slot('outbox', owner), []), game].slice(-200));
}
export const waitingGames = (owner: string | null) => read<FinishedGame[]>(slot('outbox', owner), []);

/** Games played before giving a name go with whoever signs in. */
export function claimGuestGames(owner: string) {
  const guest = waitingGames(null);
  if (guest.length) {
    write(slot('outbox', owner), [...waitingGames(owner), ...guest]);
    write(slot('outbox', null), null);
  }
  const playing = loadGameInProgress(null);
  if (playing) {
    if (!loadGameInProgress(owner)) saveGameInProgress(owner, playing);
    saveGameInProgress(null, null);
  }
}

const sending = new Map<string, Promise<boolean>>();
export function sendGames(owner: string): Promise<boolean> {
  const running = sending.get(owner);
  if (running) return running.then(() => (waitingGames(owner).length ? sendGames(owner) : true));
  const games = waitingGames(owner).slice(0, 100);
  if (!games.length) return Promise.resolve(true);
  const job = jsonFetch('/api/games', { method: 'POST', body: JSON.stringify({ userId: owner, games }) })
    .then(() => {
      const sent = new Set(games.map((g) => g.id));
      write(slot('outbox', owner), waitingGames(owner).filter((g) => !sent.has(g.id)));
      return true;
    })
    .catch(() => false)
    .finally(() => sending.delete(owner));
  sending.set(owner, job);
  return job;
}

export const fetchGames = () => jsonFetch<GamesStatus & { games: ListedGame[] }>('/api/games');
export const fetchGamesStatus = () => jsonFetch<GamesStatus>('/api/games/status');
export const fetchGame = (id: string) => jsonFetch<GameDetail>(`/api/games/view/${encodeURIComponent(id)}`);
export const connectChesscom = (username: string) =>
  jsonFetch<GamesStatus['chesscom']>('/api/games/chesscom', { method: 'POST', body: JSON.stringify({ username }) });
export const fetchAgentLink = (renew = false) =>
  jsonFetch<{ url: string; lastRead: number | null }>(renew ? '/api/agent/renew' : '/api/agent', { method: renew ? 'POST' : 'GET' });

export interface Quality {
  moves: number;
  chanceLostPerMove: number;
  blunderPercent: number;
  mistakePercent: number;
  bestMovePercent: number;
}
export interface Tally { games: number; wins: number; losses: number; draws: number; score: number | null }
export interface PlayerStats {
  totals: { all: Tally; last30: Tally; asWhite: Tally; asBlack: Tally };
  ratings: Array<{ timeClass: string; games: number; now: number; first: number; peak: number }>;
  analysedGames: number;
  quality: Quality | null;
  phases: Record<'opening' | 'middlegame' | 'endgame', Quality | null>;
  patterns: Array<{ tag: string; label: string; times: number; games: number; chanceLost: number }>;
  winningPositions: { games: number; won: number };
  clock: { moves: number; movesIn3SecondsPercent: number; blundersIn3SecondsPercent: number | null; blunders: number } | null;
}
export const fetchStats = () => jsonFetch<PlayerStats>('/api/games/stats');
