/**
 * Client-side auth & delta cloud sync engine for MockCompass (Cloudflare Worker + D1).
 *
 * Design invariants:
 *  - Guest-first: works 100% locally in localStorage when signed out or offline.
 *  - Same-origin cookies (`credentials: 'include'`) on https://mockcompass.app/api/*.
 *  - Zero raw Speaking MediaRecorder blobs ever leave the browser (transcripts & scores only).
 *  - Debounced push (10s after last edit, plus immediate flush on tab hide / manual Sync Now)
 *    to stay comfortably under 5-12k writes/day at 500 DAU.
 */
import type { StudyNote } from '../components/NotesView';
import type { VocabCard } from '../hooks/usePersistentState';
import type { AttemptRecord } from './historyStore';

export interface CloudUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
}

export interface AuthStateResponse {
  user: CloudUser | null;
  configured: boolean;
}

export interface SyncPullResponse {
  ok: boolean;
  serverTime: number;
  settings: { data: Record<string, unknown>; updatedAt: number } | null;
  testStates: Array<{
    testKey: string;
    listening?: Record<string, unknown>;
    reading?: Record<string, unknown>;
    writing?: Record<string, unknown>;
    speaking?: Record<string, unknown>;
    updatedAt: number;
  }>;
  attempts: Array<{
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
  vocabCards: Array<{
    wordKey: string;
    data: Record<string, unknown>;
    updatedAt: number;
    deleted?: boolean;
  }>;
  notes: Array<{
    noteId: string;
    data: Record<string, unknown>;
    updatedAt: number;
    deleted?: boolean;
  }>;
}

const LAST_SYNC_KEY = 'mockcompass:v2:last-cloud-sync';
const LAST_SETTINGS_TS_KEY = 'mockcompass:v2:settings-updated-at';

const SETTINGS_KEYS = [
  'mockcompass:color-scheme-ui',
  'mockcompass:v2:palette',
  'mockcompass:v2:contrast-mode',
  'mockcompass:v2:sound-enabled',
  'mockcompass:v2:subtitle-wiggle',
  'mockcompass:v2:target-band',
  'mockcompass:v2:visited-parts',
  'mockcompass:v2:visit-days',
  'mockcompass:v2:last-session',
  'mockcompass:v2:series',
  'mockcompass:v2:test',
  'mockcompass:v2:listening-topbar-compact',
  'mockcompass:v2:listening-split-pct',
  'mockcompass:v2:writing-split-pct',
  'mockcompass:v2:speaking-split-pct',
  'mockcompass:v2:speaking-autoplay-next',
  'mockcompass:v2:typing-best-wpm',
  'mc:v2:show-unanswered-answers',
] as const;

const SYNCABLE_TEST_SUFFIX_MAP: Record<string, 'listening' | 'reading' | 'writing' | 'speaking'> = {
  'l-answers': 'listening',
  'l-flags': 'listening',
  'l-submitted': 'listening',
  'l-timer': 'listening',
  'r-answers': 'reading',
  'r-flags': 'reading',
  'r-highlights': 'reading',
  'r-submitted': 'reading',
  'r-timer': 'reading',
  'w1-draft': 'writing',
  'w2-draft': 'writing',
  'w1-submitted': 'writing',
  'w2-submitted': 'writing',
  'w-submitted': 'writing',
  'w-results': 'writing',
  'w1-timer': 'writing',
  'w2-timer': 'writing',
  's-notes': 'speaking',
  's-transcripts': 'speaking',
  's-durations': 'speaking',
  's-played': 'speaking',
  's-results': 'speaking',
  's-full-result': 'speaking',
};

export function isSameOriginCloudHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname.toLowerCase();
  return h === 'mockcompass.app' || h === 'www.mockcompass.app';
}

function getApiBase(): string {
  if (isSameOriginCloudHost()) return '';
  return '';
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw !== null ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function isTimerOnlyKey(key: string): boolean {
  return /^mc:v2:.+:(?:l|r|w1|w2)-timer$/.test(key);
}

function readJsonOrNull(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function isSyncableKey(key: string): boolean {
  if (key === 'mockcompass:v2:attempts' || key === 'mockcompass:vocab-cards' || key === 'mockcompass:v2:notes') {
    return true;
  }
  if ((SETTINGS_KEYS as readonly string[]).includes(key)) return true;
  if (key.startsWith('mc:v2:')) {
    const parts = key.split(':');
    const suffix = parts[parts.length - 1];
    return Boolean(SYNCABLE_TEST_SUFFIX_MAP[suffix]);
  }
  return false;
}

export function countGuestSyncableItems(): {
  attempts: number;
  vocab: number;
  notes: number;
  tests: number;
  visitDays: number;
  total: number;
} {
  if (typeof window === 'undefined') {
    return { attempts: 0, vocab: 0, notes: 0, tests: 0, visitDays: 0, total: 0 };
  }
  const attempts = readJsonStorage<AttemptRecord[]>('mockcompass:v2:attempts', []).length;
  const vocab = readJsonStorage<VocabCard[]>('mockcompass:vocab-cards', []).length;
  const notes = readJsonStorage<StudyNote[]>('mockcompass:v2:notes', []).length;
  const visitDays = readJsonStorage<string[]>('mockcompass:v2:visit-days', []).length;
  const testIds = new Set<string>();
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith('mc:v2:')) continue;
      const parts = k.split(':');
      if (parts.length >= 4 && SYNCABLE_TEST_SUFFIX_MAP[parts[parts.length - 1]]) {
        testIds.add(parts.slice(2, -1).join(':'));
      }
    }
  } catch {
    // Ignore storage enumeration failure
  }
  const tests = testIds.size;
  return { attempts, vocab, notes, tests, visitDays, total: attempts + vocab + notes + tests };
}

export function collectLocalSyncPayload(now = Date.now()) {
  const settingsData: Record<string, unknown> = {};
  for (const key of SETTINGS_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) settingsData[key] = JSON.parse(raw);
    } catch {
      // Skip malformed entry
    }
  }

  const testMap = new Map<
    string,
    {
      testKey: string;
      listening?: Record<string, unknown>;
      reading?: Record<string, unknown>;
      writing?: Record<string, unknown>;
      speaking?: Record<string, unknown>;
      updatedAt: number;
    }
  >();

  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith('mc:v2:')) continue;
      const parts = key.split(':');
      if (parts.length < 4) continue;
      const suffix = parts[parts.length - 1];
      const skill = SYNCABLE_TEST_SUFFIX_MAP[suffix];
      if (!skill) continue;
      const testKey = parts.slice(2, -1).join(':');
      if (!testKey) continue;
      const raw = window.localStorage.getItem(key);
      if (raw === null) continue;
      let val: unknown;
      try {
        val = JSON.parse(raw);
      } catch {
        continue;
      }
      let row = testMap.get(testKey);
      if (!row) {
        row = { testKey, updatedAt: now };
        testMap.set(testKey, row);
      }
      if (!row[skill]) row[skill] = {};
      row[skill]![suffix] = val;
    }
  } catch {
    // Ignore storage failure
  }

  const localAttempts = readJsonStorage<AttemptRecord[]>('mockcompass:v2:attempts', []);
  const attempts = localAttempts.slice(0, 250).map((a) => ({
    id: a.id,
    skill: a.skill,
    testKey: a.testId ?? null,
    title: a.title,
    mode: a.mode,
    band: typeof a.band === 'number' ? a.band : 0,
    rawScore: typeof a.rawCorrect === 'number' ? a.rawCorrect : null,
    totalQuestions: typeof a.rawTotal === 'number' ? a.rawTotal : null,
    durationSec: typeof a.durationSec === 'number' ? a.durationSec : null,
    summary:
      a.aiSummary || a.questionTypes || a.subPart || a.questionResults
        ? {
            ...(a.aiSummary ? { aiSummary: a.aiSummary } : {}),
            ...(a.questionTypes ? { questionTypes: a.questionTypes } : {}),
            ...(a.subPart ? { subPart: a.subPart } : {}),
            ...(a.questionResults ? { questionResults: a.questionResults } : {}),
          }
        : null,
    createdAt: a.timestamp || now,
  }));

  const localVocab = readJsonStorage<VocabCard[]>('mockcompass:vocab-cards', []);
  const vocabCards = localVocab.slice(0, 250).map((c) => ({
    wordKey: c.word.trim().toLowerCase(),
    data: c as unknown as Record<string, unknown>,
    updatedAt: now,
    deleted: false,
  }));

  const localNotes = readJsonStorage<StudyNote[]>('mockcompass:v2:notes', []);
  const notes = localNotes.slice(0, 250).map((n) => ({
    noteId: n.id,
    data: n as unknown as Record<string, unknown>,
    updatedAt: n.updatedAt || now,
    deleted: false,
  }));

  const settingsTs = Number(window.localStorage.getItem(LAST_SETTINGS_TS_KEY) ?? '0') || 0;

  return {
    settings:
      settingsTs > 0 && Object.keys(settingsData).length > 0
        ? { data: settingsData, updatedAt: settingsTs }
        : undefined,
    testStates: Array.from(testMap.values()),
    attempts,
    vocabCards,
    notes,
  };
}

/** Pure merge helper: unites arrays safely so switching devices never wipes newer local data. */
export function mergeCloudIntoLocal(payload: SyncPullResponse): number {
  let updatedKeys = 0;

  if (payload.settings?.data && typeof payload.settings.data === 'object') {
    const localTs = Number(window.localStorage.getItem(LAST_SETTINGS_TS_KEY) ?? '0') || 0;
    const remoteTs = payload.settings.updatedAt || 0;
    for (const [k, v] of Object.entries(payload.settings.data)) {
      if (!(SETTINGS_KEYS as readonly string[]).includes(k)) continue;
      if (k === 'mockcompass:v2:visit-days' && Array.isArray(v)) {
        const prev = readJsonStorage<string[]>(k, []);
        const merged = Array.from(new Set([...prev, ...(v as string[])])).sort().slice(-400);
        window.localStorage.setItem(k, JSON.stringify(merged));
        updatedKeys += 1;
        continue;
      }
      if (k === 'mockcompass:v2:visited-parts' && Array.isArray(v)) {
        const prev = readJsonStorage<string[]>(k, []);
        const merged = Array.from(new Set([...prev, ...(v as string[])]));
        window.localStorage.setItem(k, JSON.stringify(merged));
        updatedKeys += 1;
        continue;
      }
      if (k === 'mockcompass:v2:typing-best-wpm' && typeof v === 'number') {
        const prev = readJsonStorage<number>(k, 0);
        window.localStorage.setItem(k, JSON.stringify(Math.max(prev, v)));
        updatedKeys += 1;
        continue;
      }
      if (remoteTs >= localTs || window.localStorage.getItem(k) === null) {
        window.localStorage.setItem(k, JSON.stringify(v));
        updatedKeys += 1;
      }
    }
    if (remoteTs > localTs) {
      window.localStorage.setItem(LAST_SETTINGS_TS_KEY, String(remoteTs));
    }
  }

  for (const ts of payload.testStates ?? []) {
    for (const skill of ['listening', 'reading', 'writing', 'speaking'] as const) {
      const bucket = ts[skill];
      if (!bucket || typeof bucket !== 'object') continue;
      for (const [suffix, val] of Object.entries(bucket)) {
        if (!SYNCABLE_TEST_SUFFIX_MAP[suffix]) continue;
        const fullKey = `mc:v2:${ts.testKey}:${suffix}`;
        if (val === undefined || val === null) continue;
        // Merge per-task/part AI review maps so a stale pull never wipes a newly graded local task or part
        if ((suffix === 'w-results' || suffix === 's-results') && typeof val === 'object' && !Array.isArray(val)) {
          const localRaw = readJsonOrNull(fullKey);
          const localObj =
            localRaw && typeof localRaw === 'object' && !Array.isArray(localRaw)
              ? (localRaw as Record<string, unknown>)
              : {};
          const mergedObj: Record<string, unknown> = { ...(val as Record<string, unknown>) };
          for (const [subKey, subVal] of Object.entries(localObj)) {
            if (subVal !== undefined && subVal !== null) {
              mergedObj[subKey] = subVal;
            }
          }
          window.localStorage.setItem(fullKey, JSON.stringify(mergedObj));
          updatedKeys += 1;
          continue;
        }
        // Keep local full speaking evaluation if already present
        if (suffix === 's-full-result' && typeof val === 'object' && readJsonOrNull(fullKey)) {
          continue;
        }
        // Never flip a submitted task back to false when its graded review already exists locally
        if ((suffix === 'w1-submitted' || suffix === 'w2-submitted') && val === false) {
          const taskKey = suffix === 'w1-submitted' ? '1' : '2';
          const localResults = readJsonOrNull(`mc:v2:${ts.testKey}:w-results`);
          const hasLocalReview =
            Boolean(localResults && typeof localResults === 'object' && (localResults as Record<string, unknown>)[taskKey]);
          if (readJsonOrNull(fullKey) === true && hasLocalReview) {
            continue;
          }
        }
        window.localStorage.setItem(fullKey, JSON.stringify(val));
        updatedKeys += 1;
      }
    }
  }

  if ((payload.attempts ?? []).length > 0) {
    const prev = readJsonStorage<AttemptRecord[]>('mockcompass:v2:attempts', []);
    const map = new Map<string, AttemptRecord>();
    for (const a of prev) map.set(a.id, a);
    for (const r of payload.attempts) {
      if (!map.has(r.id)) {
        const sumObj = r.summary && typeof r.summary === 'object' ? (r.summary as Record<string, unknown>) : null;
        const aiSummary =
          sumObj && 'aiSummary' in sumObj
            ? (sumObj.aiSummary as AttemptRecord['aiSummary'])
            : (r.summary as AttemptRecord['aiSummary'] | undefined);
        const questionTypes =
          sumObj && Array.isArray(sumObj.questionTypes)
            ? (sumObj.questionTypes as AttemptRecord['questionTypes'])
            : undefined;
        const subPart =
          sumObj && typeof sumObj.subPart === 'string'
            ? (sumObj.subPart as AttemptRecord['subPart'])
            : undefined;
        const questionResults =
          sumObj && Array.isArray(sumObj.questionResults)
            ? (sumObj.questionResults as AttemptRecord['questionResults'])
            : undefined;
        map.set(r.id, {
          id: r.id,
          skill: r.skill as AttemptRecord['skill'],
          ...(r.testKey ? { testId: r.testKey } : {}),
          ...(subPart ? { subPart } : {}),
          title: r.title,
          mode: (r.mode === 'exam' ? 'exam' : 'practice') as AttemptRecord['mode'],
          timestamp: r.createdAt,
          band: typeof r.band === 'number' ? r.band : 0,
          ...(typeof r.rawScore === 'number' ? { rawCorrect: r.rawScore } : {}),
          ...(typeof r.totalQuestions === 'number' ? { rawTotal: r.totalQuestions } : {}),
          ...(typeof r.durationSec === 'number' ? { durationSec: r.durationSec } : {}),
          ...(questionTypes ? { questionTypes } : {}),
          ...(questionResults ? { questionResults } : {}),
          ...(aiSummary ? { aiSummary } : {}),
        });
      }
    }
    const merged = Array.from(map.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 300);
    window.localStorage.setItem('mockcompass:v2:attempts', JSON.stringify(merged));
    updatedKeys += 1;
  }

  if ((payload.vocabCards ?? []).length > 0) {
    const prev = readJsonStorage<VocabCard[]>('mockcompass:vocab-cards', []);
    const map = new Map<string, VocabCard>();
    for (const c of prev) map.set(c.word.trim().toLowerCase(), c);
    for (const r of payload.vocabCards) {
      if (r.deleted) {
        map.delete(r.wordKey);
      } else if (r.data && typeof r.data.word === 'string') {
        map.set(r.wordKey, r.data as unknown as VocabCard);
      }
    }
    window.localStorage.setItem('mockcompass:vocab-cards', JSON.stringify(Array.from(map.values())));
    updatedKeys += 1;
  }

  if ((payload.notes ?? []).length > 0) {
    const prev = readJsonStorage<StudyNote[]>('mockcompass:v2:notes', []);
    const map = new Map<string, StudyNote>();
    for (const n of prev) map.set(n.id, n);
    for (const r of payload.notes) {
      if (r.deleted) {
        map.delete(r.noteId);
      } else if (r.data && typeof r.data.id === 'string') {
        const existing = map.get(r.noteId);
        if (!existing || r.updatedAt >= (existing.updatedAt || 0)) {
          map.set(r.noteId, r.data as unknown as StudyNote);
        }
      }
    }
    const merged = Array.from(map.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    window.localStorage.setItem('mockcompass:v2:notes', JSON.stringify(merged));
    updatedKeys += 1;
  }

  if (payload.serverTime) {
    window.localStorage.setItem(LAST_SYNC_KEY, String(payload.serverTime));
  }

  if (updatedKeys > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mc:cloud-synced'));
  }
  return updatedKeys;
}

export async function fetchAuthState(): Promise<AuthStateResponse> {
  if (!isSameOriginCloudHost()) return { user: null, configured: false };
  try {
    const res = await fetch(`${getApiBase()}/api/auth/me`, { credentials: 'include' });
    if (!res.ok) return { user: null, configured: false };
    const json = (await res.json()) as Partial<AuthStateResponse>;
    return { user: json.user ?? null, configured: Boolean(json.configured) };
  } catch {
    return { user: null, configured: false };
  }
}

export function startGoogleSignIn(): void {
  window.location.href = `${getApiBase()}/api/auth/google/start`;
}

export async function signOutCloud(): Promise<boolean> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pushCloudSync(): Promise<{ ok: boolean; applied?: number; error?: string }> {
  try {
    const payload = collectLocalSyncPayload();
    const res = await fetch(`${getApiBase()}/api/sync/push`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; applied?: number; message?: string; error?: string };
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.message ?? json.error ?? `HTTP_${res.status}` };
    }
    window.localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));
    return { ok: true, applied: json.applied ?? 0 };
  } catch {
    return { ok: false, error: 'NETWORK_ERROR' };
  }
}

export async function pullCloudSync(full = false): Promise<{ ok: boolean; mergedCount?: number; error?: string }> {
  try {
    const since = full ? 0 : Number(window.localStorage.getItem(LAST_SYNC_KEY) ?? '0') || 0;
    const res = await fetch(`${getApiBase()}/api/sync/pull?since=${since}`, {
      credentials: 'include',
    });
    const json = (await res.json().catch(() => ({}))) as Partial<SyncPullResponse> & { message?: string; error?: string };
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.message ?? json.error ?? `HTTP_${res.status}` };
    }
    const mergedCount = mergeCloudIntoLocal(json as SyncPullResponse);
    return { ok: true, mergedCount };
  } catch {
    return { ok: false, error: 'NETWORK_ERROR' };
  }
}

export function markSettingsUpdatedNow(): void {
  try {
    window.localStorage.setItem(LAST_SETTINGS_TS_KEY, String(Date.now()));
  } catch {
    // Ignore
  }
}
