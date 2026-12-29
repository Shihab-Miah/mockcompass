/**
 * Portable Edge / Serverless handler (Cloudflare Workers, Vercel Edge Functions, Deno, Bun)
 * for POST /api/ai/evaluate. Uses the exact same contract as the Vite dev/preview proxy.
 *
 * Set NVIDIA_API_KEY as an encrypted server secret (NEVER a VITE_* variable!).
 */
import { handleAiEvaluate } from '../server/nimProxy.ts';

interface EnvWithKey {
  NVIDIA_API_KEY?: string;
}

export default async function handler(request: Request, env?: EnvWithKey): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED', message: 'Use POST.' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'INVALID_JSON', message: 'Malformed JSON body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const key = env?.NVIDIA_API_KEY ?? (typeof process !== 'undefined' ? process.env?.NVIDIA_API_KEY : undefined);
  const { status, body: out } = await handleAiEvaluate(body, key);
  return new Response(JSON.stringify(out), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
