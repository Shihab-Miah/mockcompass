/**
 * Cloudflare Worker entrypoint for MockCompass:
 *  - GET  /api/health        -> DB + Google OAuth readiness check (zero secrets exposed)
 *  - /api/auth/*             -> Google OAuth 2.0 + PKCE + SHA-256-hashed HttpOnly sessions
 *  - /api/sync/*             -> Authenticated delta pull/push to D1 SQLite
 *  - /api/ai/evaluate (& *)  -> Existing NVIDIA NIM proxy (dual-key rotation + 173 image contexts)
 *
 * Store secrets encrypted via Cloudflare Dashboard / Wrangler (NEVER in wrangler.toml or git):
 *   NVIDIA_API_KEY_1, NVIDIA_API_KEY_2, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET
 */
import evalHandler from '../api/ai-evaluate.ts';
import { handleAuthRoute, securityJson } from './auth.ts';
import { ensureSchema } from './db.ts';
import { handleSyncRoute } from './sync.ts';
import type { WorkerEnv } from './types.ts';

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const { pathname } = new URL(request.url);
    const normalized = pathname.replace(/\/+$/, '');

    if (normalized === '/api/health') {
      let dbOk = false;
      if (env.DB) {
        try {
          await ensureSchema(env.DB);
          const row = await env.DB
            .prepare("SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%'")
            .first<{ cnt: number }>();
          dbOk = typeof row?.cnt === 'number' && row.cnt >= 8;
        } catch {
          dbOk = false;
        }
      }
      return securityJson(
        200,
        {
          ok: true,
          db: dbOk,
          authConfigured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        },
        request
      );
    }

    if (normalized.startsWith('/api/auth/')) {
      return handleAuthRoute(request, env);
    }

    if (normalized.startsWith('/api/sync/')) {
      return handleSyncRoute(request, env);
    }

    return evalHandler(request, env);
  },
};
