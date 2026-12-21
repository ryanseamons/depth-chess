import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Compass, LayoutGrid, Radar, User, Volume2, VolumeX, Zap } from 'lucide-react';
import type { AppView, BoardTheme, ProgressStore, ScoutReport, StudioMode } from './types';
import { getCompiledRepertoire } from './engine/compiler';
import {
  createEmptyStore,
  exportProgressJson,
  getDueQueue,
  importProgressJson,
  loadProgress,
  saveProgress,
} from './engine/srs';
import {
  type AuthActionResponse,
  type AuthUser,
  type ProfileSummary,
  fetchAuthMe,
  pushProgressToServer,
} from './engine/sync';
import { setSoundMuted } from './utils/sound';
import { AccountModal } from './components/AccountModal';
import { Dashboard } from './components/Dashboard';
import { PracticeStudio } from './components/PracticeStudio';
import { ScoutView } from './components/ScoutView';

export function App() {
  const repertoire = useMemo(() => getCompiledRepertoire(), []);
  const [store, setStore] = useState<ProgressStore>(() => loadProgress());
  const [view, setView] = useState<AppView>('dashboard');
  const [openingId, setOpeningId] = useState<string>(repertoire.openings[0].id);
  const [variationId, setVariationId] = useState<string>(repertoire.openings[0].variations[0].id);
  const [studioMode, setStudioMode] = useState<StudioMode>('learn');
  const [learnStagePref, setLearnStagePref] = useState<'guided' | 'recall'>('guided');
  const [globalDueSession, setGlobalDueSession] = useState(false);

  // Sync & Profiles state
  const [accountOpen, setAccountOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [tailscaleLogin, setTailscaleLogin] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline'>('idle');
  const skipNextPushRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  // Bootstrap server identity & SQLite progress on mount
  useEffect(() => {
    let active = true;
    fetchAuthMe().then((me) => {
      if (!active) return;
      if (!me) {
        setSyncStatus('offline');
        return;
      }
      setUser(me.user);
      setProfiles(me.profiles);
      setGoogleClientId(me.googleClientId);
      setTailscaleLogin(me.tailscaleIdentity?.login ?? null);

      if (me.user) {
        if (me.progress) {
          skipNextPushRef.current = true;
          setStore(me.progress);
          setSyncStatus('synced');
        } else {
          // Seed new profile with existing local browser progress if any
          const local = loadProgress();
          if (Object.keys(local.reviews).length > 0) {
            void pushProgressToServer(local, true).then((res) => {
              if (!active) return;
              if (res) setSyncStatus('synced');
            });
          } else {
            setSyncStatus('synced');
          }
        }
      } else {
        setSyncStatus('idle');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist locally & debounce push to SQLite when signed in
  useEffect(() => {
    setSoundMuted(!store.soundEnabled);
    saveProgress(store);

    if (!user) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    setSyncStatus('syncing');
    syncTimerRef.current = window.setTimeout(() => {
      void pushProgressToServer(store, false).then((res) => {
        setSyncStatus(res ? 'synced' : 'offline');
      });
    }, 350);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [store, user]);

  const handleAuthChange = (res: AuthActionResponse) => {
    setUser(res.user);
    setProfiles(res.profiles);
    skipNextPushRef.current = true;
    setStore(res.progress ?? createEmptyStore());
    setSyncStatus('synced');
  };

  const handleLoggedOut = () => {
    setUser(null);
    setSyncStatus('idle');
    // Refresh profile list / Tailscale state
    void fetchAuthMe().then((me) => {
      if (!me) return;
      setProfiles(me.profiles);
      setUser(me.user);
      if (me.user && me.progress) {
        skipNextPushRef.current = true;
        setStore(me.progress);
        setSyncStatus('synced');
      }
    });
  };

  const dueCount = useMemo(() => getDueQueue(repertoire, store).length, [repertoire, store]);
  const boardTheme: BoardTheme = store.boardTheme ?? 'linen';

  const updateStore = (updater: (prev: ProgressStore) => ProgressStore) => {
    setStore((prev) => updater(prev));
  };

  const openCourse = (
    targetOpeningId: string,
    targetVarId?: string,
    mode: StudioMode = 'learn',
    learnStage: 'guided' | 'recall' = 'guided'
  ) => {
    const op = repertoire.openingById[targetOpeningId] ?? repertoire.openings[0];
    const vId =
      targetVarId && op.variations.some((v) => v.id === targetVarId)
        ? targetVarId
        : op.variations[0].id;
    setOpeningId(op.id);
    setVariationId(vId);
    setLearnStagePref(learnStage);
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
          title={user ? `${user.name} (Switch profile / Sync)` : 'Sign in or pick a player profile'}
          aria-label="Player profile"
          onClick={() => setAccountOpen(true)}
        >
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt=""
              style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }}
            />
          ) : user ? (
            <span className="profile-avatar-fallback" style={{ width: 28, height: 28, fontSize: 12 }}>
              {user.name.slice(0, 1).toUpperCase()}
            </span>
          ) : (
            <User size={19} />
          )}
          {user && syncStatus === 'synced' && <span className="sync-dot" />}
        </button>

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
            initialLearnStage={learnStagePref}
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
            onBackToLibrary={() => setView('dashboard')}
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

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        user={user}
        profiles={profiles}
        googleClientId={googleClientId}
        tailscaleLogin={tailscaleLogin}
        syncStatus={syncStatus}
        currentStore={store}
        onAuthChange={handleAuthChange}
        onLoggedOut={handleLoggedOut}
      />
    </div>
  );
}
export default App;
