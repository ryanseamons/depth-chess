import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import type { BoardArrow, BoardTheme, CompiledRepertoire, Square, StudioMode } from '../types';
import { analyzePgns } from '../engine/chesscom';
import { type GameDetail, type GameMove, type ListedGame, fetchGame } from '../engine/games';
import { ChessBoard } from './ChessBoard';
import { MoveList } from './MoveList';

interface GameViewerProps {
  game: ListedGame;
  repertoire: CompiledRepertoire;
  boardTheme: BoardTheme;
  onBack: () => void;
  onPractice: (openingId: string, variationId: string | undefined, mode: StudioMode) => void;
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const COSTLY = new Set(['Mistake', 'Blunder']);

const numbered = (game: ListedGame, index: number) => {
  const ply = index + (game.startFen?.includes(' b ') ? 1 : 0);
  return `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}`;
};

/** Your winning chance after a move, whoever played it. */
const yourChance = (move: GameMove | undefined) => (move?.win == null ? null : move.mine ? move.win : 100 - move.win);

export function endedText(game: ListedGame): string {
  const how: Record<string, string> = {
    checkmated: 'by checkmate', resigned: game.outcome === 'win' ? 'they resigned' : 'you resigned', timeout: 'on time', abandoned: 'game abandoned',
    stalemate: 'stalemate', repetition: 'by repetition', insufficient: 'not enough pieces', agreed: 'agreed', '50move': 'fifty-move rule', timevsinsufficient: 'on time, not enough pieces',
  };
  const word = game.outcome === 'win' ? 'Won' : game.outcome === 'loss' ? 'Lost' : 'Draw';
  return game.ended && how[game.ended] ? `${word}, ${how[game.ended]}` : word;
}

export function GameViewer({ game, repertoire, boardTheme, onBack, onPractice }: GameViewerProps) {
  const [detail, setDetail] = useState<GameDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(-1); // the move on the board; -1 is the starting position
  const [flipped, setFlipped] = useState(false);
  const placed = useRef(false);

  useEffect(() => {
    let stop = false;
    let timer = 0;
    const load = async () => {
      try {
        const next = await fetchGame(game.id);
        if (stop) return;
        setDetail(next);
        setError(null);
        if (!next.analyzed && !next.failed) timer = window.setTimeout(load, 2500);
      } catch (err) {
        if (stop) return;
        setError(err instanceof Error ? err.message : 'That game didn’t load.');
        timer = window.setTimeout(load, 5000);
      }
    };
    void load();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [game.id]);

  const moves = detail?.moves ?? [];

  // Open on the move that mattered most, not on an empty board.
  const costly = useMemo(
    () => moves.map((m, i) => ({ m, i })).filter(({ m }) => m.mine && m.grade && COSTLY.has(m.grade)),
    [moves]
  );
  useEffect(() => {
    if (placed.current || !detail?.analyzed) return;
    placed.current = true;
    if (at === -1 && costly.length) setAt(costly.reduce((a, b) => ((b.m.lost ?? 0) > (a.m.lost ?? 0) ? b : a)).i);
  }, [detail, costly, at]);

  const go = (next: number) => setAt(Math.max(-1, Math.min(moves.length - 1, next)));
  const goRef = useRef(go);
  goRef.current = go;
  const atRef = useRef(at);
  atRef.current = at;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const to = { ArrowLeft: atRef.current - 1, ArrowRight: atRef.current + 1, Home: -1, End: 9999 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      goRef.current(to);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Where this game left the openings you're learning.
  const book = useMemo(() => {
    if (game.startFen) return null;
    return analyzePgns([{ pgn: game.san, side: game.you }], '', repertoire).games[0] ?? null;
  }, [game, repertoire]);
  const left = book?.firstDeviation;

  const move = moves[at];
  const slip = Boolean(move?.grade && COSTLY.has(move.grade));
  const arrows: BoardArrow[] =
    move && slip && move.best ? [{ from: move.best.slice(0, 2) as Square, to: move.best.slice(2, 4) as Square, kind: 'play' }] : [];
  // For a costly move, show the position it was played from, with both choices on the board.
  const [showBefore, setShowBefore] = useState(true);
  useEffect(() => setShowBefore(true), [at]);
  const before = slip && showBefore && move?.best;
  if (move && before) arrows.unshift({ from: move.uci.slice(0, 2) as Square, to: move.uci.slice(2, 4) as Square, kind: 'threat' });
  const fen = move ? (before ? move.before : move.after) : moves[0]?.before ?? game.startFen ?? START;
  const nextCostly = costly.find(({ i }) => i > at) ?? null;

  return (
    <div className="studio-layout">
      <div className="board-column">
        <div className="studio-nav-bar viewer-bar">
          <button type="button" className="studio-back-btn" onClick={onBack}><ArrowLeft size={16} />Games</button>
          <span className="board-opening-name">
            {game.opponent}{game.opponentRating ? ` (${game.opponentRating})` : ''}
          </span>
          <span className={`outcome-tag ${game.outcome}`}>{game.outcome === 'win' ? 'Won' : game.outcome === 'loss' ? 'Lost' : 'Draw'}</span>
        </div>
        <div className="board-stage">
          <ChessBoard
            fen={fen}
            orientation={flipped ? (game.you === 'w' ? 'b' : 'w') : game.you}
            theme={boardTheme}
            interactive={false}
            lastMove={move && !before ? { from: move.uci.slice(0, 2) as Square, to: move.uci.slice(2, 4) as Square } : null}
            arrows={before ? arrows : []}
          />
        </div>
        <div className="board-controls-bar">
          <div className="board-controls-group">
            <button type="button" className="btn-ghost" aria-label="Start of game" onClick={() => go(-1)} disabled={at < 0}><ChevronFirst size={18} /></button>
            <button type="button" className="btn-ghost" aria-label="Previous move" onClick={() => go(at - 1)} disabled={at < 0}><ChevronLeft size={20} /></button>
            <button type="button" className="btn-ghost" aria-label="Next move" onClick={() => go(at + 1)} disabled={at >= moves.length - 1}><ChevronRight size={20} /></button>
            <button type="button" className="btn-ghost" aria-label="End of game" onClick={() => go(moves.length - 1)} disabled={at >= moves.length - 1}><ChevronLast size={18} /></button>
          </div>
          <button type="button" className="btn-ghost" onClick={() => setFlipped((f) => !f)}>Flip</button>
        </div>
      </div>

      <aside className="studio-panel">
        <div className="panel-body">
          <div className="coach-card">
            {error ? (
              <p className="coach-copy">{error}</p>
            ) : !detail ? (
              <p className="coach-copy">Opening the game…</p>
            ) : (
              <>
                <span className="coach-slot-label">
                  {move ? `${numbered(game, at)} ${move.san}${move.mine ? '' : `, by ${game.opponent}`}` : `${endedText(game)} · ${new Date(game.playedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`}
                  {move?.grade && COSTLY.has(move.grade) && <span className={`grade-word ${move.grade.toLowerCase()}`}>{move.grade}</span>}
                </span>
                <p className="coach-copy">
                  {move ? describe(move) : costly.length ? `You had ${costly.length} costly ${costly.length === 1 ? 'move' : 'moves'}. Step through with the arrows, or go to the first one.` : detail.analyzed ? 'No costly moves from you in this one. Step through it with the arrows.' : 'Step through it with the arrows.'}
                </p>
                {!detail.analyzed && !detail.failed && <p className="page-sub" role="status">Stockfish is checking this game. Its notes will appear here in under a minute.</p>}
                {detail.failed && <p className="page-sub">There are no engine notes for this game.</p>}
                <div className="button-row">
                  {slip && move?.best && (
                    <button type="button" className="btn-secondary" onClick={() => setShowBefore((v) => !v)}>
                      {before ? 'Show what I played' : `Show ${move.bestSan}`}
                    </button>
                  )}
                  {nextCostly ? (
                    <button type="button" className="btn-primary" onClick={() => setAt(nextCostly.i)}>{at < 0 || at < costly[0].i ? 'First costly move' : 'Next costly move'}</button>
                  ) : costly.length > 1 && at >= costly[0].i ? (
                    <button type="button" className="btn-secondary" onClick={() => setAt(costly[0].i)}>Back to the first one</button>
                  ) : null}
                </div>
              </>
            )}
          </div>

          {detail?.analyzed && moves.length > 1 && <ChanceChart game={game} moves={moves} at={at} onSelect={setAt} />}

          {/* A different first move is a different opening, not a slip. */}
          {book?.matchedOpeningId && (!left || left.ply > 2) && (
            <div className="counter-card">
              <div className="counter-card-head">Your {book.openingName} book</div>
              <p className="page-sub">
                {left
                  ? left.isOpponentDeviation
                    ? `${game.opponent} left it first, with ${left.playedSan} on move ${Math.ceil(left.ply / 2)}. Your line expects ${left.expectedSan}.`
                    : `You played ${left.playedSan} on move ${Math.ceil(left.ply / 2)}. Your line plays ${left.expectedSan}. ${left.why}`
                  : 'You both followed it the whole way.'}
              </p>
              <div className="button-row">
                <button type="button" className="btn-secondary" onClick={() => onPractice(book.matchedOpeningId!, book.matchedVariationId ?? undefined, 'learn')}>Practice this line</button>
                {left && <button type="button" className="btn-ghost" onClick={() => setAt(left.ply - 1)}>Show that move</button>}
              </div>
            </div>
          )}

          <MoveList
            moves={moves.map((m) => ({ san: m.san, grade: m.grade }))}
            at={at}
            firstIsBlack={game.startFen?.includes(' b ')}
            onSelect={setAt}
          />
          {game.url && (
            <a href={game.url} target="_blank" rel="noreferrer" className="btn-ghost viewer-link"><ExternalLink size={14} />Open on Chess.com</a>
          )}
        </div>
      </aside>
    </div>
  );
}

function describe(move: GameMove): string {
  if (move.win == null) return move.mine ? 'Your move.' : 'Their move.';
  const from = Math.round(move.win + (move.lost ?? 0));
  if (move.grade === 'Best') return move.mine ? 'The best move here.' : 'The best move they had.';
  if (move.grade === 'Good') return move.mine ? `A good move. Stockfish slightly prefers ${move.bestSan}.` : 'A reasonable move.';
  const better = move.bestSan ? ` ${move.bestSan} was better.` : '';
  if (move.mine) return `Your winning chance went from ${from}% to ${move.win}%.${better}${move.tag ? ` ${move.tag}.` : ''}`;
  return `A slip. Your winning chance went from ${100 - from}% to ${100 - move.win}%.${better}`;
}

/** Your winning chance after every move. Costly moves are marked; click anywhere to go there. */
function ChanceChart({ game, moves, at, onSelect }: { game: ListedGame; moves: GameMove[]; at: number; onSelect: (index: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = 120;
  const x = (i: number) => ((i + 1) / moves.length) * W;
  const y = (chance: number) => 6 + (1 - chance / 100) * (H - 12);
  const points = [`0,${y(50)}`, ...moves.map((m, i) => `${x(i)},${y(yourChance(m) ?? 50)}`)];
  const pointAt = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(moves.length - 1, Math.round(((e.clientX - box.left) / box.width) * moves.length) - 1));
  };
  const shown = hover ?? (at >= 0 ? at : null);
  return (
    <figure className="chance-chart">
      <figcaption>
        <span>Your winning chance</span>
        <span className="tabular">{shown === null ? '' : `${numbered(game, shown)} ${moves[shown].san} · ${yourChance(moves[shown])}%`}</span>
      </figcaption>
      <div className="chart-plot">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Your winning chance through the game, ending at ${yourChance(moves[moves.length - 1])}%`}
        onPointerMove={(e) => setHover(pointAt(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => onSelect(pointAt(e as unknown as React.PointerEvent<SVGSVGElement>))}
      >
        <line x1="0" x2={W} y1={y(50)} y2={y(50)} className="chart-mid" />
        <polyline points={points.join(' ')} className="chart-line" />
        {shown !== null && <line x1={x(shown)} x2={x(shown)} y1="0" y2={H} className="chart-at" />}
      </svg>
      {/* HTML dots stay round while the drawing stretches to fit. */}
      {moves.map((m, i) =>
        m.mine && m.grade && COSTLY.has(m.grade) ? (
          <span
            key={i}
            className={`chart-dot ${m.grade.toLowerCase()}`}
            style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(yourChance(m) ?? 50) / H) * 100}%` }}
          />
        ) : null
      )}
      </div>
      <div className="chart-scale" aria-hidden="true"><span>Winning</span><span>Even</span><span>Losing</span></div>
    </figure>
  );
}
