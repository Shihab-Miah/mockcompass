import { defineConfig, loadEnv, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleAiEvaluate, parseApiKeys } from './server/nimProxy.ts';

function readJsonBody(req: IncomingMessage, maxBytes = 4_000_000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Malformed JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function makeAiMiddleware(apiKeysProvider: () => string[]): Connect.NextHandleFunction {
  return async (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const urlPath = (req.url ?? '').split('?')[0];
    if (urlPath !== '/api/ai/evaluate') {
      next();
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.end(JSON.stringify({ error: 'METHOD_NOT_ALLOWED', message: 'Use POST /api/ai/evaluate.' }));
      return;
    }

    let body: unknown;
    try {
      body = await readJsonBody(req);
    } catch (e) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'BAD_BODY', message: e instanceof Error ? e.message : 'Invalid body' }));
      return;
    }

    const { status, body: out } = await handleAiEvaluate(body, apiKeysProvider());
    res.statusCode = status;
    res.end(JSON.stringify(out));
  };
}

export default defineConfig(({ mode }) => {
  // Server-only env read (prefix '' reads NVIDIA_API_KEY without exposing it to client VITE_* bundle!)
  const serverEnv = loadEnv(mode, process.cwd(), '');
  const getKeys = () =>
    parseApiKeys([
      serverEnv.NVIDIA_API_KEY_1 || process.env.NVIDIA_API_KEY_1 || '',
      serverEnv.NVIDIA_API_KEY_2 || process.env.NVIDIA_API_KEY_2 || '',
      ...(serverEnv.NVIDIA_API_KEYS || process.env.NVIDIA_API_KEYS || '').split(/[\s,;]+/),
      serverEnv.NVIDIA_API_KEY || process.env.NVIDIA_API_KEY || '',
    ]);

  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'mockcompass-ai-proxy',
        configureServer(server) {
          server.middlewares.use(makeAiMiddleware(getKeys));
        },
        configurePreviewServer(server) {
          server.middlewares.use(makeAiMiddleware(getKeys));
        },
      },
    ],
    server: {
      port: 5173,
      host: true,
    },
    preview: {
      port: 4173,
      host: true,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom'],
            'vendor-icons': ['lucide-react'],
          },
        },
      },
    },
  };
});
