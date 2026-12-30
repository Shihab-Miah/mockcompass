/**
 * Authenticated, delta-based cloud sync for MockCompass user data (Cloudflare D1).
 *
 * Endpoints:
 *  - GET  /api/sync/pull?since=<ms>  → returns rows updated strictly after `since` (0 = full restore)
 *  - POST /api/sync/push             → idempotent last-write-wins upsert (strict 2 MB cap + origin check)
 *
 * Raw Speaking MediaRecorder blobs are NEVER accepted or stored here (transcripts + evaluations only).
 */
import { getAllowedOrigin, getSessionUser, securityJson } from './auth.ts';
import { ensureSchema } from './db.ts';
import type { WorkerEnv } from './types.ts';

const MAX_SYNC_BODY_BYTES = 2_000_000;
const MAX_BATCH_ITEMS = 250;

export interface SyncPushPayload {
  settings?: { data: Record<string, unknown>; updatedAt: number };
  testStates?: Array<{
    testKey: string;
    listening?: unknown;
    reading?: unknown;
    writing?: unknown;
    speaking?: unknown;
    updatedAt: number;
  }>;
  attempts?: Array<{
    id: string;
    skill: string;
    testKey?: string | null;
    title: string;
    mode: string;
    band?: number | null;
    rawScore?: number | null;
    totalQuestions?: number | null;
    durationSec?: number | null;
    summary?: unknown;
    createdAt: number;
  }>;
  vocabCards?: Array<{
    wordKey: string;
    data: Record<string, unknown>;
    updatedAt: number;
    deleted?: boolean;
  }>;
  notes?: Array<{
    noteId: string;
    data: Record<string, unknown>;
    updatedAt: number;
    deleted?: boolean;
  }>;
}

function safeTimestamp(v: unknown, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : fallback;
  return n > 0 ? n : fallback;
}

function safeJsonStr(v: unknown, maxLen: number): string | null {
  if (v === undefined || v === null) return null;
  const s = JSON.stringify(v);
  if (s.length > maxLen) throw new Error('Payload entry exceeds allowed size.');
  return s;
}

export async function handleSyncRoute(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');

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

  if (!env.DB) {
    return securityJson(503, { error: 'DB_UNAVAILABLE', message: 'Sync database is not configured.' }, request);
  }

  const session = await getSessionUser(request, env.DB);
  if (!session) {
    return securityJson(401, { error: 'UNAUTHORIZED', message: 'Sign in required to sync data.' }, request);
  }
  const userId = session.user.id;
  await ensureSchema(env.DB);

  if (path === '/api/sync/pull' && request.method === 'GET') {
    const sinceParam = Number(url.searchParams.get('since') ?? '0');
    const since = Number.isFinite(sinceParam) && sinceParam > 0 ? Math.floor(sinceParam) : 0;
    const serverTime = Date.now();

    const [settingsRow, testRows, attemptRows, vocabRows, noteRows] = await Promise.all([
      env.DB
        .prepare('SELECT data_json, updated_at FROM user_settings WHERE user_id = ?1 AND updated_at > ?2')
        .bind(userId, since)
        .first<{ data_json: string; updated_at: number }>(),
      env.DB
        .prepare(
          'SELECT test_key, listening_json, reading_json, writing_json, speaking_json, updated_at FROM test_states WHERE user_id = ?1 AND updated_at > ?2'
        )
        .bind(userId, since)
        .all<{
          test_key: string;
          listening_json: string | null;
          reading_json: string | null;
          writing_json: string | null;
          speaking_json: string | null;
          updated_at: number;
        }>(),
      env.DB
        .prepare(
          'SELECT id, skill, test_key, title, mode, band, raw_score, total_questions, duration_sec, summary_json, created_at FROM attempts WHERE user_id = ?1 AND created_at > ?2 ORDER BY created_at DESC LIMIT 300'
        )
        .bind(userId, since)
        .all<{
          id: string;
          skill: string;
          test_key: string | null;
          title: string;
          mode: string;
          band: number | null;
          raw_score: number | null;
          total_questions: number | null;
          duration_sec: number | null;
          summary_json: string | null;
          created_at: number;
        }>(),
      env.DB
        .prepare('SELECT word_key, data_json, updated_at, deleted FROM vocab_cards WHERE user_id = ?1 AND updated_at > ?2')
        .bind(userId, since)
        .all<{ word_key: string; data_json: string; updated_at: number; deleted: number }>(),
      env.DB
        .prepare('SELECT note_id, data_json, updated_at, deleted FROM study_notes WHERE user_id = ?1 AND updated_at > ?2')
        .bind(userId, since)
        .all<{ note_id: string; data_json: string; updated_at: number; deleted: number }>(),
    ]);

    const parseOpt = (s: string | null) => {
      if (!s) return undefined;
      try {
        return JSON.parse(s);
      } catch {
        return undefined;
      }
    };

    return securityJson(
      200,
      {
        ok: true,
        serverTime,
        settings: settingsRow
          ? { data: parseOpt(settingsRow.data_json) ?? {}, updatedAt: settingsRow.updated_at }
          : null,
        testStates: (testRows.results ?? []).map((r) => ({
          testKey: r.test_key,
          listening: parseOpt(r.listening_json),
          reading: parseOpt(r.reading_json),
          writing: parseOpt(r.writing_json),
          speaking: parseOpt(r.speaking_json),
          updatedAt: r.updated_at,
        })),
        attempts: (attemptRows.results ?? []).map((r) => ({
          id: r.id,
          skill: r.skill,
          testKey: r.test_key,
          title: r.title,
          mode: r.mode,
          band: r.band,
          rawScore: r.raw_score,
          totalQuestions: r.total_questions,
          durationSec: r.duration_sec,
          summary: parseOpt(r.summary_json),
          createdAt: r.created_at,
        })),
        vocabCards: (vocabRows.results ?? []).map((r) => ({
          wordKey: r.word_key,
          data: parseOpt(r.data_json) ?? {},
          updatedAt: r.updated_at,
          deleted: Boolean(r.deleted),
        })),
        notes: (noteRows.results ?? []).map((r) => ({
          noteId: r.note_id,
          data: parseOpt(r.data_json) ?? {},
          updatedAt: r.updated_at,
          deleted: Boolean(r.deleted),
        })),
      },
      request
    );
  }

  if (path === '/api/sync/push' && request.method === 'POST') {
    const allowed = getAllowedOrigin(request);
    if (!allowed) return securityJson(403, { error: 'ORIGIN_FORBIDDEN', message: 'Invalid origin.' }, request);
    const ct = request.headers.get('Content-Type') ?? '';
    if (!ct.toLowerCase().includes('application/json')) {
      return securityJson(415, { error: 'UNSUPPORTED_MEDIA_TYPE', message: 'Use application/json.' }, request);
    }

    const rawText = await request.text();
    if (rawText.length > MAX_SYNC_BODY_BYTES) {
      return securityJson(413, { error: 'PAYLOAD_TOO_LARGE', message: 'Sync batch too large.' }, request);
    }

    let body: SyncPushPayload;
    try {
      body = JSON.parse(rawText || '{}') as SyncPushPayload;
    } catch {
      return securityJson(400, { error: 'BAD_JSON', message: 'Malformed JSON body.' }, request);
    }

    const now = Date.now();
    const stmts = [];
    let count = 0;

    try {
      if (body.settings && typeof body.settings.data === 'object' && body.settings.data !== null) {
        const dataJson = safeJsonStr(body.settings.data, 200_000) ?? '{}';
        const updatedAt = safeTimestamp(body.settings.updatedAt, now);
        stmts.push(
          env.DB
            .prepare(
              `INSERT INTO user_settings (user_id, data_json, updated_at) VALUES (?1, ?2, ?3)
               ON CONFLICT(user_id) DO UPDATE SET
                 data_json = CASE WHEN excluded.updated_at >= user_settings.updated_at THEN excluded.data_json ELSE user_settings.data_json END,
                 updated_at = MAX(user_settings.updated_at, excluded.updated_at)`
            )
            .bind(userId, dataJson, updatedAt)
        );
        count += 1;
      }

      for (const ts of (body.testStates ?? []).slice(0, MAX_BATCH_ITEMS)) {
        const testKey = String(ts.testKey ?? '').trim().slice(0, 64);
        if (!testKey) continue;
        const updatedAt = safeTimestamp(ts.updatedAt, now);
        const lJson = safeJsonStr(ts.listening, 200_000);
        const rJson = safeJsonStr(ts.reading, 200_000);
        const wJson = safeJsonStr(ts.writing, 250_000);
        const sJson = safeJsonStr(ts.speaking, 350_000);
        stmts.push(
          env.DB
            .prepare(
              `INSERT INTO test_states (user_id, test_key, listening_json, reading_json, writing_json, speaking_json, updated_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
               ON CONFLICT(user_id, test_key) DO UPDATE SET
                 listening_json = COALESCE(excluded.listening_json, test_states.listening_json),
                 reading_json = COALESCE(excluded.reading_json, test_states.reading_json),
                 writing_json = COALESCE(excluded.writing_json, test_states.writing_json),
                 speaking_json = COALESCE(excluded.speaking_json, test_states.speaking_json),
                 updated_at = MAX(test_states.updated_at, excluded.updated_at)`
            )
            .bind(userId, testKey, lJson, rJson, wJson, sJson, updatedAt)
        );
        count += 1;
      }

      for (const att of (body.attempts ?? []).slice(0, MAX_BATCH_ITEMS)) {
        const id = String(att.id ?? '').trim().slice(0, 100);
        const skill = String(att.skill ?? '').trim().slice(0, 24);
        if (!id || !skill) continue;
        const summaryJson = safeJsonStr(att.summary, 200_000);
        stmts.push(
          env.DB
            .prepare(
              `INSERT OR IGNORE INTO attempts
                (id, user_id, skill, test_key, title, mode, band, raw_score, total_questions, duration_sec, summary_json, created_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`
            )
            .bind(
              id,
              userId,
              skill,
              att.testKey ? String(att.testKey).slice(0, 64) : null,
              String(att.title ?? '').slice(0, 200),
              String(att.mode ?? 'practice').slice(0, 24),
              typeof att.band === 'number' ? att.band : null,
              typeof att.rawScore === 'number' ? att.rawScore : null,
              typeof att.totalQuestions === 'number' ? Math.floor(att.totalQuestions) : null,
              typeof att.durationSec === 'number' ? Math.floor(att.durationSec) : null,
              summaryJson,
              safeTimestamp(att.createdAt, now)
            )
        );
        count += 1;
      }

      for (const vc of (body.vocabCards ?? []).slice(0, MAX_BATCH_ITEMS)) {
        const wordKey = String(vc.wordKey ?? '').trim().toLowerCase().slice(0, 100);
        if (!wordKey) continue;
        const dataJson = safeJsonStr(vc.data ?? {}, 20_000) ?? '{}';
        const updatedAt = safeTimestamp(vc.updatedAt, now);
        stmts.push(
          env.DB
            .prepare(
              `INSERT INTO vocab_cards (user_id, word_key, data_json, updated_at, deleted)
               VALUES (?1, ?2, ?3, ?4, ?5)
               ON CONFLICT(user_id, word_key) DO UPDATE SET
                 data_json = CASE WHEN excluded.updated_at >= vocab_cards.updated_at THEN excluded.data_json ELSE vocab_cards.data_json END,
                 deleted = CASE WHEN excluded.updated_at >= vocab_cards.updated_at THEN excluded.deleted ELSE vocab_cards.deleted END,
                 updated_at = MAX(vocab_cards.updated_at, excluded.updated_at)`
            )
            .bind(userId, wordKey, dataJson, updatedAt, vc.deleted ? 1 : 0)
        );
        count += 1;
      }

      for (const n of (body.notes ?? []).slice(0, MAX_BATCH_ITEMS)) {
        const noteId = String(n.noteId ?? '').trim().slice(0, 100);
        if (!noteId) continue;
        const dataJson = safeJsonStr(n.data ?? {}, 60_000) ?? '{}';
        const updatedAt = safeTimestamp(n.updatedAt, now);
        stmts.push(
          env.DB
            .prepare(
              `INSERT INTO study_notes (user_id, note_id, data_json, updated_at, deleted)
               VALUES (?1, ?2, ?3, ?4, ?5)
               ON CONFLICT(user_id, note_id) DO UPDATE SET
                 data_json = CASE WHEN excluded.updated_at >= study_notes.updated_at THEN excluded.data_json ELSE study_notes.data_json END,
                 deleted = CASE WHEN excluded.updated_at >= study_notes.updated_at THEN excluded.deleted ELSE study_notes.deleted END,
                 updated_at = MAX(study_notes.updated_at, excluded.updated_at)`
            )
            .bind(userId, noteId, dataJson, updatedAt, n.deleted ? 1 : 0)
        );
        count += 1;
      }
    } catch (err) {
      return securityJson(
        413,
        { error: 'ENTRY_TOO_LARGE', message: err instanceof Error ? err.message : 'Entry too large.' },
        request
      );
    }

    if (stmts.length > 0) {
      // D1 supports batching statements atomically per request (keep chunks <= 45 to stay under Workers limits).
      for (let i = 0; i < stmts.length; i += 45) {
        await env.DB.batch(stmts.slice(i, i + 45));
      }
    }

    return securityJson(200, { ok: true, applied: count, serverTime: now }, request);
  }

  return securityJson(404, { error: 'NOT_FOUND' }, request);
}
