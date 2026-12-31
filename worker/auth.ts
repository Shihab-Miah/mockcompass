/**
 * Zero-dependency Web Crypto Google OAuth 2.0 + PKCE + opaque SHA-256-hashed session cookies.
 *
 * Security invariants:
 *  - Basic identity scopes ONLY: openid email profile (zero sensitive/restricted scopes).
 *  - OAuth CSRF protected by random state + PKCE S256 in a short-lived HttpOnly cookie.
 *  - Raw session tokens live ONLY in HttpOnly; Secure; SameSite=Lax cookies; D1 stores SHA-256 hashes only.
 *  - Email verification enforced server-side from Google's token/userinfo response.
 *  - Strict origin verification on state-changing routes (POST /api/auth/logout).
 */
import { ensureSchema } from './db.ts';
import { trySendWelcomeEmailResend } from './email.ts';
import type { AuthUser, D1Database, WorkerEnv } from './types.ts';

export const SESSION_COOKIE_NAME = 'mc_session';
export const OAUTH_STATE_COOKIE_NAME = 'mc_oauth_state';
const SESSION_TTL_SEC = 60 * 60 * 24 * 90; // 90 days (sliding refresh keeps active learners signed in!)
const SESSION_REFRESH_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 30;
const OAUTH_COOKIE_TTL_SEC = 60 * 10; // 10 min

const ALLOWED_APP_ORIGINS = new Set([
  'https://mockcompass.app',
  'https://www.mockcompass.app',
  'https://shihab-miah.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
]);

export function getAllowedOrigin(request: Request): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  return ALLOWED_APP_ORIGINS.has(origin) ? origin : null;
}

export function securityJson(
  status: number,
  body: Record<string, unknown>,
  request: Request,
  extraHeaders?: Record<string, string>
): Response {
  const origin = getAllowedOrigin(request);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    Vary: 'Origin',
    ...extraHeaders,
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '600';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function base64UrlEncode(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomToken(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64UrlEncode(new Uint8Array(digest));
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function cookieAttr(name: string, value: string, maxAgeSec: number, secure: boolean): string {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

function resolveCanonicalOrigin(request: Request, env: WorkerEnv): string {
  if (env.APP_ORIGIN?.trim()) return env.APP_ORIGIN.trim().replace(/\/+$/, '');
  const u = new URL(request.url);
  if (u.hostname === 'www.mockcompass.app' || u.hostname === 'mockcompass.app') {
    return 'https://mockcompass.app';
  }
  return u.origin;
}

export async function getSessionUser(request: Request, db: D1Database): Promise<{ user: AuthUser; tokenHash: string } | null> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 20) return null;

  await ensureSchema(db);
  const tokenHash = await sha256Hex(`mc-sess-v1:${rawToken}`);
  const now = Date.now();
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.avatar_url, s.expires_at
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.id_hash = ?1`
    )
    .bind(tokenHash)
    .first<{ id: string; email: string; name: string; avatar_url: string; expires_at: number }>();

  if (!row || row.expires_at <= now) {
    if (row) {
      await db.prepare('DELETE FROM sessions WHERE id_hash = ?1').bind(tokenHash).run();
    }
    return null;
  }

  // Sliding refresh so students returning weeks/months later stay signed in seamlessly.
  if (row.expires_at - now < SESSION_REFRESH_THRESHOLD_MS) {
    const nextExp = now + SESSION_TTL_SEC * 1000;
    await db.prepare('UPDATE sessions SET expires_at = ?1 WHERE id_hash = ?2').bind(nextExp, tokenHash).run();
  }

  return {
    tokenHash,
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      avatarUrl: row.avatar_url,
    },
  };
}

function redirectResponse(location: string, setCookies: string[] = []): Response {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  for (const c of setCookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

interface GoogleTokenResponse {
  access_token?: string;
  id_token?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export async function handleAuthRoute(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const origin = resolveCanonicalOrigin(request, env);
  const isSecure = origin.startsWith('https://');

  if (request.method === 'OPTIONS') {
    const allowed = getAllowedOrigin(request);
    if (!allowed) return securityJson(403, { error: 'ORIGIN_FORBIDDEN' }, request);
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': allowed,
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      },
    });
  }

  if (path === '/api/auth/me' && request.method === 'GET') {
    if (!env.DB) return securityJson(200, { user: null, configured: false }, request);
    const session = await getSessionUser(request, env.DB);
    return securityJson(
      200,
      {
        user: session?.user ?? null,
        configured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      },
      request
    );
  }

  if (path === '/api/auth/logout' && request.method === 'POST') {
    const allowed = getAllowedOrigin(request);
    if (!allowed) return securityJson(403, { error: 'ORIGIN_FORBIDDEN', message: 'Invalid origin.' }, request);
    if (env.DB) {
      const cookies = parseCookies(request.headers.get('Cookie'));
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (rawToken) {
        await ensureSchema(env.DB);
        const tokenHash = await sha256Hex(`mc-sess-v1:${rawToken}`);
        await env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?1').bind(tokenHash).run();
      }
    }
    return securityJson(200, { ok: true }, request, {
      'Set-Cookie': cookieAttr(SESSION_COOKIE_NAME, '', 0, isSecure),
    });
  }

  if (path === '/api/auth/google/start' && request.method === 'GET') {
    if (!env.DB || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return redirectResponse(`${origin}/?authError=not_configured`);
    }
    const state = randomToken(24);
    const verifier = randomToken(32);
    const challenge = await pkceChallenge(verifier);
    const redirectUri = `${origin}/api/auth/google/callback`;

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('prompt', 'select_account');

    const packedState = `${state}.${verifier}`;
    return redirectResponse(authUrl.toString(), [
      cookieAttr(OAUTH_STATE_COOKIE_NAME, packedState, OAUTH_COOKIE_TTL_SEC, isSecure),
    ]);
  }

  if (path === '/api/auth/google/callback' && request.method === 'GET') {
    const clearStateCookie = cookieAttr(OAUTH_STATE_COOKIE_NAME, '', 0, isSecure);
    if (!env.DB || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return redirectResponse(`${origin}/?authError=not_configured`, [clearStateCookie]);
    }
    const code = url.searchParams.get('code') ?? '';
    const returnedState = url.searchParams.get('state') ?? '';
    const errorParam = url.searchParams.get('error');
    if (errorParam || !code || !returnedState) {
      return redirectResponse(`${origin}/?authError=cancelled`, [clearStateCookie]);
    }

    const cookies = parseCookies(request.headers.get('Cookie'));
    const packed = cookies[OAUTH_STATE_COOKIE_NAME] ?? '';
    const [expectedState, verifier] = packed.split('.');
    if (!expectedState || !verifier || expectedState !== returnedState) {
      return redirectResponse(`${origin}/?authError=state_mismatch`, [clearStateCookie]);
    }

    const redirectUri = `${origin}/api/auth/google/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
    });

    if (!tokenRes.ok) {
      return redirectResponse(`${origin}/?authError=token_exchange_failed`, [clearStateCookie]);
    }
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!tokenJson.access_token) {
      return redirectResponse(`${origin}/?authError=missing_token`, [clearStateCookie]);
    }

    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!infoRes.ok) {
      return redirectResponse(`${origin}/?authError=userinfo_failed`, [clearStateCookie]);
    }
    const info = (await infoRes.json().catch(() => ({}))) as GoogleUserInfo;
    if (!info.sub || !info.email || info.email_verified === false) {
      return redirectResponse(`${origin}/?authError=email_unverified`, [clearStateCookie]);
    }

    await ensureSchema(env.DB);
    const now = Date.now();
    const cleanEmail = info.email.trim().toLowerCase();
    const cleanName = (info.name ?? '').trim().slice(0, 120);
    const cleanAvatar = (info.picture ?? '').trim().slice(0, 500);

    const existing = await env.DB
      .prepare('SELECT id FROM users WHERE google_sub = ?1 OR email = ?2')
      .bind(info.sub, cleanEmail)
      .first<{ id: string }>();

    const userId = existing?.id ?? `u_${randomToken(12)}`;
    if (existing) {
      await env.DB
        .prepare('UPDATE users SET email = ?1, name = ?2, avatar_url = ?3, google_sub = ?4, last_login_at = ?5 WHERE id = ?6')
        .bind(cleanEmail, cleanName, cleanAvatar, info.sub, now, userId)
        .run();
    } else {
      await env.DB
        .prepare(
          'INSERT INTO users (id, email, name, avatar_url, google_sub, created_at, last_login_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)'
        )
        .bind(userId, cleanEmail, cleanName, cleanAvatar, info.sub, now, now)
        .run();
      // Option B (primary): send instant welcome email via Resend (100/day cap).
      // If unconfigured / full / fails, `welcome_sent_at` stays NULL so Option A (Apps Script) catches it within 1-2m.
      await trySendWelcomeEmailResend(env.DB, env, {
        id: userId,
        email: cleanEmail,
        name: cleanName,
      });
    }

    // Create opaque session cookie; store SHA-256 hash ONLY in D1
    const rawSession = randomToken(32);
    const sessionHash = await sha256Hex(`mc-sess-v1:${rawSession}`);
    const expiresAt = now + SESSION_TTL_SEC * 1000;
    await env.DB
      .prepare('INSERT INTO sessions (id_hash, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(sessionHash, userId, expiresAt, now)
      .run();

    // Opportunistic expired session cleanup
    await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?1').bind(now).run();

    return redirectResponse(`${origin}/?signedIn=1`, [
      clearStateCookie,
      cookieAttr(SESSION_COOKIE_NAME, rawSession, SESSION_TTL_SEC, isSecure),
    ]);
  }

  return securityJson(404, { error: 'NOT_FOUND' }, request);
}
