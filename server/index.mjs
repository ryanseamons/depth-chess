import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const DATA_DIR = process.env.OFFBOOK_DATA_DIR || path.join(ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'offbook.db');

// This file may be started through a symlink (a second family copy does that), so load the rest from its real folder.
const CODE_DIR = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));
const CODE_ROOT = path.resolve(CODE_DIR, '..');
const load = (file) => import(pathToFileURL(path.join(CODE_DIR, file)).href);
const { mergeStores } = await load('../shared/merge.mjs');
const { createTables, addGame, gameFromPage, Importer } = await load('./chess/store.mjs');
const { Analyzer, engineAvailable, movesOf } = await load('./chess/analyze.mjs');
const { statsOf } = await load('./chess/stats.mjs');
const { linkFor, answerAgent } = await load('./chess/agent.mjs');
const { TAGS } = await load('./chess/tagger.mjs');

// Load optional local .env file without external dependencies
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(path.join(ROOT, '.env'));

const PORT = parseInt(process.env.PORT || '5175', 10);
const HOST = process.env.HOST || '0.0.0.0';
const EXTRA_PORT = process.env.EXTRA_PORT ? parseInt(process.env.EXTRA_PORT, 10) : null;
const EXTRA_HOST = process.env.EXTRA_HOST || '0.0.0.0';
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const SESSION_COOKIE = 'offbook_sid';
const SESSION_TTL_MS = 400 * 24 * 60 * 60 * 1000; // the longest browsers allow, renewed on every visit

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    external_id TEXT UNIQUE,
    name TEXT NOT NULL,
    email TEXT,
    avatar_url TEXT,
    pin_hash TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS progress (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

createTables(db);
const analyzer = new Analyzer(db);
const importer = new Importer(db, () => void analyzer.run());
void analyzer.run();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPin(pin, stored) {
  if (!stored) return true;
  const [salt, hex] = stored.split(':');
  if (!salt || !hex) return false;
  const derived = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function isLoopback(req) {
  const addr = req.socket.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function isHttpsRequest(req) {
  return req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted);
}

function readTailscaleIdentity(req) {
  // Only trust Tailscale identity headers injected by local tailscale serve proxy
  if (!isLoopback(req)) return null;
  const login = String(req.headers['tailscale-user-login'] || '').trim();
  if (!login) return null;
  const name = String(req.headers['tailscale-user-name'] || '').trim() || login.split('@')[0];
  const avatar = String(req.headers['tailscale-user-profile-pic'] || '').trim() || null;
  return { login, name, avatar };
}

function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    provider: row.provider,
    name: row.name,
    email: row.email || null,
    avatarUrl: row.avatar_url || null,
    hasPin: Boolean(row.pin_hash),
  };
}

function getUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function ensureTailscaleUser(ts) {
  const externalId = `ts:${ts.login.toLowerCase()}`;
  const now = Date.now();
  const existing = db.prepare('SELECT * FROM users WHERE external_id = ?').get(externalId);
  if (existing) {
    db.prepare('UPDATE users SET name = ?, avatar_url = ?, updated_at = ? WHERE id = ?').run(
      ts.name,
      ts.avatar,
      now,
      existing.id
    );
    return getUserById(existing.id);
  }
  const id = `ts_${crypto.randomUUID()}`;
  db.prepare(
    'INSERT INTO users (id, provider, external_id, name, email, avatar_url, pin_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)'
  ).run(id, 'tailscale', externalId, ts.name, ts.login, ts.avatar, now, now);
  return getUserById(id);
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    sha256(token),
    userId,
    now,
    now + SESSION_TTL_MS
  );
  return token;
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE];
  if (!rawToken) return null;
  const row = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(sha256(rawToken));
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(rawToken));
    return null;
  }
  return getUserById(row.user_id) || null;
}

// Each visit pushes the sign-in forward, so a regular player is never signed out.
function renewSession(req, res) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return;
  db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(Date.now() + SESSION_TTL_MS, sha256(token));
  setSessionCookie(res, req, token);
}

function setSessionCookie(res, req, token) {
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttpsRequest(req)) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res, req) {
  const attrs = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttpsRequest(req)) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function resolveRequestUser(req) {
  const sessionUser = getSessionUser(req);
  if (sessionUser) return { user: sessionUser, via: 'session' };
  const ts = readTailscaleIdentity(req);
  if (ts) {
    const tsUser = ensureTailscaleUser(ts);
    return { user: tsUser, via: 'tailscale' };
  }
  return { user: null, via: 'none' };
}

function getUserProgress(userId) {
  const row = db.prepare('SELECT data_json, updated_at FROM progress WHERE user_id = ?').get(userId);
  if (!row) return null;
  try {
    return { store: JSON.parse(row.data_json), updatedAt: row.updated_at };
  } catch {
    return null;
  }
}

// Always merges. Saving never replaces what's already there.
function saveUserProgress(userId, incomingStore) {
  const now = Date.now();
  const cur = getUserProgress(userId)?.store || null;
  const finalStore = mergeStores(cur, incomingStore);
  db.prepare(
    `INSERT INTO progress (user_id, data_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
  ).run(userId, JSON.stringify(finalStore), now);
  return { store: finalStore, updatedAt: now };
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

// Tailscale and Google profiles belong to a signed-in person. Anyone else on the network
// neither sees them nor gets to open them; name-only family profiles stay visible to all.
function canSeeProfile(req, row) {
  if (row.provider === 'profile' || row.pin_hash) return true;
  if (getSessionUser(req)?.id === row.id) return true;
  const ts = readTailscaleIdentity(req);
  if (ts) return row.external_id === `ts:${ts.login.toLowerCase()}`;
  return isLoopback(req) && !req.headers['x-forwarded-for'];
}

const pinFailures = new Map(); // profile id -> { n, until }
function pinBlocked(id) {
  const f = pinFailures.get(id);
  return Boolean(f && f.n >= 5 && f.until > Date.now());
}
function notePin(id, ok) {
  if (ok) return pinFailures.delete(id);
  const f = pinFailures.get(id);
  pinFailures.set(id, { n: f && f.until > Date.now() ? f.n + 1 : 1, until: Date.now() + 60_000 });
}

function listProfiles(req) {
  const rows = db
    .prepare(
      `SELECT u.id, u.provider, u.external_id, u.name, u.avatar_url, u.pin_hash, p.updated_at AS last_sync, p.data_json
       FROM users u
       LEFT JOIN progress p ON p.user_id = u.id
       ORDER BY COALESCE(p.updated_at, u.updated_at) DESC`
    )
    .all()
    .filter((r) => canSeeProfile(req, r));

  return rows.map((r) => {
    let learnedCards = 0;
    if (r.data_json) {
      try {
        const parsed = JSON.parse(r.data_json);
        learnedCards = Object.values(parsed.reviews || {}).filter((x) => x.attempts > 0).length;
      } catch {}
    }
    return {
      id: r.id,
      provider: r.provider,
      name: r.name,
      avatarUrl: r.avatar_url || null,
      hasPin: Boolean(r.pin_hash),
      learnedCards,
      lastSync: r.last_sync || null,
    };
  });
}

async function handleApi(req, res, urlObj) {
  const { pathname } = urlObj;

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, db: 'sqlite', googleEnabled: Boolean(GOOGLE_CLIENT_ID) });
  }

  // Current auth state + config + available profiles
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const { user, via } = resolveRequestUser(req);
    const ts = readTailscaleIdentity(req);
    // Ensure Tailscale user is visible in profiles list if accessing via tailscale serve
    if (ts) ensureTailscaleUser(ts);
    if (via === 'session') renewSession(req, res);
    const prog = user ? getUserProgress(user.id) : null;
    return sendJson(res, 200, {
      user: serializeUser(user),
      via,
      tailscaleIdentity: ts ? { login: ts.login, name: ts.name, avatarUrl: ts.avatar } : null,
      googleClientId: GOOGLE_CLIENT_ID || null,
      profiles: listProfiles(req),
      progress: prog?.store || null,
      updatedAt: prog?.updatedAt || null,
    });
  }

  // Create a new family/player profile (name + optional 4-digit PIN)
  if (req.method === 'POST' && pathname === '/api/auth/profile/create') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim().slice(0, 40);
    const pin = String(body.pin || '').trim();
    if (!name) return sendJson(res, 400, { error: 'Enter a player name.' });
    if (pin && !/^\d{4,8}$/.test(pin)) {
      return sendJson(res, 400, { error: 'PIN must be 4–8 digits (or leave blank).' });
    }
    const now = Date.now();
    const id = `profile_${crypto.randomUUID()}`;
    db.prepare(
      'INSERT INTO users (id, provider, external_id, name, email, avatar_url, pin_hash, created_at, updated_at) VALUES (?, ?, NULL, ?, NULL, NULL, ?, ?, ?)'
    ).run(id, 'profile', name, pin ? hashPin(pin) : null, now, now);

    if (body.initialProgress && typeof body.initialProgress === 'object') {
      saveUserProgress(id, body.initialProgress);
    }

    const token = createSession(id);
    setSessionCookie(res, req, token);
    const user = getUserById(id);
    const prog = getUserProgress(id);
    return sendJson(res, 200, {
      user: serializeUser(user),
      profiles: listProfiles(req),
      progress: prog?.store || null,
      updatedAt: prog?.updatedAt || null,
    });
  }

  // Switch to an existing profile (verifies optional PIN)
  if (req.method === 'POST' && pathname === '/api/auth/profile/select') {
    const body = await readJsonBody(req);
    const profileId = String(body.profileId || '').trim();
    const pin = String(body.pin || '').trim();
    const user = getUserById(profileId);
    if (!user || !canSeeProfile(req, user)) return sendJson(res, 404, { error: 'Profile not found.' });
    if (user.pin_hash) {
      if (pinBlocked(user.id)) return sendJson(res, 429, { error: 'Too many tries. Wait a minute.' });
      const ok = verifyPin(pin, user.pin_hash);
      notePin(user.id, ok);
      if (!ok) return sendJson(res, 401, { error: 'Incorrect PIN.' });
    }
    if (body.claimProgress && typeof body.claimProgress === 'object') saveUserProgress(user.id, body.claimProgress);
    const token = createSession(user.id);
    setSessionCookie(res, req, token);
    const prog = getUserProgress(user.id);
    return sendJson(res, 200, {
      user: serializeUser(user),
      profiles: listProfiles(req),
      progress: prog?.store || null,
      updatedAt: prog?.updatedAt || null,
    });
  }

  // Sign in with real Google ID Token (Google Identity Services)
  if (req.method === 'POST' && pathname === '/api/auth/google') {
    if (!GOOGLE_CLIENT_ID) {
      return sendJson(res, 400, { error: 'Google Sign-In is not configured (set GOOGLE_CLIENT_ID in .env).' });
    }
    const body = await readJsonBody(req);
    const credential = String(body.credential || '').trim();
    if (!credential) return sendJson(res, 400, { error: 'Missing Google credential.' });

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyRes.ok) return sendJson(res, 401, { error: 'Invalid Google token.' });
    const payload = await verifyRes.json();
    if (payload.aud !== GOOGLE_CLIENT_ID || payload.email_verified !== 'true') {
      return sendJson(res, 401, { error: 'Google token audience or email verification failed.' });
    }
    if (Number(payload.exp || 0) * 1000 <= Date.now()) {
      return sendJson(res, 401, { error: 'Google token expired.' });
    }

    const externalId = `google:${payload.sub}`;
    const now = Date.now();
    const name = String(payload.name || payload.email || 'Player').slice(0, 60);
    const email = String(payload.email || '');
    const avatar = payload.picture ? String(payload.picture) : null;

    let user = db.prepare('SELECT * FROM users WHERE external_id = ?').get(externalId);
    if (user) {
      db.prepare('UPDATE users SET name = ?, email = ?, avatar_url = ?, updated_at = ? WHERE id = ?').run(
        name,
        email,
        avatar,
        now,
        user.id
      );
      user = getUserById(user.id);
    } else {
      const id = `google_${crypto.randomUUID()}`;
      db.prepare(
        'INSERT INTO users (id, provider, external_id, name, email, avatar_url, pin_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)'
      ).run(id, 'google', externalId, name, email, avatar, now, now);
      user = getUserById(id);
    }

    if (body.mergeProgress && typeof body.mergeProgress === 'object') {
      saveUserProgress(user.id, body.mergeProgress);
    }

    const token = createSession(user.id);
    setSessionCookie(res, req, token);
    const prog = getUserProgress(user.id);
    return sendJson(res, 200, {
      user: serializeUser(user),
      profiles: listProfiles(req),
      progress: prog?.store || null,
      updatedAt: prog?.updatedAt || null,
    });
  }

  // Sign out (clears session cookie; if on Tailscale Serve, stays signed out only if explicit guest — or switches via profile picker)
  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const cookies = parseCookies(req);
    if (cookies[SESSION_COOKIE]) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(cookies[SESSION_COOKIE]));
    }
    clearSessionCookie(res, req);
    return sendJson(res, 200, { ok: true });
  }

  // Load synced progress for active user
  if (req.method === 'GET' && pathname === '/api/progress') {
    const { user } = resolveRequestUser(req);
    if (!user) return sendJson(res, 401, { error: 'Not signed in.' });
    const prog = getUserProgress(user.id);
    return sendJson(res, 200, {
      progress: prog?.store || null,
      updatedAt: prog?.updatedAt || null,
    });
  }

  // Save/merge progress for active user
  if (req.method === 'PUT' && pathname === '/api/progress') {
    const { user } = resolveRequestUser(req);
    if (!user) return sendJson(res, 401, { error: 'Not signed in.' });
    const body = await readJsonBody(req);
    if (!body.progress || body.progress.version !== 1 || typeof body.progress.reviews !== 'object') {
      return sendJson(res, 400, { error: 'Invalid progress payload.' });
    }
    // The page may still hold the last player's work after someone switched players in another tab.
    if (body.userId && body.userId !== user.id) return sendJson(res, 409, { error: 'Player changed.' });
    const saved = saveUserProgress(user.id, body.progress);
    return sendJson(res, 200, { ok: true, progress: saved.store, updatedAt: saved.updatedAt });
  }

  if (pathname === '/api/games' || pathname.startsWith('/api/games/') || pathname.startsWith('/api/agent')) {
    const { user } = resolveRequestUser(req);
    if (!user) return sendJson(res, 401, { error: 'Pick your name first.' });
    return handleGames(req, res, urlObj, user);
  }

  return sendJson(res, 404, { error: 'Unknown API route.' });
}

const GAME_LIST = `SELECT id, source, played_at AS playedAt, you, me, opponent, my_rating AS myRating, opponent_rating AS opponentRating,
  time_class AS timeClass, outcome, ended, opening, url, bot_id AS botId, helped, analyzed, story, start_fen AS startFen, san
  FROM games WHERE user_id = ? ORDER BY played_at DESC`;

const gamesStatus = (userId) => ({
  chesscom: importer.status(userId), waiting: analyzer.waiting(userId), engine: engineAvailable,
  count: db.prepare('SELECT COUNT(*) n FROM games WHERE user_id = ?').get(userId).n,
});

function originOf(req) {
  return `${isHttpsRequest(req) ? 'https' : 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

async function handleGames(req, res, { pathname }, user) {
  const route = `${req.method} ${pathname}`;

  if (route === 'GET /api/games') {
    importer.refresh(user.id);
    const games = db.prepare(GAME_LIST).all(user.id).map((g) => ({ ...g, story: g.story ? JSON.parse(g.story) : null, analyzed: g.analyzed > 0 }));
    return sendJson(res, 200, { games, ...gamesStatus(user.id) });
  }

  // Small enough to ask for every few seconds while games are coming in.
  if (route === 'GET /api/games/status') return sendJson(res, 200, gamesStatus(user.id));

  // Finished bot games and pasted games. Sending the same game twice is harmless.
  if (route === 'POST /api/games') {
    const body = await readJsonBody(req);
    if (body.userId && body.userId !== user.id) return sendJson(res, 409, { error: 'Player changed.' });
    const saved = [];
    for (const raw of (Array.isArray(body.games) ? body.games : []).slice(0, 100)) {
      try {
        const game = gameFromPage(user.id, raw);
        addGame(db, game);
        saved.push(game.id);
      } catch (error) {
        if (body.games.length === 1) return sendJson(res, 400, { error: error.message });
      }
    }
    void analyzer.run();
    return sendJson(res, 200, { saved });
  }

  if (route === 'POST /api/games/chesscom') {
    const body = await readJsonBody(req);
    try {
      await importer.connect(user.id, body.username);
    } catch (error) {
      return sendJson(res, 400, { error: error instanceof TypeError ? 'Chess.com didn’t answer. Check your connection.' : error.message });
    }
    return sendJson(res, 200, importer.status(user.id));
  }

  if (route === 'GET /api/games/stats') return sendJson(res, 200, statsOf(db, user.id));

  if (route === 'GET /api/agent' || route === 'POST /api/agent/renew') {
    const link = linkFor(db, user.id, req.method === 'POST');
    return sendJson(res, 200, { url: `${originOf(req)}/agent/${link.token}`, lastRead: link.last_read });
  }

  const id = req.method === 'GET' && pathname.match(/^\/api\/games\/view\/(.+)$/)?.[1];
  if (id) {
    const g = db.prepare('SELECT * FROM games WHERE user_id = ? AND id = ?').get(user.id, decodeURIComponent(id));
    if (!g) return sendJson(res, 404, { error: 'That game isn’t here.' });
    if (g.analyzed <= 0) analyzer.open(user.id, g.id);
    const analysis = g.analysis ? JSON.parse(g.analysis) : null;
    const clocks = g.clocks ? JSON.parse(g.clocks) : null;
    return sendJson(res, 200, {
      id: g.id, analyzed: g.analyzed > 0, failed: g.analyzed < 0 || !engineAvailable,
      moves: movesOf(g).map((m, i) => ({
        san: m.san, uci: m.uci, mine: m.by_you, before: m.fen_before, after: m.fen_after, clock: clocks?.left[i] ?? null,
        ...(analysis?.[i] ? { ...analysis[i], tag: NO_LABEL.has(analysis[i].tag) ? null : TAGS[analysis[i].tag] ?? null, tags: undefined } : {}),
      })),
    });
  }

  return sendJson(res, 404, { error: 'Unknown API route.' });
}
const NO_LABEL = new Set(['unclear', null]);

// Public LAN onboarding guide for a player's own AI agent (code download + coaching instructions).
function serveForAgent(req, res) {
  const base = originOf(req);
  const body = `# Offbook — Guide for Your AI Chess Coach

You are helping a player (using Offbook on the local network at ${base}) inspect the Offbook codebase and coach them at chess.

## 1. Download the Offbook codebase (clean source only, no private DB or secrets)

Fastest on the local network (works on Windows/PowerShell, macOS, or Linux with zero GitHub auth needed):

\`\`\`bash
# ZIP (PowerShell or macOS/Linux)
curl -fsSL ${base}/offbook-source.zip -o offbook.zip
# Windows PowerShell: Expand-Archive offbook.zip -DestinationPath offbook
# macOS / Linux:      unzip -q offbook.zip -d offbook

# Or tar.gz
curl -fsSL ${base}/offbook-source.tar.gz -o offbook.tar.gz && mkdir -p offbook && tar -xzf offbook.tar.gz -C offbook
\`\`\`

Or clone from the private GitHub repo (if invited as a collaborator):

\`\`\`bash
git clone https://github.com/ryanseamons/offbook.git
\`\`\`

Key files once downloaded:
- \`src/data/repertoire.ts\` — 8 openings, 30 variations, 135 student decision cards, traps, and middlegame plans
- \`src/data/guides.ts\` — opening guides, benefits, gambit counters, and curated YouTube lessons
- \`src/engine/srs.ts\` — FSRS spaced repetition and thermal mastery heat
- \`server/chess/\` — Stockfish game analysis, mistake tagger, bots, and read-only agent data API
- Run checks locally: \`npm install && npm run verify:repertoire && npm run build\`

## 2. Get the player's actual games, Stockfish analysis, and practice progress

To coach them on their real games (read-only — you cannot modify their data):
1. Ask them to open ${base} in their browser, pick their name (e.g. Alex), and open **Your games**.
2. Have them enter their **Chess.com username** (pulls finished games and runs Stockfish automatically) or play a few games under **Play** (8 bots from Pip to Stockfish).
3. Have them open **Your games → AI coach**, click **Copy for my agent**, and paste that private \`${base}/agent/<token>\` link here (or upload the downloaded \`*-chess.json\` file if you cannot fetch LAN URLs).

Once they give you their private \`/agent/<token>\` link, read it first with \`curl\`, then pull:
- \`/moments.json\` — their 40 costliest moves with Stockfish's better move and punishment
- \`/games.json\` and at least 5 full games via \`/games/<GAME_ID>.json\` (especially recent losses)
- \`/progress.json\` — their opening practice heat and slips in Offbook

## 3. How to coach them well

1. **Order your coaching clearly:** where they are right now → what they already do well → the 1 or 2 habits costing them the most games (citing exact game and move numbers from the data) → a simple 1-week plan.
2. **Keep it plain, concrete, and encouraging** (built for developing players around 600–800 Elo). Explain chess terms the first time you use them. Avoid dumping 15-move engine lines.
3. **Never invent moves or evaluations** — verify every line you mention against the Stockfish data from their games or \`src/data/repertoire.ts\`.
4. **Point them to exact Offbook drills:** Practice (Walk through with me / By myself), Drill, Spar, the 8 bots in Play, or replaying turning points in Your games.
5. **Fair play:** never give move help on an active game against a human.
`;
  res.writeHead(200, {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

// Streams a clean git archive of HEAD (guaranteed to exclude data/, .env, node_modules/).
function serveSourceArchive(req, res, format) {
  const isZip = format === 'zip';
  const args = isZip ? ['archive', '--format=zip', 'HEAD'] : ['archive', '--format=tar.gz', 'HEAD'];
  const filename = isZip ? 'offbook-source.zip' : 'offbook-source.tar.gz';
  const contentType = isZip ? 'application/zip' : 'application/gzip';

  if (req.method === 'HEAD') {
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
    res.end();
    return;
  }

  const child = spawn('git', args, { cwd: CODE_ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let headersSent = false;
  let errOut = '';

  child.stderr.on('data', (d) => { errOut += d.toString(); });
  child.stdout.once('data', (firstChunk) => {
    headersSent = true;
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
    res.write(firstChunk);
    child.stdout.pipe(res);
  });
  child.on('error', (err) => {
    if (!headersSent) sendJson(res, 500, { error: `Archive failed: ${err.message}` });
  });
  child.on('close', (code) => {
    if (code !== 0 && !headersSent) {
      sendJson(res, 500, { error: errOut.trim() || 'Could not build source archive.' });
    }
  });
}

// The private page someone hands to their own AI agent. The long random token is the key.
function serveAgent(req, res, urlObj) {
  const [, , token = '', ...rest] = urlObj.pathname.replace(/\/$/, '').split('/');
  const answer = answerAgent({
    db, token, rest: rest.join('/'), query: urlObj.searchParams, origin: originOf(req),
    getProgress: (id) => getUserProgress(id)?.store, waitingFor: (id) => analyzer.waiting(id),
  }) ?? { status: 404, type: 'text/plain; charset=utf-8', body: 'This link doesn’t work any more. Ask for a new one in Offbook.\n' };
  res.writeHead(answer.status ?? 200, { 'Content-Type': answer.type, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' });
  res.end(req.method === 'HEAD' ? undefined : answer.body);
}

function serveStatic(req, res, urlObj) {
  let reqPath = decodeURIComponent(urlObj.pathname);
  if (reqPath === '/') reqPath = '/index.html';
  const safePath = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(DIST_DIR, safePath);

  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const isImmutable = safePath.startsWith('/assets/') || safePath.startsWith('/pieces/') || safePath.startsWith('/sounds/') || safePath.startsWith('/engine/');
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isImmutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
}

async function handleRequest(req, res) {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method Not Allowed');
      return;
    }
    if (urlObj.pathname === '/for-agent' || urlObj.pathname === '/for-agent/') return serveForAgent(req, res);
    if (urlObj.pathname === '/offbook-source.zip') return serveSourceArchive(req, res, 'zip');
    if (urlObj.pathname === '/offbook-source.tar.gz') return serveSourceArchive(req, res, 'tar.gz');
    if (urlObj.pathname.startsWith('/agent/')) return serveAgent(req, res, urlObj);
    serveStatic(req, res, urlObj);
  } catch (err) {
    console.error('[offbook-server]', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
}

const server = http.createServer(handleRequest);

server.listen(PORT, HOST, () => {
  console.log(`[offbook] serving ${DIST_DIR} + SQLite (${DB_PATH}) on http://${HOST}:${PORT}`);
  if (GOOGLE_CLIENT_ID) {
    console.log('[offbook] Google Sign-In enabled');
  }
});

if (EXTRA_PORT && EXTRA_PORT !== PORT) {
  const extraServer = http.createServer(handleRequest);
  extraServer.listen(EXTRA_PORT, EXTRA_HOST, () => {
    console.log(`[offbook] direct fallback listener on http://${EXTRA_HOST}:${EXTRA_PORT}`);
  });
}
