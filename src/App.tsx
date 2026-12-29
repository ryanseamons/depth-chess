import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, LayoutGrid, ScrollText, Swords, User, Volume2, VolumeX, Zap } from 'lucide-react';
import type { AppView, BoardTheme, ScoutReport, StudioEdition, StudioMode } from './types';
import { getCompiledRepertoire } from './engine/compiler';
import { IS_STATIC_DEMO } from './engine/demo';
import { exportProgressJson, getDueQueue, importProgressJson } from './engine/srs';
import { sendGames } from './engine/games';
import { setSoundMuted } from './utils/sound';
import { AccountModal } from './components/AccountModal';
import { Dashboard } from './components/Dashboard';
import { DepthMark } from './components/DepthMark';
import { EditionPicker } from './components/EditionPicker';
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
  const studioEdition: StudioEdition = store.studioEdition ?? 'neon-noir';
  const boardTheme: BoardTheme = store.boardTheme ?? 'auto';

  useEffect(() => {
    document.documentElement.dataset.edition = studioEdition;
  }, [studioEdition]);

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
    a.download = `depth-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
      <header className="top-nav" aria-label="Main navigation">
        <div className="top-nav-inner">
          <button
            type="button"
            className="brand-lockup"
            title="Depth — Home"
            aria-label="Depth Home"
            onClick={() => setView('dashboard')}
          >
            <DepthMark size={26} />
            <span className="brand-wordmark">DEPTH</span>
          </button>

          <nav className="top-nav-links" aria-label="Primary sections">
            <button
              type="button"
              className={`top-nav-link ${view === 'dashboard' ? 'active' : ''}`}
              aria-label="Opening Library"
              onClick={() => setView('dashboard')}
            >
              <span>Openings</span>
              {dueCount > 0 && <span className="nav-due-pill tabular">{dueCount > 99 ? '99+' : dueCount}</span>}
            </button>

            <button
              type="button"
              className={`top-nav-link ${view === 'studio' && studioMode !== 'blitz' ? 'active' : ''}`}
              aria-label="Practice Studio"
              onClick={() => {
                setGlobalDueSession(false);
                if (studioMode === 'blitz') setStudioMode('learn');
                setView('studio');
              }}
            >
              <span>Practice</span>
            </button>

            <button
              type="button"
              className={`top-nav-link ${view === 'studio' && studioMode === 'blitz' ? 'active' : ''}`}
              aria-label="60s Blitz"
              onClick={() => {
                setGlobalDueSession(false);
                setStudioMode('blitz');
                setView('studio');
              }}
            >
              <span>60s Blitz</span>
            </button>

            <button
              type="button"
              className={`top-nav-link ${view === 'play' ? 'active' : ''}`}
              aria-label="Play a bot"
              onClick={() => setView('play')}
            >
              <span>Bots</span>
            </button>

            <button
              type="button"
              className={`top-nav-link ${view === 'games' ? 'active' : ''}`}
              aria-label="Your games"
              onClick={() => setView('games')}
            >
              <span>Your Games</span>
            </button>
          </nav>

          <div className="top-nav-actions">
            <EditionPicker
              edition={studioEdition}
              boardTheme={boardTheme}
              onChangeEdition={(nextEdition) => updateSettings({ studioEdition: nextEdition })}
              onChangeBoardTheme={(nextBoard) => updateSettings({ boardTheme: nextBoard })}
            />

            <button
              type="button"
              className="header-icon-btn desk-only"
              title={store.soundEnabled ? 'Mute sound' : 'Unmute sound'}
              aria-label={store.soundEnabled ? 'Mute sound' : 'Unmute sound'}
              onClick={() => updateSettings({ soundEnabled: !store.soundEnabled })}
            >
              {store.soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>

            <button
              type="button"
              className="header-profile-btn"
              title={user ? `${user.name} (Switch profile / Sync)` : 'Sign in or pick a player profile'}
              aria-label="Player profile"
              onClick={() => setAccountOpen(true)}
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt=""
                  style={{ width: 24, height: 24, borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : user ? (
                <span className="profile-avatar-fallback" style={{ width: 24, height: 24, fontSize: 11 }}>
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
              ) : (
                <User size={16} />
              )}
              {user && <span className="header-profile-name">{user.name}</span>}
              {user && syncStatus === 'synced' && <span className="sync-dot" />}
            </button>
          </div>
        </div>
      </header>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`rail-btn ${view === 'dashboard' ? 'active' : ''}`}
          aria-label="Opening Library"
          onClick={() => setView('dashboard')}
        >
          <LayoutGrid size={19} />
          {dueCount > 0 && <span className="rail-badge">{dueCount > 99 ? '99+' : dueCount}</span>}
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'studio' && studioMode !== 'blitz' ? 'active' : ''}`}
          aria-label="Practice Studio"
          onClick={() => {
            setGlobalDueSession(false);
            if (studioMode === 'blitz') setStudioMode('learn');
            setView('studio');
          }}
        >
          <BookOpen size={19} />
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'studio' && studioMode === 'blitz' ? 'active' : ''}`}
          aria-label="60s Blitz"
          onClick={() => {
            setGlobalDueSession(false);
            setStudioMode('blitz');
            setView('studio');
          }}
        >
          <Zap size={19} />
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'play' ? 'active' : ''}`}
          aria-label="Play a bot"
          onClick={() => setView('play')}
        >
          <Swords size={19} />
        </button>

        <button
          type="button"
          className={`rail-btn ${view === 'games' ? 'active' : ''}`}
          aria-label="Your games"
          onClick={() => setView('games')}
        >
          <ScrollText size={19} />
        </button>

        <button
          type="button"
          className="rail-btn"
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
