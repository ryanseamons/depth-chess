import { useState } from 'react';
import { Download, Flame, Lock, Play, Swords, Upload, Zap } from 'lucide-react';
import type { BoardTheme, CompiledOpening, CompiledRepertoire, ProgressStore, StudioMode } from '../types';
import { IS_STATIC_DEMO } from '../engine/demo';
import { getDueQueue, getNextStep, getOpeningHeat, getStreakInfo, getVariationHeat } from '../engine/srs';
import { MiniBoard } from './MiniBoard';
import { HEAT_LABELS, HeatLegend } from './HeatBadge';

interface DashboardProps {
  repertoire: CompiledRepertoire;
  store: ProgressStore;
  boardTheme: BoardTheme;
  onOpenCourse: (
    openingId: string,
    variationId?: string,
    mode?: StudioMode,
    learnStage?: 'guided' | 'recall'
  ) => void;
  onStartDueReps: () => void;
  onStartBlitz: () => void;
  onOpenGames: () => void;
  onOpenPlay: () => void;
  onExportBackup: () => void;
  onImportBackup: (raw: string) => { ok: boolean; message: string };
}

export function Dashboard({
  repertoire,
  store,
  boardTheme,
  onOpenCourse,
  onStartDueReps,
  onStartBlitz,
  onOpenGames,
  onOpenPlay,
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
  const estMinutes = Math.max(1, Math.round(dueCount * 0.25));

  const whiteOpenings = repertoire.openings.filter((o) => o.side === 'w');
  const blackOpenings = repertoire.openings.filter((o) => o.side === 'b');

  const learnedCardsCount = Object.values(store.reviews).filter((r) => r.attempts > 0).length;
  const blitzUnlocked = learnedCardsCount >= 8;

  // One clear next thing: reviews that are due, then finish what was started, then the next new line.
  const next = getNextStep(repertoire, store);
  const heroOpening = repertoire.openingById[next.openingId];
  const nextLine = repertoire.variationById[next.variationId];
  const nextMoves = nextLine.studentCardIds.length;
  const started = Object.keys(store.walkthroughs ?? {}).length > 0 || learnedCardsCount > 0;

  const renderCard = (opening: CompiledOpening) => {
    const heat = getOpeningHeat(opening, store);
    const activeHoverId = hoveredVar[opening.id];
    const hoveredVariation = activeHoverId
      ? opening.variations.find((v) => v.id === activeHoverId)
      : null;
    const walkedCount = opening.variations.filter((v) => store.walkthroughs?.[v.id]).length;
    const isLater = !opening.starter && heat.score === 0 && walkedCount === 0;

    return (
      <div
        key={opening.id}
        className={`course-card ${isLater ? 'later' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => onOpenCourse(opening.id, opening.variations[0]?.id, 'learn', 'guided')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenCourse(opening.id, opening.variations[0]?.id, 'learn', 'guided');
          }
        }}
      >
        <div className="course-card-top">
          <MiniBoard fen={opening.signatureFen} orientation={opening.side} size={86} theme={boardTheme} />
          <div className="course-card-info">
            <h3 className="course-name">
              <span>{opening.shortName}</span>
              {opening.starter ? (
                <span className="starter-tag">Start</span>
              ) : isLater ? (
                <span style={{ fontSize: 11, color: 'var(--ink-3)', fontWeight: 500 }}>Later</span>
              ) : null}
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
                  className={`strip-cell heat-bg-${vHeat.level} ${vHeat.level === 0 && store.walkthroughs?.[variation.id] ? 'walked' : ''}`}
                  title={`${variation.name}: ${vHeat.level === 0 && store.walkthroughs?.[variation.id] ? 'Walked through' : HEAT_LABELS[vHeat.level]}`}
                  aria-label={`${variation.name}: ${vHeat.level === 0 && store.walkthroughs?.[variation.id] ? 'Walked through' : HEAT_LABELS[vHeat.level]}`}
                  onMouseEnter={() => setHoveredVar((cur) => ({ ...cur, [opening.id]: variation.id }))}
                  onMouseLeave={() => setHoveredVar((cur) => ({ ...cur, [opening.id]: null }))}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenCourse(opening.id, variation.id, 'learn', 'guided');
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
              {heat.dueCount > 0
                ? `${heat.dueCount} due`
                : heat.level === 0 && walkedCount > 0
                  ? `${walkedCount} walked through`
                  : HEAT_LABELS[heat.level]}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="dashboard">
      {/* Today Hero Card */}
      <section className="today-hero">
        <MiniBoard fen={heroOpening.signatureFen} orientation={heroOpening.side} size={112} theme={boardTheme} />

        <div>
          <div className="today-hero-kicker">
            {IS_STATIC_DEMO
              ? 'DEPTH // INTERACTIVE BROWSER DEMO'
              : 'DEPTH // PERSONAL CHESS STUDIO'}
          </div>
          {dueCount > 0 ? (
            <>
              <h1 className="dash-headline tabular">
                {dueCount} rep{dueCount === 1 ? '' : 's'} due — about {estMinutes} min
              </h1>
              <p className="dash-sub">
                Learn why chess moves work + plug in your own AI coach. Shared opening moves are never repeated twice.
              </p>
            </>
          ) : next.kind === 'solo' ? (
            <>
              <h1 className="dash-headline">Now try {nextLine.name} by yourself</h1>
              <p className="dash-sub">
                You’ve walked through it. Play the {nextMoves} moves from memory and it goes into your reviews.
              </p>
            </>
          ) : next.kind === 'walk' ? (
            <>
              <h1 className="dash-headline">
                {started ? `Next: ${nextLine.name}` : `Start with the ${heroOpening.name}`}
              </h1>
              <p className="dash-sub">
                {started
                  ? `${heroOpening.name}. ${nextLine.spotCue}`
                  : `Learn the idea behind ${nextMoves} moves, then play them from memory.`}
              </p>
            </>
          ) : (
            <>
              <h1 className="dash-headline">You know every line</h1>
              <p className="dash-sub">Nothing is due. Test yourself in Spar.</p>
            </>
          )}
        </div>

        <div className="dash-meta" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {dueCount > 0 ? (
              <button type="button" className="btn-primary" onClick={onStartDueReps}>
                <Play size={16} fill="currentColor" />
                Start reps
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary"
                onClick={() =>
                  onOpenCourse(
                    next.openingId,
                    next.variationId,
                    next.kind === 'spar' ? 'spar' : 'learn',
                    next.kind === 'solo' ? 'recall' : 'guided'
                  )
                }
              >
                {next.kind === 'spar' ? <Swords size={15} /> : <Play size={16} fill="currentColor" />}
                {next.kind === 'solo' ? 'Play it by myself' : next.kind === 'walk' ? 'Walk me through it' : 'Spar'}
              </button>
            )}
          </div>

          <div
            className="streak-chip"
            title="5 reps a day keeps your streak (1 automatic free miss per week)"
          >
            <Flame size={15} color={streak.currentStreak > 0 || streak.todayReps >= 5 ? 'var(--heat-4)' : 'var(--ink-3)'} />
            <span>
              {streak.currentStreak}-day streak · {Math.min(streak.todayReps, streak.dailyGoal)} of {streak.dailyGoal} today
            </span>
          </div>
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
            title={
              blitzUnlocked
                ? '60-second timed combo drill from your learned positions'
                : `Learn 8 opening moves to unlock 60s Blitz (${learnedCardsCount}/8 learned)`
            }
          >
            {blitzUnlocked ? <Zap size={15} /> : <Lock size={14} />}
            60s Blitz{' '}
            {blitzUnlocked
              ? store.blitzHighScore > 0
                ? `· Best ${store.blitzHighScore}`
                : ''
              : `· ${learnedCardsCount}/8 learned`}
          </button>
          <button type="button" className="btn-secondary" onClick={onOpenPlay}>
            Play a bot
          </button>
          <button type="button" className="btn-secondary" onClick={onOpenGames}>
            Your games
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
          <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>Start with Italian or London · click any heat cell to open that line</span>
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
              Your progress saves by itself. This is an extra copy you can keep.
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
