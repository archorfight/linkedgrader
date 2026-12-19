-- LinkedGrader's D1 schema: Google sign-in sessions, the paid-rewrite
-- entitlements (deferred until the owner connects payments — the tables wait
-- ready), rate-limit counters, the contact inbox and the event kit's store.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON shipsite_sessions (token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON shipsite_sessions (expires_at);

CREATE TABLE IF NOT EXISTS entitlements (
  user_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL DEFAULT 'free',
  rewrites_remaining INTEGER NOT NULL DEFAULT 0,
  rewrites_total INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS usage_counts (
  key TEXT NOT NULL,
  route TEXT NOT NULL,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, route, window_start)
);
CREATE INDEX IF NOT EXISTS idx_usage_key_route ON usage_counts (key, route);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  plan TEXT,
  amount_cents INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',
  provider_order_id TEXT,
  mode TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- id/occurred_at/sid shaped for backend/trial-task.mjs (platform settlement
-- writer), which inserts evs_* ids with an explicit occurred_at.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_name ON shipsite_events (name, occurred_at);
