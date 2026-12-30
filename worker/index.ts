/**
 * Cloudflare Worker entrypoint for MockCompass live Writing/Speaking evaluation.
 * Store secrets encrypted via Cloudflare Dashboard / Wrangler (NEVER in wrangler.toml or git):
 *   wrangler secret put NVIDIA_API_KEY_1
 *   wrangler secret put NVIDIA_API_KEY_2
 */
import handler, { type EvalEnv } from '../api/ai-evaluate.ts';

export default {
  async fetch(request: Request, env: EvalEnv): Promise<Response> {
    return handler(request, env);
  },
};
