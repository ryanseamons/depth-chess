import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Compass, LayoutGrid, Radar, Volume2, VolumeX, Zap } from 'lucide-react';
import type { AppView, BoardTheme, ProgressStore, ScoutReport, StudioMode } from './types';
import { getCompiledRepertoire } from './engine/compiler';
import {
  exportProgressJson,
  getDueQueue,
  importProgressJson,
  loadProgress,
  saveProgress,
} from './engine/srs';
import { setSoundMuted } from './utils/sound';
import { Dashboard } from './components/Dashboard';
import { PracticeStudio } from './components/PracticeStudio';
import { ScoutView } from './components/ScoutView';

export function App() {
  const repertoire = useMemo(() => getCompiledRepertoire(), []);
  const [store, setStore] = useState<ProgressStore>(() => loadProgress());
  const [view, setView] = useState<AppView>('dashboard');
  const [openingId, setOpeningId] = useState<string>(repertoire.openings[0].id);
  const [variationId, setVariationId] = useState<string>(repertoire.openings[0].variations[0].id);
  const [studioMode, setStudioMode] = useState<StudioMode>('outline');
  const [globalDueSession, setGlobalDueSession] = useState(false);

  useEffect(() => {
    setSoundMuted(!store.soundEnabled);
    saveProgress(store);
  }, [store]);

  const dueCount = useMemo(() => getDueQueue(repertoire, store).length, [repertoire, store]);
  const boardTheme: BoardTheme = store.boardTheme ?? 'green';

  const updateStore = (updater: (prev: ProgressStore) => ProgressStore) => {
    setStore((prev) => updater(prev));
  };

  const openCourse = (targetOpeningId: string, targetVarId?: string, mode: StudioMode = 'outline') => {
    const op = repertoire.openingById[targetOpeningId] ?? repertoire.openings[0];
    const vId =
      targetVarId && op.variations.some((v) => v.id === targetVarId)
        ? targetVarId
        : op.variations[0].id;
    setOpeningId(op.id);
    setVariationId(vId);
    setGlobalDueSession(false);
    setStudioMode(mode);
    setView('studio');
  };

  const handleStartDueReps = () => {
    const due = getDueQueue(repertoire, store);
    if (due.length > 0) {
      setOpeningId(due[0].openingId);
      setVariationId(due[0].variationId);
    }
    setGlobalDueSession(true);
    setStudioMode('drill');
    setView('studio');
  };

  const handleReportLoaded = (report: ScoutReport) => {
    updateStore((prev) => ({
      ...prev,
      chesscomUsername: report.isDemo ? prev.chesscomUsername : report.username,
      observedOpponentMoves: {
        ...prev.observedOpponentMoves,
        ...report.observedOpponentMoves,
      },
    }));
  };

  const handleExportBackup = () => {
    const json = exportProgressJson(store);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `offbook-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (raw: string) => {
    const res = importProgressJson(raw, store);
    if (!res.ok) return { ok: false, message: res.error };
    setStore(res.store);
    return { ok: true, message: `Merged ${res.mergedCards} position cards cleanly.` };
  };

  return (
    <div className="app-shell">
      <nav className="nav-rail" aria-label="Main navigation">
        <button
          type="button"
          className="brand-mark"
          title="Offbook — Home"
          aria-label="Offbook Home"
          onClick={() => setView('dashboard')}
        >
          <Compass size={20} color="var(--ink)" />
          <span className="brand-mark-heat" />
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'dashboard' ? 'active' : ''}`}
          title="Opening Library & Mastery Map"
          aria-label="Opening Library"
          onClick={() => setView('dashboard')}
        >
          <LayoutGrid size={20} />
          {dueCount > 0 && <span className="rail-badge">{dueCount > 99 ? '99+' : dueCount}</span>}
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'studio' && studioMode !== 'blitz' ? 'active' : ''}`}
          title="Practice Studio (Outline · Learn · Drill · Spar)"
          aria-label="Practice Studio"
          onClick={() => {
            setGlobalDueSession(false);
            setView('studio');
          }}
        >
          <BookOpen size={20} />
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'studio' && studioMode === 'blitz' ? 'active' : ''}`}
          title="60s Blitz"
          aria-label="60s Blitz"
          onClick={() => {
            setGlobalDueSession(false);
            setStudioMode('blitz');
            setView('studio');
          }}
        >
          <Zap size={20} />
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'scout' ? 'active' : ''}`}
          title="Chess.com Scout"
          aria-label="Chess.com Scout"
          onClick={() => setView('scout')}
        >
          <Radar size={20} />
        </button>

        <div className="rail-spacer" />

        <button
          type="button"
          className="rail-btn"
          title={store.soundEnabled ? 'Mute sound' : 'Unmute sound'}
          aria-label={store.soundEnabled ? 'Mute sound' : 'Unmute sound'}
          onClick={() => updateStore((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
        >
          {store.soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
      </nav>

      <main>
        {view === 'dashboard' && (
          <Dashboard
            repertoire={repertoire}
            store={store}
            boardTheme={boardTheme}
            onOpenCourse={openCourse}
            onStartDueReps={handleStartDueReps}
            onStartBlitz={() => openCourse(openingId, variationId, 'blitz')}
            onOpenScout={() => setView('scout')}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}

        {view === 'studio' && (
          <PracticeStudio
            repertoire={repertoire}
            store={store}
            openingId={openingId}
            variationId={variationId}
            mode={studioMode}
            boardTheme={boardTheme}
            globalDueSession={globalDueSession}
            soundEnabled={store.soundEnabled}
            onToggleSound={() =>
              updateStore((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
            }
            onChangeBoardTheme={(nextTheme) =>
              updateStore((prev) => ({ ...prev, boardTheme: nextTheme }))
            }
            onChangeMode={(m) => {
              if (m !== 'drill') setGlobalDueSession(false);
              setStudioMode(m);
            }}
            onSelectOpening={(nextOpId, nextVarId) => {
              const op = repertoire.openingById[nextOpId] ?? repertoire.openings[0];
              setOpeningId(op.id);
              setVariationId(nextVarId ?? op.variations[0].id);
              setGlobalDueSession(false);
            }}
            onSelectVariation={(vId) => {
              setVariationId(vId);
              setGlobalDueSession(false);
            }}
            onUpdateStore={updateStore}
          />
        )}

        {view === 'scout' && (
          <ScoutView
            repertoire={repertoire}
            savedUsername={store.chesscomUsername}
            boardTheme={boardTheme}
            onReportLoaded={handleReportLoaded}
            onJumpToFix={(opId, varId, mode) => openCourse(opId, varId, mode)}
          />
        )}
      </main>
    </div>
  );
}
export default App;
