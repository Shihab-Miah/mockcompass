/**
 * Cloudflare Worker entrypoint for MockCompass:
 *  - GET  /api/health              -> DB + Google OAuth readiness check (zero secrets exposed)
 *  - /api/auth/*                   -> Google OAuth 2.0 + PKCE + SHA-256-hashed HttpOnly sessions (90d sliding)
 *  - /api/sync/*                   -> Authenticated delta pull/push to D1 SQLite (permanent storage)
 *  - GET  /api/admin/users-export  -> Admin-only email/newsletter export (CSV or JSON) for Google Sheets
 *  - /api/ai/evaluate (& *)        -> Existing NVIDIA NIM proxy + D1 daily quota (25/d user, 6/d guest)
 *
 * Store secrets encrypted via Cloudflare Dashboard / Wrangler (NEVER in wrangler.toml or git):
 *   NVIDIA_API_KEY_1, NVIDIA_API_KEY_2, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ADMIN_EXPORT_TOKEN
 */
import evalHandler from '../api/ai-evaluate.ts';
import { getSessionUser, handleAuthRoute, securityJson, sha256Hex } from './auth.ts';
import { ensureSchema } from './db.ts';
import { handleSyncRoute } from './sync.ts';
import type { WorkerEnv } from './types.ts';

const DEFAULT_ADMIN_EMAILS = [
  'shihabmiah.me@gmail.com',
  'userstatus.4xx@gmail.com',
  'shihabmiah6060@gmail.com',
];

const USER_DAILY_AI_LIMIT = 25;
const GUEST_DAILY_AI_LIMIT = 6;

function utcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getAllowedAdmins(env: WorkerEnv): Set<string> {
  const raw = env.ADMIN_EMAILS?.trim();
  const list = raw
    ? raw.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
    : DEFAULT_ADMIN_EMAILS;
  return new Set(list);
}

function csvEscape(v: string): string {
  const s = String(v ?? '').replace(/\r?\n/g, ' ');
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function constantTimeEq(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function handleAdminUsersExport(request: Request, env: WorkerEnv): Promise<Response> {
  if (request.method !== 'GET') {
    return securityJson(405, { error: 'METHOD_NOT_ALLOWED' }, request);
  }
  if (!env.DB) {
    return securityJson(503, { error: 'DB_UNAVAILABLE' }, request);
  }

  const url = new URL(request.url);
  const authHeader = request.headers.get('Authorization') ?? '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = url.searchParams.get('token')?.trim() ?? '';
  const suppliedToken = bearer || queryToken;
  const expectedToken = env.ADMIN_EXPORT_TOKEN?.trim() ?? '';

  let authorized = false;
  if (expectedToken && suppliedToken && constantTimeEq(suppliedToken, expectedToken)) {
    authorized = true;
  } else {
    const session = await getSessionUser(request, env.DB);
    if (session) {
      if (getAllowedAdmins(env).has(session.user.email.toLowerCase())) {
        authorized = true;
      } else {
        return securityJson(403, { error: 'FORBIDDEN', message: 'Admin access required.' }, request);
      }
    }
  }

  if (!authorized) {
    return securityJson(401, { error: 'UNAUTHORIZED', message: 'Admin session or export token required.' }, request);
  }

  await ensureSchema(env.DB);
  const rows = await env.DB
    .prepare('SELECT email, name, created_at, last_login_at, welcome_sent_at FROM users ORDER BY created_at DESC LIMIT 10000')
    .all<{ email: string; name: string; created_at: number; last_login_at: number; welcome_sent_at: number | null }>();
  const list = rows.results ?? [];

  if (url.searchParams.get('format') === 'json') {
    return securityJson(
      200,
      {
        ok: true,
        count: list.length,
        exportedAt: new Date().toISOString(),
        users: list.map((u) => ({
          email: u.email,
          name: u.name,
          createdAt: new Date(u.created_at).toISOString(),
          lastLoginAt: new Date(u.last_login_at).toISOString(),
          welcomeSentAt: u.welcome_sent_at ? new Date(u.welcome_sent_at).toISOString() : null,
        })),
      },
      request
    );
  }

  const lines = ['email,name,joined_utc,last_login_utc'];
  for (const u of list) {
    lines.push(
      [
        csvEscape(u.email),
        csvEscape(u.name),
        csvEscape(new Date(u.created_at).toISOString()),
        csvEscape(new Date(u.last_login_at).toISOString()),
      ].join(',')
    );
  }
  return new Response(lines.join('\n') + '\n', {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="mockcompass-users-emails.csv"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

async function checkDailyAiQuota(
  request: Request,
  env: WorkerEnv
): Promise<{ allowed: boolean; limit: number; remaining: number; isUser: boolean }> {
  if (!env.DB) return { allowed: true, limit: GUEST_DAILY_AI_LIMIT, remaining: GUEST_DAILY_AI_LIMIT, isUser: false };
  try {
    await ensureSchema(env.DB);
    const day = utcDayKey();
    const session = await getSessionUser(request, env.DB);

    if (session) {
      const uid = session.user.id;
      const existing = await env.DB
        .prepare('SELECT count FROM ai_quota WHERE user_id = ?1 AND day_utc = ?2')
        .bind(uid, day)
        .first<{ count: number }>();
      const curr = existing?.count ?? 0;
      if (curr >= USER_DAILY_AI_LIMIT) {
        return { allowed: false, limit: USER_DAILY_AI_LIMIT, remaining: 0, isUser: true };
      }
      await env.DB
        .prepare(
          `INSERT INTO ai_quota (user_id, day_utc, count) VALUES (?1, ?2, 1)
           ON CONFLICT(user_id, day_utc) DO UPDATE SET count = count + 1`
        )
        .bind(uid, day)
        .run();
      return {
        allowed: true,
        limit: USER_DAILY_AI_LIMIT,
        remaining: Math.max(0, USER_DAILY_AI_LIMIT - (curr + 1)),
        isUser: true,
      };
    }

    const rawIp =
      request.headers.get('CF-Connecting-IP')?.trim() ||
      request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
      'unknown';
    const ipHash = (await sha256Hex(`mc-guest-quota-v1:${rawIp}`)).slice(0, 24);
    const existing = await env.DB
      .prepare('SELECT count FROM guest_ai_quota WHERE ip_hash = ?1 AND day_utc = ?2')
      .bind(ipHash, day)
      .first<{ count: number }>();
    const curr = existing?.count ?? 0;
    if (curr >= GUEST_DAILY_AI_LIMIT) {
      return { allowed: false, limit: GUEST_DAILY_AI_LIMIT, remaining: 0, isUser: false };
    }
    await env.DB
      .prepare(
        `INSERT INTO guest_ai_quota (ip_hash, day_utc, count) VALUES (?1, ?2, 1)
         ON CONFLICT(ip_hash, day_utc) DO UPDATE SET count = count + 1`
      )
      .bind(ipHash, day)
      .run();
    return {
      allowed: true,
      limit: GUEST_DAILY_AI_LIMIT,
      remaining: Math.max(0, GUEST_DAILY_AI_LIMIT - (curr + 1)),
      isUser: false,
    };
  } catch {
    // Fail open if quota table has a transient D1 hiccup; burst limiter still guards upstream keys.
    return { allowed: true, limit: GUEST_DAILY_AI_LIMIT, remaining: 1, isUser: false };
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const { pathname } = new URL(request.url);
    const normalized = pathname.replace(/\/+$/, '');

    if (normalized === '/api/health') {
      let dbOk = false;
      let userCount: number | undefined;
      if (env.DB) {
        try {
          await ensureSchema(env.DB);
          const row = await env.DB
            .prepare("SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%'")
            .first<{ cnt: number }>();
          dbOk = typeof row?.cnt === 'number' && row.cnt >= 8;
          // Public health only returns readiness flags, never PII or emails.
          userCount = dbOk ? 0 : undefined;
        } catch {
          dbOk = false;
        }
      }
      void userCount;
      return securityJson(
        200,
        {
          ok: true,
          db: dbOk,
          authConfigured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
          exportTokenConfigured: Boolean(env.ADMIN_EXPORT_TOKEN),
        },
        request
      );
    }

    if (normalized === '/api/admin/users-export') {
      return handleAdminUsersExport(request, env);
    }

    if (normalized.startsWith('/api/auth/')) {
      return handleAuthRoute(request, env);
    }

    if (normalized.startsWith('/api/sync/')) {
      return handleSyncRoute(request, env);
    }

    // Enforce daily AI grading quota on real POST evaluation requests when D1 is bound.
    if (request.method === 'POST') {
      const origin = request.headers.get('Origin');
      if (origin && (origin === 'https://mockcompass.app' || origin === 'https://www.mockcompass.app' || origin === 'https://shihab-miah.github.io' || origin.startsWith('http://localhost:'))) {
        const quota = await checkDailyAiQuota(request, env);
        if (!quota.allowed) {
          const msg = quota.isUser
            ? `Daily review limit reached (${quota.limit}/day). Your limit resets at 00:00 UTC.`
            : `Guest daily review limit reached (${quota.limit}/day). Sign in with Google for ${USER_DAILY_AI_LIMIT} free reviews/day!`;
          return securityJson(429, { error: 'DAILY_QUOTA_EXCEEDED', message: msg }, request);
        }
      }
    }

    return evalHandler(request, env);
  },
};
