/**
 * Portable Edge / Serverless handler (Cloudflare Workers, Vercel Edge Functions, Deno, Bun)
 * for POST /api/ai/evaluate with automatic dual-key rotation and locked CORS.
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
  'https://shihab-miah.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
]);

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://shihab-miah.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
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

export default async function handler(request: Request, env?: EvalEnv): Promise<Response> {
  const cors = corsHeaders(request);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED', message: 'Use POST.' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'INVALID_JSON', message: 'Malformed JSON body.' }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  const keys = collectKeys(env);
  const { status, body: out } = await handleAiEvaluate(body, keys);
  return new Response(JSON.stringify(out), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}
