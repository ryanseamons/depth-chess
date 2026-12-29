import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Check, Flag, Lightbulb, RotateCcw, Swords, Undo2 } from 'lucide-react';
import type { BoardArrow, BoardTheme, Color, CompiledRepertoire, ProgressStore, Square } from '../types';
import { BOTS, type Bot, botById, chooseBotMove } from '../engine/bots';
import { IS_STATIC_DEMO } from '../engine/demo';
import { browserEngine } from '../engine/stockfish';
import {
  type FinishedGame, type GameInProgress, type Outcome, loadGameInProgress, queueGame, saveGameInProgress,
} from '../engine/games';
import { playSound } from '../utils/sound';
import { ChessBoard } from './ChessBoard';
import { MoveList } from './MoveList';

interface PlayViewProps {
  owner: string | null;
  playerName: string | null;
  repertoire: CompiledRepertoire;
  store: ProgressStore;
  boardTheme: BoardTheme;
  onUpdateStore: (updater: (prev: ProgressStore) => ProgressStore) => void;
  /** A finished game is waiting to be saved. */
  onFinished: () => void;
  onReview: (gameId: string) => void;
}

const replay = (moves: string[]) => {
  const board = new Chess();
  for (const san of moves) board.move(san);
  return board;
};

function ending(board: Chess, color: Color): { outcome: Outcome; ended: string } | null {
  if (!board.isGameOver()) return null;
  if (board.isCheckmate()) return { outcome: board.turn() === color ? 'loss' : 'win', ended: 'checkmated' };
  const ended = board.isStalemate() ? 'stalemate' : board.isInsufficientMaterial() ? 'insufficient' : board.isThreefoldRepetition() ? 'repetition' : '50move';
  return { outcome: 'draw', ended };
}

const DRAW_WHY: Record<string, string> = {
  stalemate: 'Stalemate: no legal moves, but no check.',
  insufficient: 'Neither side has enough pieces left to checkmate.',
  repetition: 'The same position came up three times.',
  '50move': 'Fifty moves went by without a capture or a pawn move.',
};

const BOT_META: Record<string, { piece: string; rating: string; style: string }> = {
  pip: { piece: 'wP', rating: '~450', style: 'Beginner' },
  queenie: { piece: 'wQ', rating: '~600', style: 'Early Queen' },
  gus: { piece: 'wN', rating: '~750', style: 'Captures' },
  lonnie: { piece: 'wB', rating: '~900', style: 'London System' },
  rosa: { piece: 'wR', rating: '~1050', style: 'Gambits' },
  dex: { piece: 'bN', rating: '~1250', style: 'Tactical' },
  nora: { piece: 'bQ', rating: '~1500', style: 'Solid' },
  stockfish: { piece: 'bK', rating: '2800+', style: 'Max Engine' },
};

export function BotFace({ bot, size = 44 }: { bot: Bot; size?: number }) {
  const meta = BOT_META[bot.id];
  return (
    <span className="bot-face" style={{ background: bot.color, width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {meta ? (
        <img src={`/pieces/${meta.piece}.svg`} alt="" className="bot-face-piece" draggable={false} />
      ) : (
        bot.name[0]
      )}
    </span>
  );
}

export function PlayView({ owner, playerName, repertoire, store, boardTheme, onUpdateStore, onFinished, onReview }: PlayViewProps) {
  const [game, setGame] = useState<GameInProgress | null>(() => loadGameInProgress(owner));
  const [result, setResult] = useState<{ outcome: Outcome; ended: string } | null>(null);
  const [color, setColor] = useState<Color | 'random'>('w');
  const [flipped, setFlipped] = useState(false);
  const [hint, setHint] = useState<BoardArrow[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [resigning, setResigning] = useState(false);
  const [retry, setRetry] = useState(0);
  const gameRef = useRef(game);
  gameRef.current = game;

  const bot = game ? botById[game.botId] ?? BOTS[0] : null;
  const board = useMemo(() => replay(game?.moves ?? []), [game?.moves]);
  const last = board.history({ verbose: true }).at(-1);
  const myTurn = Boolean(game && !result && board.turn() === game.color);

  // Someone else picked their name: show their game, not the last player's.
  const ownerRef = useRef(owner);
  useEffect(() => {
    if (ownerRef.current === owner) return;
    ownerRef.current = owner;
    setGame(loadGameInProgress(owner));
    setResult(null);
  }, [owner]);

  // Warm the engine up while they pick someone to play.
  useEffect(() => {
    browserEngine().catch(() => {});
  }, []);

  const start = (picked: Bot, side: Color | 'random' = color) => {
    const mine: Color = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    const next: GameInProgress = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, botId: picked.id, color: mine, moves: [], helped: 0, startedAt: Date.now(),
    };
    setGame(next);
    saveGameInProgress(owner, next);
    setResult(null);
    setFlipped(false);
    setHint([]);
    setNote(null);
    setError(null);
    setResigning(false);
    window.scrollTo(0, 0);
  };

  const finish = useCallback(
    (done: GameInProgress, end: { outcome: Outcome; ended: string }) => {
      const against = botById[done.botId];
      setResult(end);
      setResigning(false);
      saveGameInProgress(owner, null);
      playSound(end.outcome === 'win' ? 'correct' : 'move');
      const finished: FinishedGame = {
        id: done.id, source: 'bot', playedAt: Date.now(), you: done.color, me: playerName ?? undefined, opponent: against.name, botId: against.id,
        outcome: end.outcome, ended: end.ended, san: done.moves.join(' '), helped: done.helped, opening: openingName(repertoire, done.moves),
      };
      queueGame(owner, finished);
      onUpdateStore((prev) => {
        const before = prev.bots?.[against.id] ?? { games: 0, wins: 0 };
        const won = end.outcome === 'win' && done.helped === 0;
        return { ...prev, bots: { ...prev.bots, [against.id]: { games: before.games + 1, wins: before.wins + (won ? 1 : 0) } } };
      });
      onFinished();
    },
    [owner, playerName, repertoire, onUpdateStore, onFinished]
  );

  const play = useCallback(
    (current: GameInProgress, uci: string) => {
      const next = replay(current.moves);
      const move = next.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      const updated = { ...current, moves: next.history() };
      setGame(updated);
      setHint([]);
      setNote(null);
      playSound(move.captured ? 'capture' : 'move');
      const end = ending(next, current.color);
      if (end) finish(updated, end);
      else saveGameInProgress(owner, updated);
    },
    [owner, finish]
  );

  // The bot's turn.
  useEffect(() => {
    if (!game || !bot || result || board.turn() === game.color || board.isGameOver()) return;
    let stale = false;
    setThinking(true);
    setError(null);
    const began = Date.now();
    (async () => {
      try {
        const uci = await chooseBotMove(bot, game.moves, await browserEngine());
        // Answering instantly feels like a machine.
        await new Promise((done) => setTimeout(done, Math.max(0, 450 + Math.random() * 500 - (Date.now() - began))));
        if (!stale && gameRef.current === game) play(game, uci);
      } catch (err) {
        if (!stale) setError(err instanceof Error ? err.message : 'The chess engine stopped.');
      } finally {
        if (!stale) setThinking(false);
      }
    })();
    return () => {
      stale = true;
      setThinking(false);
    };
  }, [game, bot, board, result, play, retry]);

  const getHint = async () => {
    if (!game || !myTurn) return;
    try {
      const [best] = await (await browserEngine())(board.fen(), { depth: 13 });
      if (gameRef.current !== game || !best) return;
      const helped = { ...game, helped: game.helped + 1 };
      setGame(helped);
      saveGameInProgress(owner, helped);
      const move = new Chess(board.fen()).move({ from: best.uci.slice(0, 2), to: best.uci.slice(2, 4), promotion: best.uci[4] });
      setHint([{ from: move.from, to: move.to, kind: 'play' }]);
      setNote(`Stockfish likes ${move.san}. Before you play it, work out why.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No hint right now.');
    }
  };

  const takeBack = () => {
    if (!game || result) return;
    // Back to your own last decision: one move if the bot hasn't answered yet, otherwise two.
    const count = board.turn() === game.color ? 2 : 1;
    if (game.moves.length < count) return;
    const back = { ...game, moves: game.moves.slice(0, -count), helped: game.helped + 1 };
    setGame(back);
    saveGameInProgress(owner, back);
    setHint([]);
    setNote('Taken back. Look at what they threatened, then try something else.');
  };

  const leave = () => {
    setGame(null);
    setResult(null);
    setError(null);
  };

  if (!game || !bot) {
    const nextUp = BOTS.find((b) => !store.bots?.[b.id]?.wins) ?? BOTS[BOTS.length - 1];
    return (
      <div className="scout-page">
        <div>
          <h1 className="display page-title">Play a game</h1>
          <p className="page-sub">Eight opponents, easiest first. Every game is saved so you can look back at it.</p>
        </div>
        <div className="practice-toggle side-picker" role="group" aria-label="Your pieces">
          {([['w', 'Play White'], ['b', 'Play Black'], ['random', 'Surprise me']] as const).map(([id, label]) => (
            <button key={id} type="button" className={`practice-toggle-btn ${color === id ? 'active' : ''}`} aria-pressed={color === id} onClick={() => setColor(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="bot-grid">
          {BOTS.map((b) => {
            const tally = store.bots?.[b.id];
            const meta = BOT_META[b.id];
            return (
              <button key={b.id} type="button" className={`bot-card ${b.id === nextUp.id ? 'next' : ''}`} onClick={() => start(b)}>
                <BotFace bot={b} />
                <span className="bot-card-text">
                  <span className="bot-card-name">
                    {b.name}
                    {meta && <span className="bot-rating-pill">{meta.rating}</span>}
                    {tally?.wins ? <span className="beaten"><Check size={13} /> Beaten</span> : b.id === nextUp.id ? <span className="starter-tag">Next</span> : null}
                  </span>
                  <span className="bot-card-tag">{b.tagline}</span>
                  <span className="bot-card-meta">
                    Level {b.level}
                    {meta ? ` · ${meta.style}` : ''}
                    {tally?.games ? ` · ${tally.wins} ${tally.wins === 1 ? 'win' : 'wins'} in ${tally.games}` : ''}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="bot-ladder-foot">
          <span className="tabular">
            <strong style={{ color: 'var(--ink)' }}>
              {BOTS.filter((b) => store.bots?.[b.id]?.wins).length} of {BOTS.length}
            </strong>{' '}
            opponents beaten without hints
          </span>
          <span>Powered by local Stockfish 17.1 WASM right in your browser · win clean to unlock the next badge</span>
        </div>
      </div>
    );
  }

  const nextBot = BOTS[BOTS.indexOf(bot) + 1];
  const lead = material(board, game.color);
  return (
    <div className="studio-layout">
      <div className="board-column">
        <div className="board-header-line">
          <div className="board-title-group">
            <BotFace bot={bot} size={28} />
            <span className="board-opening-name">{bot.name}</span>
            <span className="board-var-name">Level {bot.level}</span>
          </div>
          {lead !== 0 && <span className="lead-chip tabular">{lead > 0 ? `You’re up ${lead}` : `You’re down ${-lead}`}</span>}
        </div>
        <div className="board-stage">
          <ChessBoard
            fen={board.fen()}
            orientation={flipped ? (game.color === 'w' ? 'b' : 'w') : game.color}
            theme={boardTheme}
            interactive={myTurn}
            allowedColor={game.color}
            lastMove={last ? { from: last.from as Square, to: last.to as Square } : null}
            arrows={hint}
            onMove={(from, to, promotion) => {
              if (!myTurn) return;
              play(game, from + to + (promotion ?? ''));
            }}
          />
        </div>
        <div className="board-controls-bar">
          <div className="board-controls-group">
            <button type="button" className="btn-ghost" onClick={getHint} disabled={!myTurn}><Lightbulb size={16} />Hint</button>
            <button type="button" className="btn-ghost" onClick={takeBack} disabled={Boolean(result) || game.moves.length < 2}><Undo2 size={16} />Take back</button>
          </div>
          <div className="board-controls-group">
            {!result && <button type="button" className="btn-ghost" onClick={() => setResigning(true)}><Flag size={15} />Resign</button>}
            <button type="button" className="btn-ghost" onClick={() => setFlipped((f) => !f)}>Flip</button>
          </div>
        </div>
      </div>

      <aside className="studio-panel">
        <div className="panel-body">
          {result ? (
            <div className="coach-card">
              <h2 className="display result-title">
                {result.outcome === 'win' ? `You beat ${bot.name}!` : result.outcome === 'draw' ? 'It’s a draw' : result.ended === 'resigned' ? `${bot.name} wins` : `Checkmate. ${bot.name} wins`}
              </h2>
              <p className="coach-copy">
                {result.outcome === 'draw'
                  ? DRAW_WHY[result.ended]
                  : result.outcome === 'win'
                    ? game.helped
                      ? `Checkmate in ${Math.ceil(game.moves.length / 2)} moves, with help ${game.helped === 1 ? 'once' : `${game.helped} times`}. Win one without help to mark ${bot.name} as beaten.`
                      : `Checkmate in ${Math.ceil(game.moves.length / 2)} moves, all on your own.`
                    : 'Look back at it to find the move that turned the game.'}
              </p>
              <div className="button-row">
                {!IS_STATIC_DEMO && (
                  <button type="button" className="btn-primary" onClick={() => onReview(`bot:${game.id}`)}>See what happened</button>
                )}
                <button type="button" className={IS_STATIC_DEMO ? 'btn-primary' : 'btn-secondary'} onClick={() => start(bot, game.color === 'w' ? 'b' : 'w')}><RotateCcw size={15} />Play again</button>
                {result.outcome === 'win' && nextBot && (
                  <button type="button" className="btn-secondary" onClick={() => start(nextBot)}><Swords size={15} />Play {nextBot.name}</button>
                )}
                <button type="button" className="btn-ghost" onClick={leave}>All opponents</button>
              </div>
            </div>
          ) : resigning ? (
            <div className="coach-card">
              <span className="coach-slot-label">Resign this game?</span>
              <p className="coach-copy">Beginners let people back into lost games all the time. It’s worth playing on.</p>
              <div className="button-row">
                <button type="button" className="btn-primary" onClick={() => setResigning(false)}>Keep playing</button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    // Nothing to save if they never moved.
                    if (game.moves.length < 2) {
                      saveGameInProgress(owner, null);
                      leave();
                    } else finish(game, { outcome: 'loss', ended: 'resigned' });
                  }}
                >
                  Resign
                </button>
              </div>
            </div>
          ) : (
            <div className="coach-card">
              <span className="coach-slot-label" aria-live="polite">
                {error ? 'Something went wrong' : thinking ? `${bot.name} is thinking…` : board.inCheck() ? 'You’re in check' : 'Your move'}
              </span>
              <p className="coach-copy">{error ?? note ?? (game.moves.length < 12 ? bot.about : 'What did that move attack, and what did it leave loose?')}</p>
              {error && <button type="button" className="btn-primary" onClick={() => setRetry((n) => n + 1)}>Try again</button>}
            </div>
          )}
          <MoveList moves={game.moves.map((san) => ({ san }))} />
        </div>
      </aside>
    </div>
  );
}

function material(board: Chess, color: Color) {
  const worth = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  return board.board().flat().reduce((sum, piece) => sum + (piece ? (piece.color === color ? 1 : -1) * worth[piece.type] : 0), 0);
}

/** The opening from the book this game followed furthest. */
function openingName(repertoire: CompiledRepertoire, moves: string[]): string | undefined {
  let best: { name: string; length: number } | undefined;
  for (const opening of repertoire.openings)
    for (const variation of opening.variations) {
      let length = 0;
      while (length < variation.moves.length && variation.moves[length].san === moves[length]) length++;
      if (length >= 3 && length > (best?.length ?? 0)) best = { name: opening.name, length };
    }
  return best?.name;
}
