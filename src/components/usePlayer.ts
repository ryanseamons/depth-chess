import { useCallback, useEffect, useRef, useState } from 'react';
import type { CompiledRepertoire, ProgressStore } from '../types';
import { mergeStores } from '../../shared/merge.mjs';
import { IS_STATIC_DEMO, seedDemoStore } from '../engine/demo';
import {
  clearGuestProgress, createEmptyStore, hasProgress, lastPlayer, loadProgress, rememberPlayer, saveProgress,
} from '../engine/srs';
import { claimGuestGames, sendGames } from '../engine/games';
import {
  type AuthActionResponse, type AuthUser, type ProfileSummary, fetchAuthMe, pushProgressToServer,
} from '../engine/sync';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline';

/**
 * Who is playing, and their progress. The browser always saves; the server merges.
 * Owner and store live in one state value so one player's work can't land in another's slot.
 */
export function usePlayer(repertoire: CompiledRepertoire) {
  const [session, setSession] = useState<{ owner: string | null; store: ProgressStore }>(() => {
    const owner = IS_STATIC_DEMO ? null : lastPlayer();
    const loaded = loadProgress(owner);
    if (IS_STATIC_DEMO && !hasProgress(loaded)) {
      const seeded = seedDemoStore(repertoire);
      saveProgress(null, seeded);
      return { owner: null, store: seeded };
    }
    return { owner, store: loaded };
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [tailscaleLogin, setTailscaleLogin] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [ready, setReady] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const syncedJson = useRef(''); // what the server is known to hold
  const timer = useRef<number | null>(null);

  // Become `next`, keeping everything: their server copy, their copy in this browser, and anything
  // played here before a name was given.
  const adopt = useCallback((next: AuthUser, server: ProgressStore | null) => {
    const here = loadProgress(next.id);
    const guest = sessionRef.current.owner === null ? sessionRef.current.store : loadProgress(null);
    let store = mergeStores(server, here);
    if (hasProgress(guest)) store = mergeStores(guest, store);
    saveProgress(next.id, store);
    clearGuestProgress();
    claimGuestGames(next.id);
    void sendGames(next.id);
    rememberPlayer(next.id);
    syncedJson.current = JSON.stringify(server);
    setUser(next);
    setSession({ owner: next.id, store });
  }, []);

  const refresh = useCallback(async () => {
    const me = await fetchAuthMe();
    if (!me) {
      setSyncStatus('offline');
      setReady(true);
      return;
    }
    setProfiles(me.profiles);
    setGoogleClientId(me.googleClientId);
    setTailscaleLogin(me.tailscaleIdentity?.login ?? null);
    if (me.user) {
      adopt(me.user, me.progress);
      setSyncStatus('synced');
    } else {
      setUser(null);
      rememberPlayer(null);
      if (sessionRef.current.owner !== null) setSession({ owner: null, store: loadProgress(null) });
      setSyncStatus('idle');
    }
    setReady(true);
  }, [adopt]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const push = useCallback(async () => {
    const { owner, store } = sessionRef.current;
    if (!owner) return;
    setSyncStatus('syncing');
    const res = await pushProgressToServer(store, owner);
    if (!res) {
      setSyncStatus('offline');
      return;
    }
    // Pick up what other devices saved, on top of anything played while this was in flight.
    setSession((cur) => {
      if (cur.owner !== owner) return cur;
      const merged = mergeStores(res.progress, cur.store);
      const json = JSON.stringify(merged);
      if (cur.store === store) syncedJson.current = json;
      return json === JSON.stringify(cur.store) ? cur : { owner, store: merged };
    });
    setSyncStatus('synced');
  }, []);

  useEffect(() => {
    saveProgress(session.owner, session.store);
    if (!user || user.id !== session.owner) return;
    if (JSON.stringify(session.store) === syncedJson.current) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void push(), 350);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [session, user, push]);

  // Coming back to the tab, or back online: swap news with the server.
  useEffect(() => {
    if (IS_STATIC_DEMO) return;
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      if (user) {
        void push();
        void sendGames(user.id);
      } else void refresh();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    const retry = syncStatus === 'offline' ? window.setInterval(wake, 20_000) : 0;
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      if (retry) window.clearInterval(retry);
    };
  }, [user, syncStatus, push, refresh]);

  const updateStore = useCallback((updater: (prev: ProgressStore) => ProgressStore) => {
    setSession((cur) => ({ owner: cur.owner, store: updater(cur.store) }));
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<Pick<ProgressStore, 'soundEnabled' | 'boardTheme' | 'studioEdition' | 'chesscomUsername'>>) => {
      updateStore((prev) => ({ ...prev, ...patch, settingsAt: Date.now() }));
    },
    [updateStore]
  );

  /** Progress made before a name was given; it goes with whoever signs in next. */
  const guestProgress = session.owner === null && hasProgress(session.store) ? session.store : undefined;

  const handleAuthChange = useCallback(
    (res: AuthActionResponse) => {
      setProfiles(res.profiles);
      adopt(res.user, res.progress);
      setSyncStatus('synced');
    },
    [adopt]
  );

  const handleLoggedOut = useCallback(() => {
    // The player's own slot stays in this browser; the next person starts clean.
    rememberPlayer(null);
    setUser(null);
    setSession({ owner: null, store: createEmptyStore() });
    void refresh();
  }, [refresh]);

  return {
    store: session.store, user, profiles, googleClientId, tailscaleLogin, syncStatus, ready, guestProgress,
    updateStore, updateSettings, handleAuthChange, handleLoggedOut,
  };
}
