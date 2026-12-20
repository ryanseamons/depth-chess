import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square as ChessJsSquare } from 'chess.js';
import type { BoardArrow, BoardTheme, Color, Square, UCI } from '../types';

export interface WrongAttempt {
  from: Square;
  to: Square;
  nonce: number;
}

interface ChessBoardProps {
  fen: string;
  orientation: Color;
  theme?: BoardTheme;
  interactive?: boolean;
  allowedColor?: Color | 'both';
  lastMove?: { from: Square; to: Square } | null;
  arrows?: BoardArrow[];
  highlightedSquare?: Square | null;
  correctSquare?: { square: Square; nonce: number } | null;
  wrongAttempt?: WrongAttempt | null;
  previewGhost?: boolean;
  squareTapMode?: boolean;
  onSquareTap?: (sq: Square) => void;
  onMove?: (from: Square, to: Square, promotion?: string) => void;
}

interface TrackedPiece {
  uid: string;
  code: string; // e.g. 'wN'
  square: Square;
  isCastling?: boolean;
  captured?: boolean;
  noAnim?: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const PIECE_LETTER: Record<string, string> = {
  p: 'P',
  n: 'N',
  b: 'B',
  r: 'R',
  q: 'Q',
  k: 'K',
};

function squareToGrid(sq: Square, orientation: Color): { col: number; row: number } {
  const file = sq.charCodeAt(0) - 97; // 0..7
  const rank = parseInt(sq[1], 10) - 1; // 0..7
  if (orientation === 'w') {
    return { col: file, row: 7 - rank };
  }
  return { col: 7 - file, row: rank };
}

function gridToSquare(col: number, row: number, orientation: Color): Square | null {
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  const fileIdx = orientation === 'w' ? col : 7 - col;
  const rankIdx = orientation === 'w' ? 7 - row : row;
  return `${FILES[fileIdx]}${rankIdx + 1}`;
}

function parsePiecesFromFen(fen: string): Map<Square, string> {
  const map = new Map<Square, string>();
  const placement = fen.split(' ')[0];
  const rows = placement.split('/');
  for (let r = 0; r < 8; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        c += parseInt(ch, 10);
      } else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        const type = ch.toUpperCase();
        const sq = `${FILES[c]}${8 - r}`;
        map.set(sq, `${color}${type}`);
        c += 1;
      }
    }
  }
  return map;
}

function buildArrowGeometry(from: Square, to: Square, orientation: Color, lateralOffset = 0, isIdea = false) {
  const a = squareToGrid(from, orientation);
  const b = squareToGrid(to, orientation);
  const x1 = a.col * 100 + 50;
  const y1 = a.row * 100 + 50;
  const x2 = b.col * 100 + 50;
  const y2 = b.row * 100 + 50;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const absDx = Math.abs(b.col - a.col);
  const absDy = Math.abs(b.row - a.row);
  const isKnight = (absDx === 1 && absDy === 2) || (absDx === 2 && absDy === 1);

  const headLength = isIdea ? 19 : 23;
  const headWidth = isIdea ? 13 : 17;
  const trimStart = 18;
  const trimEnd = isIdea ? 24 : 22;

  if (isKnight) {
    // Smooth rounded quadratic-bezier elbow instead of a harsh 90-degree pipe corner
    const mx = (absDx === 2 ? x2 : x1) + (absDx === 2 ? 0 : lateralOffset);
    const my = (absDx === 2 ? y1 : y2) + (absDx === 2 ? lateralOffset : 0);
    const sx0 = x1 + (absDx === 2 ? 0 : lateralOffset);
    const sy0 = y1 + (absDx === 2 ? lateralOffset : 0);

    const v1x = mx - sx0;
    const v1y = my - sy0;
    const len1 = Math.hypot(v1x, v1y) || 1;
    const u1x = v1x / len1;
    const u1y = v1y / len1;

    const v2x = x2 - mx;
    const v2y = y2 - my;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const u2x = v2x / len2;
    const u2y = v2y / len2;

    const cornerR = 26;
    const startX = sx0 + u1x * trimStart;
    const startY = sy0 + u1y * trimStart;
    const preCornerX = mx - u1x * cornerR;
    const preCornerY = my - u1y * cornerR;
    const postCornerX = mx + u2x * cornerR;
    const postCornerY = my + u2y * cornerR;

    const tipX = x2 - u2x * trimEnd;
    const tipY = y2 - u2y * trimEnd;
    const baseX = tipX - u2x * headLength;
    const baseY = tipY - u2y * headLength;
    const px = -u2y;
    const py = u2x;

    const d = `M ${startX} ${startY} L ${preCornerX} ${preCornerY} Q ${mx} ${my} ${postCornerX} ${postCornerY} L ${baseX} ${baseY}`;
    const head = `${tipX},${tipY} ${baseX + px * headWidth},${baseY + py * headWidth} ${baseX - px * headWidth},${baseY - py * headWidth}`;
    return { d, head };
  }

  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;
  const sx = x1 + px * lateralOffset + ux * trimStart;
  const sy = y1 + py * lateralOffset + uy * trimStart;
  const tipX = x2 + px * lateralOffset - ux * trimEnd;
  const tipY = y2 + py * lateralOffset - uy * trimEnd;
  const baseX = tipX - ux * headLength;
  const baseY = tipY - uy * headLength;
  const d = `M ${sx} ${sy} L ${baseX} ${baseY}`;
  const head = `${tipX},${tipY} ${baseX + px * headWidth},${baseY + py * headWidth} ${baseX - px * headWidth},${baseY - py * headWidth}`;
  return { d, head };
}

export function ChessBoard({
  fen,
  orientation,
  theme = 'linen',
  interactive = true,
  allowedColor = 'both',
  lastMove = null,
  arrows = [],
  highlightedSquare = null,
  correctSquare = null,
  wrongAttempt = null,
  previewGhost = false,
  squareTapMode = false,
  onSquareTap,
  onMove,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const uidCounter = useRef(1);
  const prevFenRef = useRef<string | null>(null);
  const draggedCommitRef = useRef<UCI | null>(null);

  const [trackedPieces, setTrackedPieces] = useState<TrackedPiece[]>(() => {
    const map = parsePiecesFromFen(fen);
    const list: TrackedPiece[] = [];
    map.forEach((code, sq) => {
      list.push({ uid: `p-${uidCounter.current++}`, code, square: sq, noAnim: true });
    });
    return list;
  });

  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: Square; to: Square; color: Color } | null>(null);

  // Dragging state
  const [dragState, setDragState] = useState<{
    from: Square;
    code: string;
    x: number;
    y: number;
    startX: number;
    startY: number;
    active: boolean;
    isTouch: boolean;
  } | null>(null);

  // Wrong-move animation state: 'shake' at target -> 'return' to origin -> null
  const [wrongAnim, setWrongAnim] = useState<{
    from: Square;
    to: Square;
    phase: 'shake' | 'return';
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (!wrongAttempt) {
      setWrongAnim(null);
      return;
    }
    setWrongAnim({ from: wrongAttempt.from, to: wrongAttempt.to, phase: 'shake', nonce: wrongAttempt.nonce });
    const t1 = window.setTimeout(() => {
      setWrongAnim((cur) => (cur && cur.nonce === wrongAttempt.nonce ? { ...cur, phase: 'return' } : cur));
    }, 260);
    const t2 = window.setTimeout(() => {
      setWrongAnim((cur) => (cur && cur.nonce === wrongAttempt.nonce ? null : cur));
    }, 450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [wrongAttempt]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  // Checked king square
  const checkedKingSquare = useMemo<Square | null>(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === turn) {
          return `${FILES[c]}${8 - r}`;
        }
      }
    }
    return null;
  }, [chess]);

  // Reconcile pieces smoothly across FEN changes
  useEffect(() => {
    if (prevFenRef.current === fen) return;
    const isInitial = prevFenRef.current === null;
    prevFenRef.current = fen;
    setSelectedSq(null);
    setPendingPromo(null);

    const nextMap = parsePiecesFromFen(fen);
    const skipAnimUci = draggedCommitRef.current;
    draggedCommitRef.current = null;

    setTrackedPieces((prev) => {
      const alivePrev = prev.filter((p) => !p.captured);
      if (isInitial) {
        const list: TrackedPiece[] = [];
        nextMap.forEach((code, sq) => {
          list.push({ uid: `p-${uidCounter.current++}`, code, square: sq, noAnim: true });
        });
        return list;
      }

      const prevBySq = new Map<Square, TrackedPiece>();
      alivePrev.forEach((p) => prevBySq.set(p.square, p));

      const usedUids = new Set<string>();
      const nextPieces: TrackedPiece[] = [];
      const capturedPieces: TrackedPiece[] = [];

      // 1. Keep stationary pieces with matching square & code
      const unmatchedNext: Array<{ sq: Square; code: string }> = [];
      nextMap.forEach((code, sq) => {
        const existing = prevBySq.get(sq);
        if (existing && existing.code === code) {
          usedUids.add(existing.uid);
          nextPieces.push({ ...existing, isCastling: false, noAnim: false });
        } else {
          unmatchedNext.push({ sq, code });
        }
      });

      const unmatchedPrev = alivePrev.filter((p) => !usedUids.has(p.uid));

      // Detect castling (king moved 2 files + rook moved too)
      const isCastlingMove =
        unmatchedNext.length === 2 &&
        unmatchedNext.some((n) => n.code.endsWith('K')) &&
        unmatchedNext.some((n) => n.code.endsWith('R'));

      // 2. Match moving pieces by same code (or pawn promotion same color)
      for (const target of unmatchedNext) {
        let matchIdx = -1;
        if (lastMove && target.sq === lastMove.to) {
          matchIdx = unmatchedPrev.findIndex((p) => p.square === lastMove.from);
        }
        if (matchIdx === -1) {
          matchIdx = unmatchedPrev.findIndex((p) => p.code === target.code);
        }
        if (matchIdx === -1) {
          // Promotion match: pawn of same color disappeared
          matchIdx = unmatchedPrev.findIndex((p) => p.code === `${target.code[0]}P`);
        }

        if (matchIdx !== -1) {
          const matched = unmatchedPrev.splice(matchIdx, 1)[0];
          const uci = `${matched.square}${target.sq}`;
          nextPieces.push({
            uid: matched.uid,
            code: target.code,
            square: target.sq,
            isCastling: isCastlingMove,
            noAnim: skipAnimUci === uci,
          });
        } else {
          nextPieces.push({
            uid: `p-${uidCounter.current++}`,
            code: target.code,
            square: target.sq,
            noAnim: true,
          });
        }
      }

      // 3. Remaining unmatched previous pieces were captured (only animate if 1-2 pieces left, not full board jump)
      if (unmatchedPrev.length <= 2) {
        for (const cap of unmatchedPrev) {
          capturedPieces.push({ ...cap, captured: true, noAnim: false });
        }
      }

      return [...nextPieces, ...capturedPieces];
    });

    const cleanupTimer = window.setTimeout(() => {
      setTrackedPieces((cur) => cur.filter((p) => !p.captured));
    }, 260);

    return () => window.clearTimeout(cleanupTimer);
  }, [fen, lastMove]);

  // Legal moves for currently selected square
  const legalTargets = useMemo(() => {
    const map = new Map<Square, { isCapture: boolean; isPromotion: boolean }>();
    if (!selectedSq || !interactive || squareTapMode) return map;
    const moves = chess.moves({ square: selectedSq as ChessJsSquare, verbose: true });
    for (const m of moves) {
      map.set(m.to, {
        isCapture: Boolean(m.captured),
        isPromotion: Boolean(m.promotion),
      });
    }
    return map;
  }, [chess, selectedSq, interactive, squareTapMode]);

  const canMoveColor = useCallback(
    (pieceColor: Color) => {
      if (!interactive || squareTapMode) return false;
      if (chess.turn() !== pieceColor) return false;
      if (allowedColor !== 'both' && allowedColor !== pieceColor) return false;
      return true;
    },
    [interactive, squareTapMode, chess, allowedColor]
  );

  const attemptCommitMove = useCallback(
    (from: Square, to: Square, viaDrag: boolean) => {
      const moves = chess.moves({ square: from as ChessJsSquare, verbose: true });
      const matching = moves.filter((m) => m.to === to);
      if (matching.length === 0) return false;

      if (matching.some((m) => m.promotion)) {
        setPendingPromo({ from, to, color: chess.turn() });
        return true;
      }

      if (viaDrag) {
        draggedCommitRef.current = `${from}${to}`;
      }
      setSelectedSq(null);
      onMove?.(from, to);
      return true;
    },
    [chess, onMove]
  );

  const squareFromClientPoint = useCallback(
    (clientX: number, clientY: number): Square | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
      const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
      return gridToSquare(col, row, orientation);
    },
    [orientation]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const sq = squareFromClientPoint(e.clientX, e.clientY);
    if (!sq) return;

    if (squareTapMode) {
      onSquareTap?.(sq);
      return;
    }

    if (!interactive) return;

    // If clicking a legal target for already-selected square, move immediately
    if (selectedSq && legalTargets.has(sq)) {
      attemptCommitMove(selectedSq, sq, false);
      return;
    }

    const piece = chess.get(sq as ChessJsSquare);
    if (piece && canMoveColor(piece.color)) {
      setSelectedSq(sq);
      const rect = boardRef.current?.getBoundingClientRect();
      if (rect) {
        const code = `${piece.color}${PIECE_LETTER[piece.type]}`;
        setDragState({
          from: sq,
          code,
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          isTouch: e.pointerType === 'touch',
        });
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    } else {
      setSelectedSq(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    setDragState((cur) =>
      cur
        ? {
            ...cur,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            active: cur.active || dist > 5,
          }
        : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const wasDragging = dragState.active;
    const fromSq = dragState.from;
    setDragState(null);

    if (wasDragging) {
      const targetSq = squareFromClientPoint(e.clientX, e.clientY);
      if (targetSq && targetSq !== fromSq) {
        const ok = attemptCommitMove(fromSq, targetSq, true);
        if (!ok) {
          // Illegal drop glides back cleanly by clearing dragState
          setSelectedSq(null);
        }
      }
    }
  };

  const squares = useMemo(() => {
    const arr: Array<{ sq: Square; isLight: boolean; showRank: boolean; showFile: boolean; rankLabel: string; fileLabel: string }> = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const fileIdx = orientation === 'w' ? c : 7 - c;
        const rankIdx = orientation === 'w' ? r : 7 - r;
        const sq = `${FILES[fileIdx]}${RANKS[rankIdx]}`;
        arr.push({
          sq,
          isLight: (fileIdx + rankIdx) % 2 === 0,
          showRank: c === 0,
          showFile: r === 7,
          rankLabel: RANKS[rankIdx],
          fileLabel: FILES[fileIdx],
        });
      }
    }
    return arr;
  }, [orientation]);

  const cappedArrows = arrows.slice(0, 3);

  return (
    <div
      ref={boardRef}
      className={`cb-root board-theme-${theme}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDragState(null)}
      style={{ cursor: squareTapMode ? 'crosshair' : interactive ? 'pointer' : 'default' }}
    >
      {/* Layer 1-4: Squares, Last Move, Selection/Check, Legal Dots */}
      <div className="cb-grid">
        {squares.map(({ sq, isLight, showRank, showFile, rankLabel, fileLabel }) => {
          const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
          const isSelected = selectedSq === sq;
          const isCheck = checkedKingSquare === sq;
          const isGood = correctSquare?.square === sq;
          const isBad = wrongAnim?.to === sq && wrongAnim.phase === 'shake';
          const isPulse = highlightedSquare === sq;
          const legal = legalTargets.get(sq);

          return (
            <div key={sq} data-square={sq} className={`cb-sq ${isLight ? 'light' : 'dark'}`}>
              {isLast && <div className="cb-sq-tint last" />}
              {isSelected && <div className="cb-sq-tint selected" />}
              {isCheck && <div className="cb-sq-tint check" />}
              {isGood && <div key={correctSquare.nonce} className="cb-sq-tint good" />}
              {isBad && <div className="cb-sq-tint bad" />}
              {isPulse && <div className="cb-sq-tint pulse" />}
              {squareTapMode && <div className="cb-sq-tint idea-target" />}

              {showRank && <span className="cb-coord rank">{rankLabel}</span>}
              {showFile && <span className="cb-coord file">{fileLabel}</span>}

              {legal && !legal.isCapture && <div className="cb-legal-dot" />}
              {legal && legal.isCapture && <div className="cb-legal-ring" />}
            </div>
          );
        })}
      </div>

      {/* Layer 5: Pieces */}
      <div className={`cb-pieces-layer ${previewGhost ? 'preview-ghost' : ''}`}>
        {trackedPieces.map((piece) => {
          const isWrongMover = wrongAnim && wrongAnim.from === piece.square;
          const displaySq = isWrongMover && wrongAnim.phase === 'shake' ? wrongAnim.to : piece.square;
          const pos = squareToGrid(displaySq, orientation);
          const isOriginGhost = dragState?.active && dragState.from === piece.square;
          const isShaking = Boolean(isWrongMover && wrongAnim.phase === 'shake');

          return (
            <div
              key={piece.uid}
              className={[
                'cb-piece',
                piece.isCastling ? 'castling' : '',
                piece.noAnim ? 'no-anim' : '',
                piece.captured ? 'captured' : '',
                isOriginGhost ? 'origin-ghost' : '',
                isShaking ? 'shaking' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                transform: `translate3d(${pos.col * 100}%, ${pos.row * 100}%, 0)`,
              }}
            >
              <img
                src={`/pieces/${piece.code}.svg`}
                alt=""
                className="cb-piece-img"
                draggable={false}
              />
            </div>
          );
        })}
      </div>

      {/* Layer 6: Refined Editorial SVG Arrows (play, idea, threat — smooth bezier knight corners & crisp flat dashes) */}
      {cappedArrows.length > 0 && (
        <svg className="cb-arrows-svg" viewBox="0 0 800 800" aria-hidden="true">
          {cappedArrows.map((arrow, index) => {
            const sharesFileOrOrigin = cappedArrows.some(
              (other, j) =>
                j !== index &&
                (other.from === arrow.from ||
                  other.to === arrow.to ||
                  (other.from[0] === arrow.from[0] &&
                    (other.to[0] === arrow.from[0] || arrow.to[0] === arrow.from[0])))
            );
            const lateralOffset = sharesFileOrOrigin ? (index % 2 === 0 ? -13 : 13) : 0;
            const isThreat = arrow.kind === 'threat';
            const isIdea = arrow.kind === 'idea';
            const { d, head } = buildArrowGeometry(arrow.from, arrow.to, orientation, lateralOffset, isIdea);
            const fill = isThreat ? 'var(--arrow-threat)' : isIdea ? 'var(--arrow-idea)' : 'var(--arrow-plan)';
            const shaftW = isIdea ? 7.5 : isThreat ? 9.5 : 12;
            const haloW = isIdea ? 10.5 : isThreat ? 13 : 16;
            const cap = isThreat ? 'butt' : 'butt';
            return (
              <g
                key={`${arrow.from}-${arrow.to}-${arrow.kind}-${index}`}
                className="cb-arrow-group"
                opacity={isIdea ? 0.68 : 0.9}
              >
                {/* Clean subtle halo for legibility on both light & dark squares */}
                <path
                  d={d}
                  fill="none"
                  stroke="var(--arrow-casing)"
                  strokeWidth={haloW}
                  strokeLinecap={cap}
                  strokeLinejoin="round"
                  strokeDasharray={isThreat ? '16 10' : undefined}
                  opacity={isIdea ? 0.55 : 0.9}
                />
                <polygon
                  points={head}
                  fill="var(--arrow-casing)"
                  stroke="var(--arrow-casing)"
                  strokeWidth={isIdea ? 2.5 : 3.5}
                  strokeLinejoin="round"
                  opacity={isIdea ? 0.55 : 0.9}
                />
                {/* Crisp shaft + head */}
                <path
                  d={d}
                  fill="none"
                  stroke={fill}
                  strokeWidth={shaftW}
                  strokeLinecap={cap}
                  strokeLinejoin="round"
                  strokeDasharray={isThreat ? '16 10' : undefined}
                />
                <polygon points={head} fill={fill} />
              </g>
            );
          })}
        </svg>
      )}

      {/* Layer 7: Dragged Piece */}
      {dragState?.active && (
        <div
          className="cb-drag-piece"
          style={{
            transform: `translate3d(${dragState.x}px, ${dragState.y - (dragState.isTouch ? 40 : 0)}px, 0) translate(-50%, -50%)`,
          }}
        >
          <img src={`/pieces/${dragState.code}.svg`} alt="" draggable={false} />
        </div>
      )}

      {/* Promotion Picker */}
      {pendingPromo && (
        <div className="cb-promo-overlay" onPointerDown={(e) => e.stopPropagation()}>
          <div className="cb-promo-box">
            {(['q', 'r', 'b', 'n'] as const).map((promo) => (
              <button
                key={promo}
                type="button"
                className="cb-promo-btn"
                aria-label={`Promote to ${promo}`}
                onClick={() => {
                  const p = pendingPromo;
                  setPendingPromo(null);
                  setSelectedSq(null);
                  onMove?.(p.from, p.to, promo);
                }}
              >
                <img
                  src={`/pieces/${pendingPromo.color}${PIECE_LETTER[promo]}.svg`}
                  alt=""
                  style={{ width: 46, height: 46 }}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
