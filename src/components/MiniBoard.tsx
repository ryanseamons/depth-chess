import { Chess } from 'chess.js';
import type { BoardTheme, Color } from '../types';

interface MiniBoardProps {
  fen: string;
  orientation: Color;
  size?: number;
  theme?: BoardTheme;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PIECE_MAP: Record<string, string> = {
  p: 'P',
  n: 'N',
  b: 'B',
  r: 'R',
  q: 'Q',
  k: 'K',
};

export function MiniBoard({ fen, orientation, size = 88, theme = 'green' }: MiniBoardProps) {
  const chess = new Chess(fen);
  const board = chess.board();
  const rows = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const cols = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  return (
    <div
      className={`mini-board-wrap board-theme-${theme}`}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        display: 'grid',
        gridTemplateColumns: 'repeat(8, 1fr)',
        gridTemplateRows: 'repeat(8, 1fr)',
      }}
    >
      {rows.map((r) =>
        cols.map((c) => {
          const piece = board[r][c];
          const isLight = (r + c) % 2 === 0;
          const key = `${FILES[c]}${8 - r}`;
          return (
            <div
              key={key}
              style={{
                background: isLight ? 'var(--sq-light)' : 'var(--sq-dark)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              {piece ? (
                <img
                  src={`/pieces/${piece.color}${PIECE_MAP[piece.type]}.svg`}
                  alt=""
                  style={{ width: '92%', height: '92%', display: 'block' }}
                  draggable={false}
                />
              ) : null}
            </div>
          );
        })
      )}
    </div>
  );
}
