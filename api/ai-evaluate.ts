/**
 * Portable Edge / Serverless handler (Cloudflare Workers, Vercel Edge Functions, Deno, Bun)
 * for POST /api/ai/evaluate with:
 *  - Automatic dual-key rotation (NVIDIA_API_KEY_1 <-> NVIDIA_API_KEY_2)
 *  - Strict Origin enforcement (403 on missing/unlisted Origin)
 *  - Content-Type enforcement (415) & streaming body-size cap before JSON parse (413)
 *  - Hashed-IP dual-layer rate limiting (in-isolate + Edge Cache API persistence) -> 429 + Retry-After
 *  - Hardened security response headers (no-store, nosniff, no-referrer)
 *
 * Store secrets strictly as encrypted server environment variables (NEVER VITE_* or git!):
 *   NVIDIA_API_KEY_1, NVIDIA_API_KEY_2 (or comma-separated NVIDIA_API_KEYS, or single NVIDIA_API_KEY)
 */
import { handleAiEvaluate, parseApiKeys } from '../server/nimProxy.ts';

export interface EvalEnv {
  NVIDIA_API_KEY_1?: string;
  NVIDIA_API_KEY_2?: string;
  NVIDIA_API_KEYS?: string;
  NVIDIA_API_KEY?: string;
}

const ALLOWED_ORIGINS = new Set([
  'https://mockcompass.app',
  'https://www.mockcompass.app',
  'https://shihab-miah.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
]);

// Fits <= 2.5 MB Task 1 base64 image + essay + prompt while blocking oversized floods.
export const MAX_BODY_BYTES = 2_600_000;
export const BURST_LIMIT = 4; // max requests per IP per 60s
export const BURST_WINDOW_MS = 60_000;
export const WINDOW_LIMIT = 12; // max requests per IP per 10 min
export const LONG_WINDOW_MS = 600_000;
const MAX_TRACKED_IPS = 5_000;

const ipHits = new Map<string, number[]>();

/** Clears in-memory rate limit buckets (used by unit tests only). */
export function __resetRateLimitForTests(): void {
  ipHits.clear();
}

function getAllowedOrigin(request: Request): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  return ALLOWED_ORIGINS.has(origin) ? origin : null;
}

function baseHeaders(allowedOrigin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    Vary: 'Origin',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '600';
  }
  return headers;
}

function jsonResponse(
  status: number,
  payload: Record<string, unknown>,
  allowedOrigin: string | null,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...baseHeaders(allowedOrigin),
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

function collectKeys(env?: EvalEnv): string[] {
  const p = typeof process !== 'undefined' ? process.env : undefined;
  return parseApiKeys([
    env?.NVIDIA_API_KEY_1 ?? p?.NVIDIA_API_KEY_1 ?? '',
    env?.NVIDIA_API_KEY_2 ?? p?.NVIDIA_API_KEY_2 ?? '',
    ...(env?.NVIDIA_API_KEYS ?? p?.NVIDIA_API_KEYS ?? '').split(/[\s,;]+/),
    env?.NVIDIA_API_KEY ?? p?.NVIDIA_API_KEY ?? '',
  ]);
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (xff) return xff;
  return 'unknown';
}

async function hashIp(rawIp: string): Promise<string> {
  const data = new TextEncoder().encode(`mc-eval-rl-v1:${rawIp}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface CfCacheLike {
  match(req: Request | string): Promise<Response | undefined>;
  put(req: Request | string, res: Response): Promise<void>;
}

function getEdgeCache(): CfCacheLike | null {
  const maybeCaches = (globalThis as { caches?: { default?: CfCacheLike } }).caches;
  return maybeCaches?.default ?? null;
}

async function checkAndRecordRateLimit(
  request: Request
): Promise<{ allowed: true } | { allowed: false; retryAfterSec: number }> {
  const now = Date.now();
  const cutoff = now - LONG_WINDOW_MS;
  const ipHash = await hashIp(getClientIp(request));

  // Merge in-isolate history + Edge Cache history using max multiplicity per millisecond
  // so two distinct requests in the exact same millisecond are NEVER deduplicated.
  const counts = new Map<number, number>();
  const recordCounts = (arr: unknown[]) => {
    const local = new Map<number, number>();
    for (const ts of arr) {
      if (typeof ts === 'number' && ts > cutoff) {
        local.set(ts, (local.get(ts) ?? 0) + 1);
      }
    }
    for (const [ts, c] of local.entries()) {
      const prev = counts.get(ts) ?? 0;
      if (c > prev) counts.set(ts, c);
    }
  };

  const memExisting = ipHits.get(ipHash);
  if (memExisting) recordCounts(memExisting);

  const cache = getEdgeCache();
  const cacheUrl = `https://rate.mockcompass.internal/v1/${ipHash}`;
  if (cache) {
    try {
      const hit = await cache.match(cacheUrl);
      if (hit) {
        const cached = (await hit.json()) as unknown;
        if (Array.isArray(cached)) recordCounts(cached);
      }
    } catch {
      // Cache read failures must not crash legitimate requests.
    }
  }

  const timestamps: number[] = [];
  for (const [ts, c] of counts.entries()) {
    for (let i = 0; i < c; i++) timestamps.push(ts);
  }
  timestamps.sort((a, b) => a - b);
  const recentBurst = timestamps.filter((ts) => ts > now - BURST_WINDOW_MS);
  if (recentBurst.length >= BURST_LIMIT) {
    const oldestBurst = recentBurst[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldestBurst + BURST_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  if (timestamps.length >= WINDOW_LIMIT) {
    const oldestWindow = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldestWindow + LONG_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  // Prevent unbounded memory growth inside long-lived isolates.
  if (ipHits.size >= MAX_TRACKED_IPS && !ipHits.has(ipHash)) {
    const oldestKey = ipHits.keys().next().value;
    if (oldestKey !== undefined) ipHits.delete(oldestKey);
  }
  ipHits.set(ipHash, timestamps);

  if (cache) {
    try {
      await cache.put(
        cacheUrl,
        new Response(JSON.stringify(timestamps), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `public, max-age=${Math.ceil(LONG_WINDOW_MS / 1000)}`,
          },
        })
      );
    } catch {
      // Best-effort POP persistence; in-isolate map still enforces burst cap.
    }
  }

  return { allowed: true };
}

async function readTextWithByteLimit(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false }> {
  const lenHeader = request.headers.get('Content-Length');
  if (lenHeader) {
    const declared = Number(lenHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false };
    }
  }

  if (!request.body) {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) return { ok: false };
    return { ok: true, text };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}

export default async function handler(request: Request, env?: EvalEnv): Promise<Response> {
  const allowedOrigin = getAllowedOrigin(request);

  if (request.method === 'OPTIONS') {
    if (!allowedOrigin) {
      return jsonResponse(403, { error: 'FORBIDDEN_ORIGIN', message: 'Requests are only allowed from MockCompass.' }, null);
    }
    return new Response(null, { status: 204, headers: baseHeaders(allowedOrigin) });
  }

  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST.' }, allowedOrigin, { Allow: 'POST, OPTIONS' });
  }

  if (!allowedOrigin) {
    return jsonResponse(403, { error: 'FORBIDDEN_ORIGIN', message: 'Requests are only allowed from MockCompass.' }, null);
  }

  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return jsonResponse(415, { error: 'UNSUPPORTED_MEDIA_TYPE', message: 'Expected application/json.' }, allowedOrigin);
  }

  const bodyRead = await readTextWithByteLimit(request, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    return jsonResponse(413, { error: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' }, allowedOrigin);
  }

  let body: unknown;
  try {
    body = JSON.parse(bodyRead.text);
  } catch {
    return jsonResponse(400, { error: 'INVALID_JSON', message: 'Malformed JSON body.' }, allowedOrigin);
  }

  const rl = await checkAndRecordRateLimit(request);
  if (!rl.allowed) {
    return jsonResponse(
      429,
      { error: 'RATE_LIMITED', message: 'Too many review requests. Please wait a minute and try again.' },
      allowedOrigin,
      { 'Retry-After': String(rl.retryAfterSec) }
    );
  }

  const keys = collectKeys(env);
  const { status, body: out } = await handleAiEvaluate(body, keys);
  return jsonResponse(status, out, allowedOrigin);
}
