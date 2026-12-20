import type { Square } from '../types';

interface CoachTextProps {
  text: string;
  onHighlightSquare?: (sq: Square | null) => void;
}

// Matches chess moves or square coordinates like f7, c4, Nf6, Qxe5+, Bc4, Nxd4, d5
const TOKEN_RE = /(\b(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8][+#]?|[a-h]x[a-h][1-8][+#]?|[a-h][1-8])\b)/g;
const SQUARE_TAIL_RE = /([a-h][1-8])(?:[+#])?$/;

export function CoachText({ text, onHighlightSquare }: CoachTextProps) {
  const parts = text.split(TOKEN_RE);
  return (
    <>
      {parts.map((part, idx) => {
        const match = part.match(SQUARE_TAIL_RE);
        if (match && idx % 2 === 1) {
          const sq = match[1];
          return (
            <button
              key={`${part}-${idx}`}
              type="button"
              className="sq-token"
              title={`Highlight ${sq} on the board`}
              onMouseEnter={() => onHighlightSquare?.(sq)}
              onMouseLeave={() => onHighlightSquare?.(null)}
              onClick={() => {
                onHighlightSquare?.(sq);
                window.setTimeout(() => onHighlightSquare?.(null), 1400);
              }}
            >
              {part}
            </button>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}
