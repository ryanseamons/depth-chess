import { useState } from 'react';
import { AlertTriangle, BookOpen, ExternalLink, Repeat, Search, Sparkles } from 'lucide-react';
import type { BoardArrow, BoardTheme, CompiledRepertoire, ScoutGameSummary, ScoutReport, StudioMode } from '../types';
import { analyzePgns, buildDemoScoutReport, fetchChessComReport } from '../engine/chesscom';
import { ChessBoard } from './ChessBoard';
import { CoachText } from './CoachText';

interface ScoutViewProps {
  repertoire: CompiledRepertoire;
  savedUsername: string;
  boardTheme: BoardTheme;
  onReportLoaded: (report: ScoutReport) => void;
  onJumpToFix: (openingId: string, variationId: string | undefined, mode: StudioMode) => void;
}

export function ScoutView({ repertoire, savedUsername, boardTheme, onReportLoaded, onJumpToFix }: ScoutViewProps) {
  const [username, setUsername] = useState(savedUsername);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ScoutReport | null>(null);
  const [selectedGame, setSelectedGame] = useState<ScoutGameSummary | null>(null);
  const [highlightedSq, setHighlightedSq] = useState<string | null>(null);
  const [showPgnBox, setShowPgnBox] = useState(false);
  const [pgnInput, setPgnInput] = useState('');
  const [pgnSide, setPgnSide] = useState<'w' | 'b'>('b');

  const applyReport = (next: ScoutReport) => {
    setReport(next);
    setSelectedGame(next.biggestLeak?.sampleGame ?? next.stats[0]?.sampleGame ?? next.games[0] ?? null);
    onReportLoaded(next);
  };

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = username.trim();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchChessComReport(cleaned, repertoire);
      applyReport(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch Chess.com games.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadDemo = () => {
    setError(null);
    const demo = buildDemoScoutReport(repertoire);
    setUsername(demo.username);
    applyReport(demo);
  };

  const handleAnalyzePgn = () => {
    const trimmed = pgnInput.trim();
    if (!trimmed) return;
    setError(null);
    const blocks = trimmed
      .split(/\n\s*\n(?=\[Event)/)
      .map((s) => s.trim())
      .filter(Boolean);
    const next = analyzePgns(
      blocks.map((pgn) => ({ pgn, side: pgnSide })),
      username.trim() || 'Pasted games',
      repertoire,
      false
    );
    if (next.totalGames === 0) {
      setError('Could not parse any standard chess games from that PGN.');
      return;
    }
    applyReport(next);
    setShowPgnBox(false);
  };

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
    <div className="scout-page">
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: 28 }}>
          Chess.com Scout
        </h1>
        <p style={{ margin: '4px 0 0', color: 'var(--ink-2)' }}>
          Pulls public recent games (no password needed), compares every move against your repertoire, and pinpoints the exact move where you leave book.
        </p>
      </div>

      <form className="scout-form" onSubmit={handleFetch}>
        <input
          type="text"
          className="text-input"
          placeholder="Chess.com username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          aria-label="Chess.com username"
        />
        <button type="submit" className="btn-primary" disabled={loading || !username.trim()}>
          <Search size={15} />
          {loading ? 'Scouting…' : 'Scout games'}
        </button>
        <button type="button" className="btn-secondary" onClick={handleLoadDemo}>
          <Sparkles size={15} />
          Try sample 750-Elo profile
        </button>
        <button type="button" className="btn-ghost" onClick={() => setShowPgnBox((v) => !v)}>
          {showPgnBox ? 'Hide PGN paste' : 'Paste PGN'}
        </button>
      </form>

      {error && (
        <div className="coach-watch" role="alert">
          {error}
        </div>
      )}

      {showPgnBox && (
        <div className="modal-card" style={{ width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <strong style={{ fontSize: 14 }}>Paste one or more Chess.com PGNs</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={pgnSide === 'w' ? 'btn-secondary active-action' : 'btn-secondary'}
                onClick={() => setPgnSide('w')}
              >
                Played White
              </button>
              <button
                type="button"
                className={pgnSide === 'b' ? 'btn-secondary active-action' : 'btn-secondary'}
                onClick={() => setPgnSide('b')}
              >
                Played Black
              </button>
            </div>
          </div>
          <textarea
            rows={5}
            value={pgnInput}
            onChange={(e) => setPgnInput(e.target.value)}
            placeholder="1. e4 e5 2. Qh5 g6 3. Qxe5+ ..."
            style={{
              width: '100%',
              background: 'var(--surface-0)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-sm)',
              padding: 10,
              fontSize: 13,
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn-primary" onClick={handleAnalyzePgn} disabled={!pgnInput.trim()}>
              Analyze PGN
            </button>
          </div>
        </div>
      )}

      {report && (
        <>
          {/* Biggest Leak Banner */}
          {report.biggestLeak && (
            <section className="leak-banner">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="coach-slot-label" style={{ color: '#ff8ea1' }}>
                  <AlertTriangle size={14} />
                  Biggest Opening Leak {report.isDemo ? '· Sample 750-Elo Profile' : `· ${report.username}`}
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
                  {report.totalGames} recent standard games by opening
                </span>
                <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                  Click any opening to inspect where you left book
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
                  <span className="coach-slot-label">Book Departure Inspector</span>
                  <div style={{ fontWeight: 600, fontSize: 16, marginTop: 2 }}>
                    {selectedGame ? `${selectedGame.openingName} vs ${selectedGame.opponent}` : 'Select a game'}
                  </div>
                </div>
                {selectedGame && !report.isDemo && selectedGame.url.startsWith('http') && (
                  <a
                    href={selectedGame.url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} />
                    Game
                  </a>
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
                    <span style={{ color: '#ff8ea1', fontWeight: 600 }}>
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
                      : 'Click any row on the left to inspect where the game left book.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
