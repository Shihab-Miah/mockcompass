-- MockCompass D1 Migration 0002: Welcome email deduplication & Resend daily quota
ALTER TABLE users ADD COLUMN welcome_sent_at INTEGER;

CREATE TABLE IF NOT EXISTS email_quota (
  provider TEXT NOT NULL,
  day_utc TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, day_utc)
);
