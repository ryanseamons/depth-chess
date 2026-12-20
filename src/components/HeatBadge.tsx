import type { HeatLevel } from '../types';

export const HEAT_LABELS: Record<HeatLevel, string> = {
  0: 'Unseen',
  1: 'Cold',
  2: 'Warming',
  3: 'Active',
  4: 'Hot',
  5: 'White-hot',
};

export function HeatPill({ level, score, compact = false }: { level: HeatLevel; score?: number; compact?: boolean }) {
  return (
    <span className={`heat-pill heat-text-${level}`} title={`Mastery heat: ${HEAT_LABELS[level]}${score !== undefined ? ` (${score}%)` : ''}`}>
      <span className={`heat-dot heat-bg-${level}`} />
      <span>{HEAT_LABELS[level]}</span>
      {!compact && score !== undefined && <span className="tabular" style={{ opacity: 0.8 }}>{score}%</span>}
    </span>
  );
}

export function HeatLegend() {
  const levels: HeatLevel[] = [0, 1, 2, 3, 4, 5];
  return (
    <div className="heat-legend" aria-label="Thermal mastery scale">
      <span style={{ color: 'var(--ink-3)', fontWeight: 600 }}>Heat:</span>
      {levels.map((lvl) => (
        <span key={lvl} className="heat-legend-item">
          <span className={`heat-dot heat-bg-${lvl}`} />
          <span>{HEAT_LABELS[lvl]}</span>
        </span>
      ))}
    </div>
  );
}
