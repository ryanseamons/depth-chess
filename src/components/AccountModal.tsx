import { useEffect, useRef, useState } from 'react';
import { Check, Cloud, Lock, LogOut, Plus, ShieldCheck, User } from 'lucide-react';
import type { ProgressStore } from '../types';
import {
  type AuthActionResponse,
  type AuthUser,
  type ProfileSummary,
  createProfile,
  loadGoogleIdentityScript,
  logoutSession,
  selectProfile,
  signInWithGoogleCredential,
} from '../engine/sync';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser | null;
  profiles: ProfileSummary[];
  googleClientId: string | null;
  tailscaleLogin: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline';
  currentStore: ProgressStore;
  onAuthChange: (res: AuthActionResponse) => void;
  onLoggedOut: () => void;
}

export function AccountModal({
  open,
  onClose,
  user,
  profiles,
  googleClientId,
  tailscaleLogin,
  syncStatus,
  currentStore,
  onAuthChange,
  onLoggedOut,
}: AccountModalProps) {
  const [newName, setNewName] = useState('');
  const [newPin, setNewPin] = useState('');
  const [mergeCurrent, setMergeCurrent] = useState(false);
  const [pinPromptId, setPinPromptId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !googleClientId || !googleBtnRef.current) return;
    let cancelled = false;
    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !googleBtnRef.current) return;
        const g = (window as unknown as {
          google?: {
            accounts?: {
              id?: {
                initialize: (cfg: {
                  client_id: string;
                  callback: (resp: { credential?: string }) => void;
                }) => void;
                renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
              };
            };
          };
        }).google;
        if (!g?.accounts?.id) return;
        googleBtnRef.current.innerHTML = '';
        g.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (resp) => {
            if (!resp.credential) return;
            setBusy(true);
            setError(null);
            try {
              const res = await signInWithGoogleCredential(resp.credential, currentStore);
              onAuthChange(res);
              onClose();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
            } finally {
              setBusy(false);
            }
          },
        });
        g.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'rectangular',
          width: 320,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, googleClientId, currentStore, onAuthChange, onClose]);

  if (!open) return null;

  const handleSelect = async (profile: ProfileSummary) => {
    if (profile.id === user?.id) {
      onClose();
      return;
    }
    if (profile.hasPin && pinPromptId !== profile.id) {
      setPinPromptId(profile.id);
      setPinInput('');
      setError(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await selectProfile(profile.id, profile.hasPin ? pinInput : undefined);
      setPinPromptId(null);
      setPinInput('');
      onAuthChange(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not switch profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createProfile(
        newName.trim(),
        newPin.trim(),
        mergeCurrent ? currentStore : undefined
      );
      setNewName('');
      setNewPin('');
      onAuthChange(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    setError(null);
    try {
      await logoutSession();
      onLoggedOut();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <h3 className="display" style={{ margin: 0, fontSize: 20 }}>
              Player Profiles &amp; Sync
            </h3>
            <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Cloud size={13} color={syncStatus === 'synced' ? 'var(--good)' : 'var(--ink-3)'} />
              {syncStatus === 'offline'
                ? 'Local browser only (server offline)'
                : user
                  ? `Signed in as ${user.name} · synced to SQLite across devices`
                  : 'Pick or create a profile to sync progress across Tailscale devices'}
            </div>
          </div>
          {user && (
            <button type="button" className="btn-ghost" onClick={handleLogout} disabled={busy} title="Sign out">
              <LogOut size={15} />
            </button>
          )}
        </div>

        {tailscaleLogin && (
          <div
            style={{
              fontSize: 13,
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-soft)',
              color: 'var(--ink)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <ShieldCheck size={15} color="var(--accent)" />
            <span>Tailscale verified: <strong>{tailscaleLogin}</strong></span>
          </div>
        )}

        {error && <div className="coach-watch">{error}</div>}

        {/* Existing Profiles */}
        {profiles.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="coach-slot-label">Switch player</span>
            {profiles.map((p) => {
              const active = p.id === user?.id;
              const promptingPin = pinPromptId === p.id;
              return (
                <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <button
                    type="button"
                    className={`branch-banner ${active ? 'selected' : ''}`}
                    disabled={busy}
                    onClick={() => handleSelect(p)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      {p.avatarUrl ? (
                        <img
                          src={p.avatarUrl}
                          alt=""
                          style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span className="profile-avatar-fallback">
                          {p.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div style={{ textAlign: 'left', minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>{p.name}</span>
                          {p.hasPin && <Lock size={12} color="var(--ink-3)" />}
                          {p.provider === 'google' && <span className="freq-chip">Google</span>}
                          {p.provider === 'tailscale' && <span className="freq-chip">Tailscale</span>}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                          {p.learnedCards} learned move{p.learnedCards === 1 ? '' : 's'}
                          {p.email ? ` · ${p.email}` : ''}
                        </div>
                      </div>
                    </div>
                    {active && <Check size={16} color="var(--accent)" />}
                  </button>

                  {promptingPin && (
                    <div style={{ display: 'flex', gap: 8, paddingLeft: 10 }}>
                      <input
                        type="password"
                        inputMode="numeric"
                        className="text-input"
                        style={{ minWidth: 0, flex: 1, height: 36 }}
                        placeholder="Enter PIN"
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSelect(p);
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ height: 36 }}
                        disabled={busy || !pinInput.trim()}
                        onClick={() => void handleSelect(p)}
                      >
                        Unlock
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Optional Google Sign-In (lights up automatically when GOOGLE_CLIENT_ID is set) */}
        {googleClientId && (
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="coach-slot-label">Or sign in with Google</span>
            <div ref={googleBtnRef} />
          </div>
        )}

        {/* Create New Player Profile */}
        <form
          onSubmit={handleCreate}
          style={{
            borderTop: '1px solid var(--line)',
            paddingTop: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <span className="coach-slot-label">
            <User size={13} />
            Create a player profile
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              className="text-input"
              style={{ minWidth: 0, flex: 1.5, height: 38 }}
              placeholder="Player name (e.g. Alex, Sam)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={40}
            />
            <input
              type="password"
              inputMode="numeric"
              className="text-input"
              style={{ minWidth: 0, flex: 0.9, height: 38 }}
              placeholder="PIN (optional)"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              maxLength={8}
            />
          </div>
          {!user && Object.keys(currentStore.reviews).length > 0 && (
            <label style={{ fontSize: 13, color: 'var(--ink-2)', display: 'flex', alignItems: 'center', gap: 7 }}>
              <input
                type="checkbox"
                checked={mergeCurrent}
                onChange={(e) => setMergeCurrent(e.target.checked)}
              />
              Keep my existing browser progress in this profile
            </label>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
            <button type="button" className="btn-ghost" onClick={onClose}>
              Close
            </button>
            <button type="submit" className="btn-primary" style={{ height: 38 }} disabled={busy || !newName.trim()}>
              <Plus size={15} />
              Create profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
