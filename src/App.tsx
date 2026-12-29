import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Compass, LayoutGrid, ScrollText, Swords, User, Volume2, VolumeX, Zap } from 'lucide-react';
import type { AppView, BoardTheme, ScoutReport, StudioMode } from './types';
import { getCompiledRepertoire } from './engine/compiler';
import { IS_STATIC_DEMO } from './engine/demo';
import { exportProgressJson, getDueQueue, importProgressJson } from './engine/srs';
import { sendGames } from './engine/games';
import { setSoundMuted } from './utils/sound';
import { AccountModal } from './components/AccountModal';
import { Dashboard } from './components/Dashboard';
import { PracticeStudio } from './components/PracticeStudio';
import { PlayView } from './components/PlayView';
import { GamesView } from './components/GamesView';
import { usePlayer } from './components/usePlayer';

export function App() {
  const repertoire = useMemo(() => getCompiledRepertoire(), []);
  const [view, setView] = useState<AppView>('dashboard');
  const [openingId, setOpeningId] = useState<string>(repertoire.openings[0].id);
  const [variationId, setVariationId] = useState<string>(repertoire.openings[0].variations[0].id);
  const [studioMode, setStudioMode] = useState<StudioMode>('learn');
  const [learnStagePref, setLearnStagePref] = useState<'guided' | 'recall'>('guided');
  const [globalDueSession, setGlobalDueSession] = useState(false);

  const player = usePlayer(repertoire);
  const { store, user, updateStore, updateSettings, syncStatus } = player;
  const [accountOpen, setAccountOpen] = useState(false);
  const [welcomed, setWelcomed] = useState(false);
  // First visit on a self-hosted server: ask for a name. Static demos open straight to the board.
  const welcome = !IS_STATIC_DEMO && player.ready && !user && !welcomed && syncStatus !== 'offline';

  useEffect(() => {
    setSoundMuted(!store.soundEnabled);
  }, [store.soundEnabled]);

  const dueCount = useMemo(() => getDueQueue(repertoire, store).length, [repertoire, store]);
  const boardTheme: BoardTheme = store.boardTheme ?? 'linen';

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

  const handleReportLoaded = useCallback((report: ScoutReport) => {
    updateStore((prev) => ({
      ...prev,
      observedOpponentMoves: {
        ...prev.observedOpponentMoves,
        ...report.observedOpponentMoves,
      },
    }));
  }, [updateStore]);

  const [gameToOpen, setGameToOpen] = useState<string | null>(null);
  const handleOpened = useCallback(() => setGameToOpen(null), []);
  const handleFinished = useCallback(() => {
    if (user) void sendGames(user.id);
  }, [user]);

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
    updateStore(() => res.store);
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
          className={`rail-btn ${view === 'play' ? 'active' : ''}`}
          title="Play a bot"
          aria-label="Play a bot"
          onClick={() => setView('play')}
        >
          <Swords size={20} />
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'games' ? 'active' : ''}`}
          title="Your games"
          aria-label="Your games"
          onClick={() => setView('games')}
        >
          <ScrollText size={20} />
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
          onClick={() => updateSettings({ soundEnabled: !store.soundEnabled })}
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
            onOpenGames={() => setView('games')}
            onOpenPlay={() => setView('play')}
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
              updateSettings({ soundEnabled: !store.soundEnabled })
            }
            onChangeBoardTheme={(nextTheme) =>
              updateSettings({ boardTheme: nextTheme })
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

        {view === 'play' && (
          <PlayView
            owner={user?.id ?? null}
            playerName={user?.name ?? null}
            repertoire={repertoire}
            store={store}
            boardTheme={boardTheme}
            onUpdateStore={updateStore}
            onFinished={handleFinished}
            onReview={(id) => {
              setGameToOpen(id);
              setView('games');
            }}
          />
        )}

        {view === 'games' && (
          <GamesView
            owner={user?.id ?? null}
            playerName={user?.name ?? null}
            repertoire={repertoire}
            boardTheme={boardTheme}
            openGameId={gameToOpen}
            onOpened={handleOpened}
            onNeedName={() => setAccountOpen(true)}
            onLinked={(username) => updateSettings({ chesscomUsername: username })}
            onReport={handleReportLoaded}
            onPractice={(opId, varId, mode) => openCourse(opId, varId, mode)}
            onPlay={() => setView('play')}
          />
        )}
      </main>

      <AccountModal
        open={accountOpen || welcome}
        welcome={welcome}
        onClose={() => {
          setAccountOpen(false);
          setWelcomed(true);
        }}
        user={user}
        profiles={player.profiles}
        googleClientId={player.googleClientId}
        tailscaleLogin={player.tailscaleLogin}
        syncStatus={syncStatus}
        guestProgress={player.guestProgress}
        onAuthChange={player.handleAuthChange}
        onLoggedOut={player.handleLoggedOut}
      />
    </div>
  );
}
export default App;
