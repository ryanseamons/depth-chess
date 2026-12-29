import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot as BotIcon, RefreshCw } from 'lucide-react';
import type { BoardTheme, CompiledRepertoire, ScoutReport, StudioMode } from '../types';
import { analyzePgns } from '../engine/chesscom';
import { IS_STATIC_DEMO, buildDemoScoutReport } from '../engine/demo';
import { botById } from '../engine/bots';
import {
  type FinishedGame, type GamesStatus, type ListedGame, type Outcome, connectChesscom, fetchGames, fetchGamesStatus, queueGame, sendGames,
} from '../engine/games';
import { AgentPanel } from './AgentPanel';
import { GameViewer, endedText } from './GameViewer';
import { BotFace } from './PlayView';
import { ScoutView } from './ScoutView';
import { StandingPanel } from './StandingPanel';

interface GamesViewProps {
  owner: string | null;
  playerName: string | null;
  repertoire: CompiledRepertoire;
  boardTheme: BoardTheme;
  /** Open this game first, such as the one just played. */
  openGameId: string | null;
  onOpened: () => void;
  onNeedName: () => void;
  onLinked: (username: string) => void;
  onReport: (report: ScoutReport) => void;
  onPractice: (openingId: string, variationId: string | undefined, mode: StudioMode) => void;
  onPlay: () => void;
}

type Tab = 'games' | 'openings' | 'standing' | 'coach';
type Filter = 'all' | 'win' | 'loss' | 'bots' | 'openings' | 'wins';
const FILTERS: Array<[Filter, string]> = [
  ['all', 'All'], ['win', 'Won'], ['loss', 'Lost'], ['openings', 'Bad starts'], ['wins', 'Let slip'], ['bots', 'Bots'],
];
const PAGE = 40;

const matches = (g: ListedGame, filter: Filter) =>
  filter === 'all' || (filter === 'bots' ? g.source === 'bot' : filter === 'win' || filter === 'loss' ? g.outcome === filter : Boolean(g.story?.lists.includes(filter)));

export function GamesView({ owner, playerName, repertoire, boardTheme, openGameId, onOpened, onNeedName, onLinked, onReport, onPractice, onPlay }: GamesViewProps) {
  const [tab, setTab] = useState<Tab>('games');
  const [games, setGames] = useState<ListedGame[] | null>(null);
  const [status, setStatus] = useState<GamesStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [showSampleScout, setShowSampleScout] = useState(IS_STATIC_DEMO);
  const scroll = useRef(0);
  const sampleReport = useMemo(() => buildDemoScoutReport(repertoire), [repertoire]);

  const load = useCallback(async () => {
    try {
      const { games: list, ...rest } = await fetchGames();
      setGames(list);
      setStatus(rest);
      setError(null);
    } catch (err) {
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : 'Can’t reach Offbook right now. Your games are safe.');
    }
  }, []);

  useEffect(() => {
    setGames(null);
    setStatus(null);
    setOpenId(null);
    if (!owner) return;
    void sendGames(owner).then(load);
  }, [owner, load]);

  // While games are coming in or being checked, keep the list fresh.
  const busy = Boolean(status?.chesscom.running || status?.waiting);
  const seen = `${status?.count}/${status?.waiting}`;
  const seenRef = useRef(seen);
  seenRef.current = seen;
  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(async () => {
      try {
        const next = await fetchGamesStatus();
        if (`${next.count}/${next.waiting}` !== seenRef.current || !next.chesscom.running) await load();
        else setStatus(next);
      } catch {
        // Try again on the next tick.
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [busy, load]);

  useEffect(() => {
    if (!openGameId || !games) return;
    if (games.some((g) => g.id === openGameId)) {
      setOpenId(openGameId);
      onOpened();
    }
  }, [openGameId, games, onOpened]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (games ?? []).filter((g) => matches(g, filter) && (!q || `${g.opponent} ${g.opening ?? ''}`.toLowerCase().includes(q)));
  }, [games, filter, search]);

  // How the newest games compare with the openings being learned.
  const report = useMemo(() => {
    const recent = (games ?? []).filter((g) => g.source !== 'bot' && !g.startFen && g.san).slice(0, 200);
    if (!recent.length) return null;
    return analyzePgns(
      recent.map((g) => ({
        pgn: g.san, side: g.you, url: g.url ?? '', endTime: g.playedAt, opponent: g.opponent, opponentRating: g.opponentRating ?? 0,
        playerRating: g.myRating ?? 0, result: g.outcome, timeClass: g.timeClass ?? '', name: g.opening ?? undefined,
      })),
      status?.chesscom.username ?? playerName ?? 'You',
      repertoire
    );
  }, [games, repertoire, status?.chesscom.username, playerName]);
  const reported = useRef<ScoutReport | null>(null);
  useEffect(() => {
    if (!report || reported.current?.totalGames === report.totalGames) return;
    reported.current = report;
    onReport(report); // Spar uses what real opponents play
  }, [report, onReport]);

  const open = games?.find((g) => g.id === openId);
  if (open) {
    return (
      <GameViewer
        key={open.id}
        game={open}
        repertoire={repertoire}
        boardTheme={boardTheme}
        onBack={() => {
          setOpenId(null);
          void load();
          requestAnimationFrame(() => window.scrollTo(0, scroll.current));
        }}
        onPractice={onPractice}
      />
    );
  }

  const show = (id: string) => {
    scroll.current = window.scrollY;
    setOpenId(id);
    window.scrollTo(0, 0);
  };
  const username = status?.chesscom.username;

  return (
    <div className="scout-page">
      <div>
        <h1 className="display page-title">Your games</h1>
        {username && !changing ? (
          <p className="page-sub">
            Chess.com: {username}{' '}
            <button type="button" className="link-btn inline" onClick={() => setChanging(true)}>Change</button>
          </p>
        ) : (
          <p className="page-sub">Everything you’ve played, with Stockfish’s notes on what happened.</p>
        )}
      </div>

      {IS_STATIC_DEMO ? (
        <>
          <div
            className="coach-card"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 16,
              padding: '14px 18px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 420px', minWidth: 0 }}>
              <span className="coach-slot-label">Interactive Sample Scout · 750-Elo Profile</span>
              <p className="coach-copy" style={{ maxWidth: 'none', fontSize: 14 }}>
                This demo runs 100% in your browser. Self-host locally (<code>npm run serve</code>) to import up to 3,000 Chess.com games, run Stockfish game review, and unlock your private AI coach link.
              </p>
            </div>
            <div className="button-row" style={{ marginTop: 0, flexShrink: 0 }}>
              <button type="button" className="btn-secondary" onClick={onPlay}><BotIcon size={16} />Play a bot</button>
              <a className="btn-ghost" href="https://github.com/ryanseamons/offbook" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Self-host on GitHub ↗</a>
            </div>
          </div>
          <ScoutView report={sampleReport} boardTheme={boardTheme} onJumpToFix={onPractice} />
        </>
      ) : !owner ? (
        <div className="coach-card">
          <p className="coach-copy">Pick your name first, so your games are saved for you.</p>
          <div className="button-row"><button type="button" className="btn-primary" onClick={onNeedName}>Pick my name</button></div>
        </div>
      ) : (
        <>
          {status && (!username || changing) && (
            <ConnectForm
              current={username ?? ''}
              onCancel={changing ? () => setChanging(false) : undefined}
              onDone={(name) => {
                setChanging(false);
                onLinked(name);
                void load();
              }}
            />
          )}
          {status?.chesscom.running && (
            <p className="page-sub busy-line" role="status"><RefreshCw size={14} className="spin" />Bringing in your Chess.com games. {status.count} so far.</p>
          )}
          {!status?.chesscom.running && Boolean(status?.waiting) && (
            <p className="page-sub busy-line" role="status"><RefreshCw size={14} className="spin" />Stockfish is checking your newest games. {status!.waiting} to go.</p>
          )}
          {(error || status?.chesscom.error) && <div className="coach-watch" role="alert">{error ?? status?.chesscom.error}</div>}

          <div className="mode-tabs games-tabs" role="tablist" aria-label="Your games">
            {([['games', 'Games'], ['openings', 'Openings'], ['standing', 'Where I stand'], ['coach', 'AI coach']] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={`mode-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>

          {tab === 'games' && games && games.length > 0 && (
            <>
              <div className="filter-row">
                {FILTERS.map(([id, label]) => (
                  <button key={id} type="button" className={`var-chip ${filter === id ? 'active' : ''}`} aria-pressed={filter === id} onClick={() => { setFilter(id); setShown(PAGE); }}>
                    {label} <span className="tabular">{games.filter((g) => matches(g, id)).length}</span>
                  </button>
                ))}
                <input type="search" className="text-input" placeholder="Opponent or opening" aria-label="Search games" value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }} />
              </div>
              {filter === 'openings' && <p className="page-sub">You were in trouble after move 10.</p>}
              {filter === 'wins' && <p className="page-sub">You were winning at some point and didn’t win.</p>}
              <div className="game-list">
                {list.slice(0, shown).map((g) => <GameRow key={g.id} game={g} onOpen={() => show(g.id)} />)}
                {!list.length && <p className="page-sub">No games like that.</p>}
              </div>
              {list.length > shown && <button type="button" className="btn-secondary" onClick={() => setShown((n) => n + PAGE * 2)}>Show more ({list.length - shown} left)</button>}
            </>
          )}
          {tab === 'games' && games?.length === 0 && !status?.chesscom.running && (
            <div className="coach-card">
              <p className="coach-copy">No games yet. Add your Chess.com name above, play a bot, or preview a sample 750-Elo scouting report.</p>
              <div className="button-row">
                <button type="button" className="btn-secondary" onClick={onPlay}><BotIcon size={16} />Play a bot</button>
                <button type="button" className="btn-ghost" onClick={() => { setShowSampleScout(true); setTab('openings'); }}>Preview sample scout</button>
              </div>
            </div>
          )}
          {tab === 'games' && games && <PasteGame owner={owner} playerName={playerName} onAdded={load} />}

          {tab === 'openings' &&
            (report ? (
              <ScoutView report={report} boardTheme={boardTheme} onJumpToFix={onPractice} onOpenGame={(url) => {
                const g = games?.find((x) => x.url === url);
                if (g) show(g.id);
              }} />
            ) : showSampleScout ? (
              <ScoutView report={sampleReport} boardTheme={boardTheme} onJumpToFix={onPractice} onOpenGame={() => {}} />
            ) : (
              <div className="coach-card">
                <p className="coach-copy">Add your Chess.com name to see how your real games compare with the openings you’re learning.</p>
                <div className="button-row">
                  <button type="button" className="btn-secondary" onClick={() => setShowSampleScout(true)}>Preview sample 750-Elo report</button>
                </div>
              </div>
            ))}
          {tab === 'standing' && <StandingPanel refresh={seen} />}
          {tab === 'coach' && <AgentPanel owner={owner} name={playerName ?? 'me'} gameCount={status?.count ?? 0} waiting={status?.waiting ?? 0} />}
          {!games && !error && <p className="page-sub">Loading your games…</p>}
        </>
      )}
    </div>
  );
}

function GameRow({ game, onOpen }: { game: ListedGame; onOpen: () => void }) {
  const bot = game.botId ? botById[game.botId] : null;
  const date = new Date(game.playedAt);
  return (
    <button type="button" className="game-row" onClick={onOpen}>
      <span className={`outcome-bar ${game.outcome}`} aria-hidden="true" />
      <span className="game-row-main">
        <span className="game-row-name">
          <span className={`side-swatch ${game.you === 'w' ? 'white' : 'black'}`} title={game.you === 'w' ? 'You had White' : 'You had Black'} />
          {bot && <BotFace bot={bot} size={20} />}
          {game.opponent}
          {game.opponentRating ? <span className="tabular dim">{game.opponentRating}</span> : null}
        </span>
        <span className="game-row-sub">{game.opening ?? (bot ? `Level ${bot.level} bot` : 'Unknown opening')}</span>
      </span>
      <Sparkline story={game.story} />
      <span className="game-row-end">
        <span className={`outcome-word ${game.outcome}`}>{endedText(game)}</span>
        <span className="dim">
          {date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}
          {game.timeClass ? ` · ${game.timeClass}` : ''}
          {game.helped ? ' · with help' : ''}
        </span>
      </span>
    </button>
  );
}

/** Your winning chance through the game, at a glance. The number is on the game's own page. */
function Sparkline({ story }: { story: ListedGame['story'] }) {
  if (!story || story.chances.length < 2) return <span className="sparkline" aria-hidden="true" />;
  const { chances } = story;
  const points = chances.map((c, i) => `${((i / (chances.length - 1)) * 96 + 2).toFixed(1)},${(26 - c * 0.24).toFixed(1)}`).join(' ');
  return (
    <svg className="sparkline" viewBox="0 0 100 28" role="img" aria-label={`Winning chance ended at ${story.final}%`}>
      <line x1="2" x2="98" y1="14" y2="14" className="chart-mid" />
      <polyline points={points} className="chart-line" />
    </svg>
  );
}

function ConnectForm({ current, onDone, onCancel }: { current: string; onDone: (username: string) => void; onCancel?: () => void }) {
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="coach-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await connectChesscom(name);
          onDone(name.trim());
        } catch (err) {
          setError(err instanceof Error ? err.message : 'That didn’t work. Try again.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="coach-slot-label" htmlFor="chesscom-name">What’s your Chess.com username?</label>
      <div className="button-row">
        <input id="chesscom-name" className="text-input" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Username" />
        <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>{busy ? 'Looking…' : 'Bring in my games'}</button>
        {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
      <p className="page-sub">{onCancel ? 'A different name replaces the Chess.com games here. Bot games stay.' : 'No password needed. Finished games on Chess.com are public.'}</p>
      {error && <div className="coach-watch" role="alert">{error}</div>}
    </form>
  );
}

/** For games from anywhere else. */
function PasteGame({ owner, playerName, onAdded }: { owner: string; playerName: string | null; onAdded: () => Promise<void> }) {
  const [pgn, setPgn] = useState('');
  const [you, setYou] = useState<'w' | 'b'>('w');
  const [message, setMessage] = useState<string | null>(null);
  const add = async () => {
    const { Chess } = await import('chess.js');
    const blocks = pgn.trim().split(/\n\s*\n(?=\s*\[Event)/).filter((b) => b.trim());
    let added = 0;
    for (const block of blocks) {
      const board = new Chess();
      try {
        board.loadPgn(block);
      } catch {
        continue;
      }
      const h = board.getHeaders();
      if (!board.history().length || h.SetUp === '1') continue;
      const won = h.Result === '1-0' ? 'w' : h.Result === '0-1' ? 'b' : board.isCheckmate() ? (board.turn() === 'w' ? 'b' : 'w') : null;
      const outcome: Outcome = won ? (won === you ? 'win' : 'loss') : 'draw';
      const played = Date.parse((h.UTCDate ?? h.Date ?? '').replaceAll('.', '-'));
      const san = board.history().join(' ');
      const game: FinishedGame = {
        // The same game pasted twice is one game.
        id: `${you}${[...san].reduce((hash, c) => (Math.imul(hash, 31) + c.charCodeAt(0)) | 0, 7).toString(36)}`,
        source: 'pasted', playedAt: Number.isFinite(played) ? played : Date.now(), you, me: playerName ?? undefined,
        opponent: (you === 'w' ? h.Black : h.White)?.replace(/^\?$/, '') || 'Opponent', outcome, ended: board.isCheckmate() ? 'checkmated' : 'unknown', san,
        opening: h.Opening || undefined, opponentRating: Number(you === 'w' ? h.BlackElo : h.WhiteElo) || undefined, myRating: Number(you === 'w' ? h.WhiteElo : h.BlackElo) || undefined,
      };
      queueGame(owner, game);
      added++;
    }
    if (!added) return setMessage('That doesn’t look like a chess game. Paste the moves or the whole PGN.');
    const sent = await sendGames(owner);
    setPgn('');
    setMessage(sent ? `Added ${added} ${added === 1 ? 'game' : 'games'}.` : 'Saved here. It will be added when Offbook is reachable.');
    await onAdded();
  };
  return (
    <details className="paste-game">
      <summary>Add a game from somewhere else</summary>
      <div className="practice-toggle side-picker">
        <button type="button" className={`practice-toggle-btn ${you === 'w' ? 'active' : ''}`} aria-pressed={you === 'w'} onClick={() => setYou('w')}>I had White</button>
        <button type="button" className={`practice-toggle-btn ${you === 'b' ? 'active' : ''}`} aria-pressed={you === 'b'} onClick={() => setYou('b')}>I had Black</button>
      </div>
      <textarea className="text-input" rows={5} value={pgn} onChange={(e) => setPgn(e.target.value)} placeholder="1. e4 e5 2. Nf3 Nc6…" aria-label="The game’s moves" />
      <div className="button-row">
        <button type="button" className="btn-primary" disabled={!pgn.trim()} onClick={() => void add()}>Add game</button>
        {message && <span className="page-sub" role="status">{message}</span>}
      </div>
    </details>
  );
}
