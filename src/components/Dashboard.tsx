import { useState } from 'react';
import { Download, Flame, Play, Swords, Upload, Zap } from 'lucide-react';
import type { CompiledOpening, CompiledRepertoire, ProgressStore, StudioMode } from '../types';
import { getDueQueue, getOpeningHeat, getStreakInfo, getVariationHeat } from '../engine/srs';
import { MiniBoard } from './MiniBoard';
import { HEAT_LABELS, HeatLegend } from './HeatBadge';

interface DashboardProps {
  repertoire: CompiledRepertoire;
  store: ProgressStore;
  onOpenCourse: (openingId: string, variationId?: string, mode?: StudioMode) => void;
  onStartDueReps: () => void;
  onStartBlitz: () => void;
  onOpenScout: () => void;
  onExportBackup: () => void;
  onImportBackup: (raw: string) => { ok: boolean; message: string };
}

export function Dashboard({
  repertoire,
  store,
  onOpenCourse,
  onStartDueReps,
  onStartBlitz,
  onOpenScout,
  onExportBackup,
  onImportBackup,
}: DashboardProps) {
  const [hoveredVar, setHoveredVar] = useState<Record<string, string | null>>({});
  const [backupOpen, setBackupOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const dueQueue = getDueQueue(repertoire, store);
  const streak = getStreakInfo(store);
  const dueCount = dueQueue.length;
  const estMinutes = Math.max(1, Math.round(dueCount * 0.22));

  const whiteOpenings = repertoire.openings.filter((o) => o.side === 'w');
  const blackOpenings = repertoire.openings.filter((o) => o.side === 'b');

  const learnedCardsCount = Object.values(store.reviews).filter((r) => r.attempts > 0).length;

  const renderCard = (opening: CompiledOpening) => {
    const heat = getOpeningHeat(opening, store);
    const activeHoverId = hoveredVar[opening.id];
    const hoveredVariation = activeHoverId
      ? opening.variations.find((v) => v.id === activeHoverId)
      : null;

    return (
      <div
        key={opening.id}
        className="course-card"
        role="button"
        tabIndex={0}
        onClick={() => onOpenCourse(opening.id, opening.variations[0]?.id, 'outline')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenCourse(opening.id, opening.variations[0]?.id, 'outline');
          }
        }}
      >
        <div className="course-card-top">
          <MiniBoard fen={opening.signatureFen} orientation={opening.side} />
          <div className="course-card-info">
            <h3 className="course-name">
              <span>{opening.shortName}</span>
              {opening.starter && <span className="starter-tag">Start</span>}
            </h3>
            <p className="course-tagline">{opening.tagline}</p>
          </div>
        </div>

        <div className="course-strip-wrap">
          <div className="course-strip-cells" role="group" aria-label={`${opening.name} variation mastery`}>
            {opening.variations.map((variation) => {
              const vHeat = getVariationHeat(variation, store);
              return (
                <button
                  key={variation.id}
                  type="button"
                  className={`strip-cell heat-bg-${vHeat.level}`}
                  title={`${variation.name} — ${HEAT_LABELS[vHeat.level]} (${vHeat.score}%)`}
                  aria-label={`${variation.name}: ${HEAT_LABELS[vHeat.level]}`}
                  onMouseEnter={() => setHoveredVar((cur) => ({ ...cur, [opening.id]: variation.id }))}
                  onMouseLeave={() => setHoveredVar((cur) => ({ ...cur, [opening.id]: null }))}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenCourse(opening.id, variation.id, 'outline');
                  }}
                />
              );
            })}
          </div>
          <div className="course-strip-meta">
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '68%' }}>
              {hoveredVariation ? hoveredVariation.name : `${opening.variations.length} variations`}
            </span>
            <span className={`heat-text-${heat.level}`} style={{ fontWeight: 600 }}>
              {heat.dueCount > 0 ? `${heat.dueCount} due` : HEAT_LABELS[heat.level]}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="dashboard">
      {/* Top Action Strip */}
      <section className="dash-strip">
        <div className="dash-strip-left">
          <div>
            {dueCount > 0 ? (
              <>
                <h1 className="dash-headline tabular">
                  {dueCount} rep{dueCount === 1 ? '' : 's'} due, about {estMinutes} min
                </h1>
                <p className="dash-sub">
                  Pick up right where your memory is cooling. Shared opening moves are never repeated twice.
                </p>
              </>
            ) : learnedCardsCount > 0 ? (
              <>
                <h1 className="dash-headline">You’re done for today</h1>
                <p className="dash-sub">
                  Nothing is due right now. Test your instincts in Spar or learn a new variation below.
                </p>
              </>
            ) : (
              <>
                <h1 className="dash-headline">Learn the idea first. Then lock it in.</h1>
                <p className="dash-sub">
                  Built for 600–800 Elo: pick a Start opening below, explore its outline, and drill the lines.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="dash-meta">
          <div className="streak-chip" title="5 reps a day keeps your streak (1 automatic free miss per week)">
            <Flame size={16} color={streak.currentStreak > 0 ? 'var(--heat-4)' : 'var(--ink-3)'} />
            <span>{streak.currentStreak}d</span>
            <span style={{ color: 'var(--ink-2)', fontWeight: 500 }}>
              ({Math.min(streak.todayReps, streak.dailyGoal)}/{streak.dailyGoal})
            </span>
          </div>

          {dueCount > 0 ? (
            <button type="button" className="btn-primary" onClick={onStartDueReps}>
              <Play size={16} fill="currentColor" />
              Start reps
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={() => onOpenCourse(whiteOpenings[0].id, whiteOpenings[0].variations[0].id, learnedCardsCount > 0 ? 'spar' : 'learn')}
            >
              {learnedCardsCount > 0 ? <Swords size={16} /> : <Play size={16} fill="currentColor" />}
              {learnedCardsCount > 0 ? 'Spar a line' : 'Start Italian Game'}
            </button>
          )}
        </div>
      </section>

      {/* Quick Tools Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <HeatLegend />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={onStartBlitz}
            title="60-second timed combo drill"
          >
            <Zap size={15} />
            60s Blitz {store.blitzHighScore > 0 ? `· Best ${store.blitzHighScore}` : ''}
          </button>
          <button type="button" className="btn-secondary" onClick={onOpenScout}>
            Scout Chess.com games
          </button>
          <button type="button" className="btn-ghost" onClick={() => setBackupOpen(true)}>
            Backup
          </button>
        </div>
      </div>

      {/* White Openings */}
      <section>
        <div className="section-header">
          <h2 className="section-title">
            <span className="side-swatch white" />
            Play as White
          </h2>
          <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>Click any heat cell to jump directly to that variation</span>
        </div>
        <div className="course-grid">{whiteOpenings.map(renderCard)}</div>
      </section>

      {/* Black Openings */}
      <section>
        <div className="section-header">
          <h2 className="section-title">
            <span className="side-swatch black" />
            Play as Black
          </h2>
          <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>Includes Scholar’s Mate, Early Queen, Fried Liver &amp; Bowdler counters</span>
        </div>
        <div className="course-grid">{blackOpenings.map(renderCard)}</div>
      </section>

      {/* Backup / Restore Modal */}
      {backupOpen && (
        <div className="modal-backdrop" onClick={() => setBackupOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="display" style={{ margin: 0, fontSize: 20 }}>Progress Backup</h3>
            <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 14 }}>
              All progress lives in this browser. Export a JSON file to move progress between a laptop and phone or tablet.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn-primary" onClick={onExportBackup}>
                <Download size={15} />
                Download backup JSON
              </button>
            </div>
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 13, color: 'var(--ink-2)' }} htmlFor="import-json-area">
                Or paste backup JSON to merge by latest review timestamp:
              </label>
              <textarea
                id="import-json-area"
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='{"version":1,"reviews":{...}}'
                style={{
                  width: '100%',
                  background: 'var(--surface-0)',
                  border: '1px solid var(--line)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 10,
                  fontSize: 13,
                  resize: 'vertical',
                }}
              />
              {importFeedback && (
                <div style={{ fontSize: 13, color: importFeedback.ok ? 'var(--good)' : 'var(--bad)' }}>
                  {importFeedback.message}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-ghost" onClick={() => setBackupOpen(false)}>
                  Close
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!importText.trim()}
                  onClick={() => {
                    const res = onImportBackup(importText);
                    setImportFeedback(res);
                    if (res.ok) setImportText('');
                  }}
                >
                  <Upload size={15} />
                  Merge backup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
