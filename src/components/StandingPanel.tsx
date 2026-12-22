import { useEffect, useState } from 'react';
import { type PlayerStats, type Quality, fetchStats } from '../engine/games';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A plain summary of how their real games are going. */
export function StandingPanel({ refresh }: { refresh: string }) {
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let stop = false;
    fetchStats().then((s) => { if (!stop) { setStats(s); setError(false); } }).catch(() => !stop && setError(true));
    return () => { stop = true; };
  }, [refresh]);

  if (error && !stats) return <p className="page-sub">Couldn’t load this right now.</p>;
  if (!stats) return <p className="page-sub">Adding it up…</p>;
  const { totals, ratings, phases, patterns, winningPositions: won, clock } = stats;
  if (!totals.all.games) return <p className="page-sub">Bring in your Chess.com games to see where you stand. Bot games are counted on the Play page.</p>;

  const parts = (['opening', 'middlegame', 'endgame'] as const).filter((p) => phases[p] && phases[p]!.moves >= 20);
  const worst = Math.max(1, ...parts.map((p) => phases[p]!.chanceLostPerMove));
  return (
    <div className="standing">
      <div className="stat-row">
        {ratings.slice(0, 3).map((r) => (
          <Stat key={r.timeClass} label={`${r.timeClass[0].toUpperCase()}${r.timeClass.slice(1)} rating`} value={String(r.now)} note={`Best ${r.peak}. ${plural(r.games, 'rated game')}`} />
        ))}
        <Stat label="Last 30 games" value={`${totals.last30.wins}–${totals.last30.losses}–${totals.last30.draws}`} note="Won, lost, drawn" />
        <Stat label="With White / Black" value={`${totals.asWhite.score ?? '–'}% / ${totals.asBlack.score ?? '–'}%`} note="Points scored" />
      </div>

      {stats.analysedGames > 0 && (
        <>
          <section>
            <h2 className="section-title">What costs you the most</h2>
            <p className="page-sub">From the {plural(stats.analysedGames, 'game')} Stockfish has checked.</p>
            {patterns.length ? (
              <ol className="pattern-list">
                {patterns.slice(0, 6).map((p) => (
                  <li key={p.tag}>
                    <span className="pattern-name">{p.label}</span>
                    <span className="tabular dim">{p.games} of {plural(stats.analysedGames, 'game')}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="page-sub">Nothing stands out yet.</p>}
          </section>

          {parts.length > 0 && (
            <section>
              <h2 className="section-title">Which part of the game</h2>
              <p className="page-sub">Winning chance you give up on a typical move. Shorter is better.</p>
              <div className="phase-bars">
                {parts.map((p) => <PhaseBar key={p} name={p} quality={phases[p]!} max={worst} />)}
              </div>
            </section>
          )}

          <section>
            <h2 className="section-title">Finishing and pace</h2>
            <p className="coach-copy">
              {won.games ? `You reached a winning position in ${plural(won.games, 'game')} and won ${won.won} of them.` : 'No winning positions to count yet.'}
              {clock && clock.blunders >= 5 ? ` ${clock.blundersIn3SecondsPercent}% of your blunders were played in 3 seconds or less, against ${clock.movesIn3SecondsPercent}% of all your moves.` : ''}
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="standing-stat">
      <span className="dim">{label}</span>
      <strong className="display tabular">{value}</strong>
      <span className="dim">{note}</span>
    </div>
  );
}

function PhaseBar({ name, quality, max }: { name: string; quality: Quality; max: number }) {
  return (
    <div className="phase-bar" title={`${quality.moves} moves, ${quality.blunderPercent}% blunders`}>
      <span>{name[0].toUpperCase() + name.slice(1)}</span>
      <span className="phase-track"><span style={{ width: `${(100 * quality.chanceLostPerMove) / max}%` }} /></span>
      <span className="tabular">{quality.chanceLostPerMove} points</span>
    </div>
  );
}
