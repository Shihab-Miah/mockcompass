import assert from 'node:assert/strict';
import test from 'node:test';
import { __resetSchemaFlagForTests } from '../worker/db.ts';
import workerEntry from '../worker/index.ts';
import { SESSION_COOKIE_NAME, sha256Hex } from '../worker/auth.ts';
import type { D1Database, D1PreparedStatement, D1Result } from '../worker/types.ts';
import { isTimerOnlyKey, mergeCloudIntoLocal } from '../src/utils/cloudSync.ts';

/** Tiny in-memory fake D1 matching the queries used by worker/auth.ts & worker/sync.ts. */
function makeFakeD1() {
  const users = new Map<string, Record<string, unknown>>();
  const sessions = new Map<string, Record<string, unknown>>();
  const settings = new Map<string, Record<string, unknown>>();
  const testStates = new Map<string, Record<string, unknown>>();
  const attempts = new Map<string, Record<string, unknown>>();
  const vocab = new Map<string, Record<string, unknown>>();
  const notes = new Map<string, Record<string, unknown>>();
  let executedBatchCount = 0;

  const makeStmt = (sql: string, bound: unknown[] = []): D1PreparedStatement => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>() {
      if (sql.includes('sqlite_master')) return { cnt: 8 } as T;
      if (sql.includes('FROM sessions s')) {
        const hash = String(bound[0]);
        const s = sessions.get(hash);
        if (!s) return null;
        const u = users.get(String(s.user_id));
        if (!u) return null;
        return {
          id: u.id,
          email: u.email,
          name: u.name,
          avatar_url: u.avatar_url,
          expires_at: s.expires_at,
        } as T;
      }
      if (sql.includes('FROM users WHERE google_sub')) {
        const [sub, email] = bound.map(String);
        for (const u of users.values()) {
          if (u.google_sub === sub || u.email === email) return { id: u.id } as T;
        }
        return null;
      }
      if (sql.includes('FROM user_settings WHERE user_id')) {
        const [uid, since] = bound;
        const r = settings.get(String(uid));
        if (!r || Number(r.updated_at) <= Number(since)) return null;
        return r as T;
      }
      return null;
    },
    async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const [uid, since] = bound;
      if (sql.includes('FROM test_states')) {
        const rows = [...testStates.values()].filter(
          (r) => r.user_id === uid && Number(r.updated_at) > Number(since)
        );
        return { success: true, results: rows as T[] };
      }
      if (sql.includes('FROM attempts')) {
        const rows = [...attempts.values()]
          .filter((r) => r.user_id === uid && Number(r.created_at) > Number(since))
          .sort((a, b) => Number(b.created_at) - Number(a.created_at));
        return { success: true, results: rows as T[] };
      }
      if (sql.includes('FROM vocab_cards')) {
        const rows = [...vocab.values()].filter(
          (r) => r.user_id === uid && Number(r.updated_at) > Number(since)
        );
        return { success: true, results: rows as T[] };
      }
      if (sql.includes('FROM study_notes')) {
        const rows = [...notes.values()].filter(
          (r) => r.user_id === uid && Number(r.updated_at) > Number(since)
        );
        return { success: true, results: rows as T[] };
      }
      if (sql.includes('FROM users ORDER BY created_at')) {
        const rows = [...users.values()].sort((a, b) => Number(b.created_at) - Number(a.created_at));
        return { success: true, results: rows as T[] };
      }
      return { success: true, results: [] };
    },
    async run(): Promise<D1Result> {
      if (sql.startsWith('CREATE TABLE') || sql.startsWith('CREATE INDEX')) {
        return { success: true };
      }
      if (sql.startsWith('INSERT INTO users')) {
        const [id, email, name, avatar_url, google_sub, created_at, last_login_at] = bound;
        users.set(String(id), { id, email, name, avatar_url, google_sub, created_at, last_login_at });
        return { success: true, meta: { changes: 1 } };
      }
      if (sql.startsWith('UPDATE users')) {
        const [email, name, avatar_url, google_sub, last_login_at, id] = bound;
        const prev = users.get(String(id));
        if (prev) users.set(String(id), { ...prev, email, name, avatar_url, google_sub, last_login_at });
        return { success: true, meta: { changes: prev ? 1 : 0 } };
      }
      if (sql.startsWith('INSERT INTO sessions')) {
        const [id_hash, user_id, expires_at, created_at] = bound;
        sessions.set(String(id_hash), { id_hash, user_id, expires_at, created_at });
        return { success: true, meta: { changes: 1 } };
      }
      if (sql.startsWith('DELETE FROM sessions WHERE id_hash')) {
        sessions.delete(String(bound[0]));
        return { success: true };
      }
      if (sql.startsWith('DELETE FROM sessions WHERE expires_at')) {
        const cutoff = Number(bound[0]);
        for (const [k, v] of sessions.entries()) {
          if (Number(v.expires_at) <= cutoff) sessions.delete(k);
        }
        return { success: true };
      }
      if (sql.includes('INSERT INTO user_settings')) {
        const [user_id, data_json, updated_at] = bound;
        const prev = settings.get(String(user_id));
        if (!prev || Number(updated_at) >= Number(prev.updated_at)) {
          settings.set(String(user_id), { user_id, data_json, updated_at });
        }
        return { success: true };
      }
      if (sql.includes('INSERT INTO test_states')) {
        const [user_id, test_key, l, r, w, s, updated_at] = bound;
        const k = `${user_id}::${test_key}`;
        const prev = testStates.get(k);
        testStates.set(k, {
          user_id,
          test_key,
          listening_json: l ?? prev?.listening_json ?? null,
          reading_json: r ?? prev?.reading_json ?? null,
          writing_json: w ?? prev?.writing_json ?? null,
          speaking_json: s ?? prev?.speaking_json ?? null,
          updated_at: Math.max(Number(prev?.updated_at ?? 0), Number(updated_at)),
        });
        return { success: true };
      }
      if (sql.includes('INSERT OR IGNORE INTO attempts')) {
        const [id, user_id, skill, test_key, title, mode, band, raw_score, total_questions, duration_sec, summary_json, created_at] = bound;
        if (!attempts.has(String(id))) {
          attempts.set(String(id), { id, user_id, skill, test_key, title, mode, band, raw_score, total_questions, duration_sec, summary_json, created_at });
        }
        return { success: true };
      }
      if (sql.includes('INSERT INTO vocab_cards')) {
        const [user_id, word_key, data_json, updated_at, deleted] = bound;
        const k = `${user_id}::${word_key}`;
        const prev = vocab.get(k);
        if (!prev || Number(updated_at) >= Number(prev.updated_at)) {
          vocab.set(k, { user_id, word_key, data_json, updated_at, deleted });
        }
        return { success: true };
      }
      if (sql.includes('INSERT INTO study_notes')) {
        const [user_id, note_id, data_json, updated_at, deleted] = bound;
        const k = `${user_id}::${note_id}`;
        const prev = notes.get(k);
        if (!prev || Number(updated_at) >= Number(prev.updated_at)) {
          notes.set(k, { user_id, note_id, data_json, updated_at, deleted });
        }
        return { success: true };
      }
      return { success: true };
    },
  });

  const db: D1Database = {
    prepare(sql: string) {
      return makeStmt(sql);
    },
    async batch(stmts: D1PreparedStatement[]) {
      executedBatchCount += 1;
      const out: D1Result[] = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };

  return {
    db,
    users,
    sessions,
    getBatchCount: () => executedBatchCount,
  };
}

test('GET /api/health reports DB readiness without leaking secrets', async () => {
  __resetSchemaFlagForTests();
  const fake = makeFakeD1();
  const res = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/health', { headers: { Origin: 'https://mockcompass.app' } }),
    { DB: fake.db, GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'super-secret-value' }
  );
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.equal(text.includes('super-secret-value'), false);
  const json = JSON.parse(text);
  assert.equal(json.ok, true);
  assert.equal(json.db, true);
  assert.equal(json.authConfigured, true);
  assert.equal(fake.getBatchCount(), 1);
});

test('OAuth start sets PKCE HttpOnly cookie and callback rejects mismatched state', async () => {
  __resetSchemaFlagForTests();
  const fake = makeFakeD1();
  const env = {
    DB: fake.db,
    GOOGLE_CLIENT_ID: 'client-123',
    GOOGLE_CLIENT_SECRET: 'secret-abc',
    APP_ORIGIN: 'https://mockcompass.app',
  };

  const startRes = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/auth/google/start'),
    env
  );
  assert.equal(startRes.status, 302);
  const loc = startRes.headers.get('Location') ?? '';
  assert.match(loc, /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth/);
  assert.match(loc, /scope=openid\+email\+profile/);
  assert.match(loc, /code_challenge_method=S256/);
  const setCookie = startRes.headers.get('Set-Cookie') ?? '';
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Secure/i);

  const cbRes = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/auth/google/callback?code=abc&state=wrong-state', {
      headers: { Cookie: 'mc_oauth_state=expected-state.verifier123' },
    }),
    env
  );
  assert.equal(cbRes.status, 302);
  assert.equal(cbRes.headers.get('Location'), 'https://mockcompass.app/?authError=state_mismatch');
});

test('sync endpoints enforce 401 unauthenticated, 403 bad Origin, and isolate users cleanly', async () => {
  __resetSchemaFlagForTests();
  const fake = makeFakeD1();
  const env = { DB: fake.db, APP_ORIGIN: 'https://mockcompass.app' };

  // Unauthenticated blocked
  const unauth = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/sync/pull'),
    env
  );
  assert.equal(unauth.status, 401);

  // Seed two users with SHA-256-hashed sessions (raw tokens never stored in D1!)
  const now = Date.now();
  const tokA = 'a'.repeat(40);
  const tokB = 'b'.repeat(40);
  fake.users.set('u_a', { id: 'u_a', email: 'a@test.com', name: 'Alice', avatar_url: '', google_sub: 'g1', created_at: now, last_login_at: now });
  fake.users.set('u_b', { id: 'u_b', email: 'b@test.com', name: 'Bob', avatar_url: '', google_sub: 'g2', created_at: now, last_login_at: now });
  fake.sessions.set(await sha256Hex(`mc-sess-v1:${tokA}`), { id_hash: 'x', user_id: 'u_a', expires_at: now + 60_000, created_at: now });
  fake.sessions.set(await sha256Hex(`mc-sess-v1:${tokB}`), { id_hash: 'y', user_id: 'u_b', expires_at: now + 60_000, created_at: now });

  // Bad origin blocked
  const evil = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/sync/push', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
        Cookie: `${SESSION_COOKIE_NAME}=${tokA}`,
      },
      body: JSON.stringify({}),
    }),
    env
  );
  assert.equal(evil.status, 403);

  // Alice pushes attempt + settings + vocab + note + testState
  const pushA = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/sync/push', {
      method: 'POST',
      headers: {
        Origin: 'https://mockcompass.app',
        'Content-Type': 'application/json',
        Cookie: `${SESSION_COOKIE_NAME}=${tokA}`,
      },
      body: JSON.stringify({
        settings: { data: { targetBand: 8.0 }, updatedAt: now },
        testStates: [{ testKey: 'a21t1', listening: { answers: { 1: 'Paris' } }, updatedAt: now }],
        attempts: [{ id: 'att-1', skill: 'listening', title: 'Test 1', mode: 'practice', band: 8.0, createdAt: now }],
        vocabCards: [{ wordKey: 'ephemeral', data: { meaning: 'short-lived' }, updatedAt: now }],
        notes: [{ noteId: 'n1', data: { text: 'Check plurals' }, updatedAt: now }],
      }),
    }),
    env
  );
  assert.equal(pushA.status, 200);
  const pushJson = await pushA.json();
  assert.equal(pushJson.applied, 5);

  // Alice sees her data
  const pullA = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/sync/pull?since=0', {
      headers: { Origin: 'https://mockcompass.app', Cookie: `${SESSION_COOKIE_NAME}=${tokA}` },
    }),
    env
  );
  const dataA = await pullA.json();
  assert.equal(dataA.settings.data.targetBand, 8.0);
  assert.equal(dataA.attempts.length, 1);
  assert.equal(dataA.attempts[0].band, 8.0);
  assert.equal(dataA.vocabCards[0].wordKey, 'ephemeral');
  assert.equal(dataA.notes[0].noteId, 'n1');
  assert.equal(dataA.testStates[0].listening.answers['1'], 'Paris');

  // Bob sees ZERO of Alice's data!
  const pullB = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/sync/pull?since=0', {
      headers: { Origin: 'https://mockcompass.app', Cookie: `${SESSION_COOKIE_NAME}=${tokB}` },
    }),
    env
  );
  const dataB = await pullB.json();
  assert.equal(dataB.settings, null);
  assert.equal(dataB.attempts.length, 0);
  assert.equal(dataB.vocabCards.length, 0);
  assert.equal(dataB.notes.length, 0);
  assert.equal(dataB.testStates.length, 0);

  // Logout deletes session
  const logoutA = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/auth/logout', {
      method: 'POST',
      headers: { Origin: 'https://mockcompass.app', Cookie: `${SESSION_COOKIE_NAME}=${tokA}` },
    }),
    env
  );
  assert.equal(logoutA.status, 200);
  const afterLogout = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/auth/me', {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${tokA}` },
    }),
    env
  );
  assert.equal((await afterLogout.json()).user, null);
});

test('GET /api/admin/users-export enforces admin auth & exports newsletter email CSV/JSON safely', async () => {
  __resetSchemaFlagForTests();
  const fake = makeFakeD1();
  const now = Date.now();
  const tokAdmin = 'x'.repeat(40);
  const tokRegular = 'y'.repeat(40);
  fake.users.set('u_admin', { id: 'u_admin', email: 'shihabmiah.me@gmail.com', name: 'Shihab', avatar_url: '', google_sub: 'ga', created_at: now, last_login_at: now });
  fake.users.set('u_student', { id: 'u_student', email: 'student@test.com', name: 'Learner One', avatar_url: '', google_sub: 'gs', created_at: now - 1000, last_login_at: now - 500 });
  fake.sessions.set(await sha256Hex(`mc-sess-v1:${tokAdmin}`), { id_hash: 'h1', user_id: 'u_admin', expires_at: now + 60_000, created_at: now });
  fake.sessions.set(await sha256Hex(`mc-sess-v1:${tokRegular}`), { id_hash: 'h2', user_id: 'u_student', expires_at: now + 60_000, created_at: now });

  const env = { DB: fake.db, ADMIN_EXPORT_TOKEN: 'secret-export-tok' };

  // Unauthenticated -> 401
  const r401 = await workerEntry.fetch(new Request('https://mockcompass.app/api/admin/users-export'), env);
  assert.equal(r401.status, 401);

  // Regular signed-in user -> 403
  const r403 = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/admin/users-export', {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${tokRegular}` },
    }),
    env
  );
  assert.equal(r403.status, 403);

  // Admin session -> 200 CSV (email,name,joined_utc,last_login_utc ONLY)
  const rCsv = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/admin/users-export', {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${tokAdmin}` },
    }),
    env
  );
  assert.equal(rCsv.status, 200);
  const csv = await rCsv.text();
  assert.match(csv, /^email,name,joined_utc,last_login_utc/);
  assert.match(csv, /student@test\.com,Learner One/);
  assert.equal(csv.includes('google_sub'), false);

  // Bearer token (used by Google Sheets Apps Script) -> 200 JSON
  const rJson = await workerEntry.fetch(
    new Request('https://mockcompass.app/api/admin/users-export?format=json', {
      headers: { Authorization: 'Bearer secret-export-tok' },
    }),
    env
  );
  assert.equal(rJson.status, 200);
  const body = await rJson.json();
  assert.equal(body.count, 2);
  assert.equal(body.users[1].email, 'student@test.com');
});

test('mergeCloudIntoLocal preserves local w-results/s-results, submitted lock, and attempt subPart/questionResults', () => {
  const store = new Map<string, string>();
  const origWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    },
    dispatchEvent: () => true,
  };

  try {
    assert.equal(isTimerOnlyKey('mc:v2:ac-s1-t1:w1-timer'), true);
    assert.equal(isTimerOnlyKey('mc:v2:ac-s1-t1:w2-timer'), true);
    assert.equal(isTimerOnlyKey('mc:v2:ac-s1-t1:r-timer'), true);
    assert.equal(isTimerOnlyKey('mc:v2:ac-s1-t1:l-timer'), true);
    assert.equal(isTimerOnlyKey('mc:v2:ac-s1-t1:w-results'), false);
    assert.equal(isTimerOnlyKey('mc:v2:ac-s1-t1:w2-submitted'), false);

    // Local has Task 2 graded & submitted
    store.set('mc:v2:ac-s1-t1:w-results', JSON.stringify({ 2: { overall_band: 7.0 } }));
    store.set('mc:v2:ac-s1-t1:w2-submitted', JSON.stringify(true));

    // Stale remote pull only has Task 1 graded and w2-submitted = false
    mergeCloudIntoLocal({
      testStates: [
        {
          testKey: 'ac-s1-t1',
          writing: {
            'w-results': { 1: { overall_band: 6.5 } },
            'w2-submitted': false,
          },
        },
      ],
      attempts: [
        {
          id: 'att-w-1',
          skill: 'writing',
          testKey: 'ac-s1-t1',
          title: 'Task 2',
          mode: 'practice',
          band: 7.0,
          rawScore: null,
          totalQuestions: null,
          durationSec: 1800,
          summary: {
            subPart: 'task2',
            questionResults: [{ n: 1, u: 'a', c: 'a', ok: true, status: 'correct' }],
          },
          createdAt: Date.now(),
        },
      ],
    });

    const mergedResults = JSON.parse(store.get('mc:v2:ac-s1-t1:w-results') ?? '{}');
    assert.equal(mergedResults['1']?.overall_band, 6.5);
    assert.equal(mergedResults['2']?.overall_band, 7.0);
    assert.equal(JSON.parse(store.get('mc:v2:ac-s1-t1:w2-submitted') ?? 'false'), true);

    const mergedAttempts = JSON.parse(store.get('mockcompass:v2:attempts') ?? '[]');
    assert.equal(mergedAttempts[0]?.subPart, 'task2');
    assert.equal(mergedAttempts[0]?.questionResults?.[0]?.n, 1);
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  }
});
