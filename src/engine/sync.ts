import type { ProgressStore } from '../types';
import { IS_STATIC_DEMO } from './demo';

export interface AuthUser {
  id: string;
  provider: 'tailscale' | 'google' | 'profile';
  name: string;
  email: string | null;
  avatarUrl: string | null;
  hasPin: boolean;
}

export interface ProfileSummary {
  id: string;
  provider: 'tailscale' | 'google' | 'profile';
  name: string;
  avatarUrl: string | null;
  hasPin: boolean;
  learnedCards: number;
  lastSync: number | null;
}

export interface AuthMeResponse {
  user: AuthUser | null;
  via: 'session' | 'tailscale' | 'none';
  tailscaleIdentity: { login: string; name: string; avatarUrl: string | null } | null;
  googleClientId: string | null;
  profiles: ProfileSummary[];
  progress: ProgressStore | null;
  updatedAt: number | null;
}

export interface AuthActionResponse {
  user: AuthUser;
  profiles: ProfileSummary[];
  progress: ProgressStore | null;
  updatedAt: number | null;
}

export async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  if (IS_STATIC_DEMO) {
    throw new Error('Static demo mode');
  }
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Server unavailable');
  }
  const data = await res.json().catch(() => null);
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid JSON response');
  }
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchAuthMe(): Promise<AuthMeResponse | null> {
  if (IS_STATIC_DEMO) return null;
  try {
    return await jsonFetch<AuthMeResponse>('/api/auth/me');
  } catch {
    return null;
  }
}

export async function createProfile(
  name: string,
  pin: string,
  initialProgress?: ProgressStore
): Promise<AuthActionResponse> {
  return jsonFetch<AuthActionResponse>('/api/auth/profile/create', {
    method: 'POST',
    body: JSON.stringify({ name, pin: pin || undefined, initialProgress }),
  });
}

export async function selectProfile(profileId: string, pin?: string, claimProgress?: ProgressStore): Promise<AuthActionResponse> {
  return jsonFetch<AuthActionResponse>('/api/auth/profile/select', {
    method: 'POST',
    body: JSON.stringify({ profileId, pin: pin || undefined, claimProgress }),
  });
}

export async function signInWithGoogleCredential(
  credential: string,
  mergeProgress?: ProgressStore
): Promise<AuthActionResponse> {
  return jsonFetch<AuthActionResponse>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential, mergeProgress }),
  });
}

export async function logoutSession(): Promise<void> {
  await jsonFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST', body: '{}' });
}

export async function pushProgressToServer(
  progress: ProgressStore,
  userId: string
): Promise<{ progress: ProgressStore; updatedAt: number } | null> {
  if (IS_STATIC_DEMO) return null;
  try {
    return await jsonFetch<{ ok: boolean; progress: ProgressStore; updatedAt: number }>(
      '/api/progress',
      {
        method: 'PUT',
        body: JSON.stringify({ progress, userId, merge: true }),
      }
    );
  } catch {
    return null;
  }
}

// Dynamically load Google Identity Services script only when GOOGLE_CLIENT_ID is configured
let gisPromise: Promise<void> | null = null;
export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if ((window as unknown as { google?: { accounts?: unknown } }).google?.accounts) {
    return Promise.resolve();
  }
  if (!gisPromise) {
    gisPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Could not load Google Sign-In script'));
      document.head.appendChild(script);
    });
  }
  return gisPromise;
}
