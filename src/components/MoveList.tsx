import { useEffect, useRef } from 'react';

export interface ListedMove {
  san: string;
  grade?: string;
}

export const GRADE_MARK: Record<string, string> = { Inaccuracy: '?!', Mistake: '?', Blunder: '??' };

/** A scoresheet. Click a move to go to it. */
export function MoveList({ moves, at, firstIsBlack = false, onSelect }: {
  moves: ListedMove[];
  /** Which move is on the board. */
  at?: number;
  firstIsBlack?: boolean;
  onSelect?: (index: number) => void;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const current = at ?? moves.length - 1;

  // Keep the current move in sight without moving the page.
  useEffect(() => {
    const row = box.current?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!row || !box.current) return;
    const top = row.offsetTop - box.current.offsetTop;
    if (top < box.current.scrollTop || top > box.current.scrollTop + box.current.clientHeight - 36) box.current.scrollTop = top - box.current.clientHeight / 2;
  }, [current]);

  if (!moves.length) return null;
  const cells = firstIsBlack ? [null, ...moves] : moves;
  return (
    <div className="move-list tabular" ref={box} role="group" aria-label="Moves">
      {Array.from({ length: Math.ceil(cells.length / 2) }, (_, row) => (
        <div className="move-row" key={row}>
          <span className="move-no">{row + 1}</span>
          {[0, 1].map((side) => {
            const move = cells[row * 2 + side];
            const index = row * 2 + side - (firstIsBlack ? 1 : 0);
            if (!move) return <span key={side} />;
            const mark = move.grade ? GRADE_MARK[move.grade] : undefined;
            return (
              <button
                key={side}
                type="button"
                className={`move-cell ${index === current ? 'current' : ''}`}
                aria-current={index === current}
                aria-label={mark ? `${move.san}, ${move.grade!.toLowerCase()}` : move.san}
                disabled={!onSelect}
                onClick={() => onSelect?.(index)}
              >
                {move.san}
                {mark && <span className={`grade-mark ${move.grade!.toLowerCase()}`}>{mark}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
