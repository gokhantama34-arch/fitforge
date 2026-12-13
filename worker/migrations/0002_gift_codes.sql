-- FitForge D1 Migration 0002: Gift / VIP 1-Year Pro Codes
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS gift_codes (
  code TEXT PRIMARY KEY,
  duration_days INTEGER NOT NULL DEFAULT 365,
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at_ms INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gift_redemptions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  user_id TEXT NOT NULL,
  granted_until_ms INTEGER NOT NULL,
  redeemed_at TEXT NOT NULL,
  UNIQUE(code, user_id),
  FOREIGN KEY (code) REFERENCES gift_codes(code) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_gift_redemptions_user ON gift_redemptions(user_id);
