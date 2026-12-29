import { useState } from 'react';
import { AlertTriangle, BookOpen, Repeat } from 'lucide-react';
import type { BoardArrow, BoardTheme, ScoutGameSummary, ScoutReport, StudioMode } from '../types';
import { ChessBoard } from './ChessBoard';
import { CoachText } from './CoachText';

interface ScoutViewProps {
  report: ScoutReport;
  boardTheme: BoardTheme;
  onJumpToFix: (openingId: string, variationId: string | undefined, mode: StudioMode) => void;
  onOpenGame?: (url: string) => void;
}

/** Real games against the openings being learned: where each one left the book. */
export function ScoutView({ report, boardTheme, onJumpToFix, onOpenGame }: ScoutViewProps) {
  const [picked, setPicked] = useState<ScoutGameSummary | null>(null);
  const [highlightedSq, setHighlightedSq] = useState<string | null>(null);
  const selectedGame = picked ?? report.biggestLeak?.sampleGame ?? report.stats[0]?.sampleGame ?? null;
  const setSelectedGame = setPicked;

  const activeDeviation = selectedGame?.firstDeviation ?? null;
  const inspectorFen =
    activeDeviation?.fen ??
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const inspectorArrows: BoardArrow[] = activeDeviation
    ? [
        {
          from: activeDeviation.playedUci.slice(0, 2),
          to: activeDeviation.playedUci.slice(2, 4),
          kind: 'threat',
        },
        {
          from: activeDeviation.expectedUci.slice(0, 2),
          to: activeDeviation.expectedUci.slice(2, 4),
          kind: 'play',
        },
      ]
    : [];

  return (
    <>
          {/* Biggest Leak Banner */}
          {report.biggestLeak && (
            <section className="leak-banner">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="coach-slot-label" style={{ color: 'var(--bad-ink)' }}>
                  <AlertTriangle size={14} />
                  The opening to work on
                </span>
                <h2 className="display" style={{ margin: 0, fontSize: 22 }}>
                  {report.biggestLeak.headline}
                </h2>
                <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 14 }}>
                  {report.biggestLeak.subline}
                </p>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {report.biggestLeak.openingId && (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() =>
                      onJumpToFix(
                        report.biggestLeak!.openingId!,
                        report.biggestLeak!.variationId ?? undefined,
                        'learn'
                      )
                    }
                  >
                    Fix this
                  </button>
                )}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setSelectedGame(report.biggestLeak!.sampleGame)}
                >
                  Inspect move
                </button>
              </div>
            </section>
          )}

          {/* Opening Table + Interactive Departure Inspector */}
          <div className="scout-grid">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="coach-slot-label">
                  Your last {report.totalGames} games by opening
                </span>
                <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                  Pick one to see where you left your book
                </span>
              </div>

              {report.stats.map((stat) => {
                const total = Math.max(1, stat.games);
                const wPct = (stat.wins / total) * 100;
                const dPct = (stat.draws / total) * 100;
                const lPct = (stat.losses / total) * 100;
                const isSelected = selectedGame === stat.sampleGame;
                const avgMove = Math.max(1, Math.ceil(stat.avgDeparturePly / 2));

                return (
                  <div
                    key={`${stat.side}-${stat.name}`}
                    className={`scout-row ${isSelected ? 'selected' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedGame(stat.sampleGame)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedGame(stat.sampleGame);
                      }
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span className={`side-swatch ${stat.side === 'w' ? 'white' : 'black'}`} />
                        <span>{stat.name}</span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }} className="tabular">
                        {stat.wins}W · {stat.draws}D · {stat.losses}L
                      </div>
                    </div>

                    <div className="tabular" style={{ fontSize: 14, color: 'var(--ink-2)' }}>
                      {stat.games} {stat.games === 1 ? 'game' : 'games'}
                    </div>

                    <div className="wdl-bar" aria-label={`${stat.wins} wins, ${stat.draws} draws, ${stat.losses} losses`}>
                      <div className="wdl-w" style={{ width: `${wPct}%` }} />
                      <div className="wdl-d" style={{ width: `${dPct}%` }} />
                      <div className="wdl-l" style={{ width: `${lPct}%` }} />
                    </div>

                    <div className="tabular" style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                      {stat.topDeviation ? `Left book · move ${avgMove}` : stat.openingId ? 'In book' : 'Not in your book'}
                    </div>

                    <div>
                      {stat.openingId ? (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ height: 32, padding: '0 10px', fontSize: 13 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onJumpToFix(stat.openingId!, stat.topDeviation?.variationId, 'drill');
                          }}
                        >
                          Practice
                        </button>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>Other</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Departure Inspector Board */}
            <div
              style={{
                background: 'var(--surface-1)',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-md)',
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                position: 'sticky',
                top: 24,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <span className="coach-slot-label">Where you left your book</span>
                  <div style={{ fontWeight: 600, fontSize: 16, marginTop: 2 }}>
                    {selectedGame ? `${selectedGame.openingName} vs ${selectedGame.opponent}` : 'Select a game'}
                  </div>
                </div>
                {selectedGame?.url && onOpenGame && (
                  <button type="button" className="btn-ghost" onClick={() => onOpenGame(selectedGame.url)}>See the game</button>
                )}
              </div>

              <div style={{ width: '100%', aspectRatio: '1 / 1' }}>
                <ChessBoard
                  fen={inspectorFen}
                  orientation={selectedGame?.side ?? 'w'}
                  theme={boardTheme}
                  interactive={false}
                  arrows={inspectorArrows}
                  highlightedSquare={highlightedSq}
                />
              </div>

              {activeDeviation ? (
                <div className="coach-card" style={{ minHeight: 0 }}>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
                    <span style={{ color: 'var(--bad-ink)', fontWeight: 600 }}>
                      Dashed red: played {activeDeviation.playedSan} (move {Math.ceil(activeDeviation.ply / 2)})
                    </span>
                    <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                      Solid blue: book {activeDeviation.expectedSan}
                    </span>
                  </div>
                  <p className="coach-copy" style={{ fontSize: 15 }}>
                    <CoachText text={activeDeviation.why} onHighlightSquare={setHighlightedSq} />
                  </p>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => onJumpToFix(activeDeviation.openingId, activeDeviation.variationId, 'learn')}
                    >
                      <BookOpen size={15} />
                      Learn this line
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => onJumpToFix(activeDeviation.openingId, activeDeviation.variationId, 'drill')}
                    >
                      <Repeat size={15} />
                      Drill it
                    </button>
                  </div>
                </div>
              ) : (
                <div className="coach-card" style={{ minHeight: 0 }}>
                  <p className="coach-copy" style={{ fontSize: 15 }}>
                    {selectedGame
                      ? selectedGame.matchedOpeningId
                        ? 'You both followed your book for the whole line in this game.'
                        : 'This opening isn’t in your book yet, so there’s nothing to compare.'
                      : 'Pick an opening to see where the game left your book.'}
                  </p>
                </div>
              )}
            </div>
          </div>
    </>
  );
}
