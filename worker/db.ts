import type { D1Database } from './types.ts';

let schemaInitialized = false;

/** Reset helper for unit tests only. */
export function __resetSchemaFlagForTests(): void {
  schemaInitialized = false;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    google_sub TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    last_login_at INTEGER NOT NULL,
    welcome_sent_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)`,
  `CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT PRIMARY KEY,
    data_json TEXT NOT NULL DEFAULT '{}',
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS test_states (
    user_id TEXT NOT NULL,
    test_key TEXT NOT NULL,
    listening_json TEXT,
    reading_json TEXT,
    writing_json TEXT,
    speaking_json TEXT,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, test_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_test_states_updated ON test_states(user_id, updated_at)`,
  `CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    skill TEXT NOT NULL,
    test_key TEXT,
    title TEXT NOT NULL,
    mode TEXT NOT NULL,
    band REAL,
    raw_score REAL,
    total_questions INTEGER,
    duration_sec INTEGER,
    summary_json TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_attempts_user_time ON attempts(user_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS vocab_cards (
    user_id TEXT NOT NULL,
    word_key TEXT NOT NULL,
    data_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, word_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vocab_updated ON vocab_cards(user_id, updated_at)`,
  `CREATE TABLE IF NOT EXISTS study_notes (
    user_id TEXT NOT NULL,
    note_id TEXT NOT NULL,
    data_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, note_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notes_updated ON study_notes(user_id, updated_at)`,
  `CREATE TABLE IF NOT EXISTS ai_quota (
    user_id TEXT NOT NULL,
    day_utc TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day_utc),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS guest_ai_quota (
    ip_hash TEXT NOT NULL,
    day_utc TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ip_hash, day_utc)
  )`,
  `CREATE TABLE IF NOT EXISTS email_quota (
    provider TEXT NOT NULL,
    day_utc TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (provider, day_utc)
  )`,
];

/** Idempotent per-isolate initialization matching worker/migrations/0001_init.sql + 0002_welcome_email.sql. */
export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaInitialized) return;
  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
  // Backfill `welcome_sent_at` on pre-0002 databases safely (ignores duplicate-column error)
  try {
    await db.prepare('ALTER TABLE users ADD COLUMN welcome_sent_at INTEGER').run();
  } catch {
    // Column already exists
  }
  schemaInitialized = true;
}
