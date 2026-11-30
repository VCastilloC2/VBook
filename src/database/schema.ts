/** Versioned local schema. Keep in sync with supabase/migrations/0001_initial.sql. */
export const LOCAL_SCHEMA_VERSION = 1;

export const LOCAL_SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL CHECK(format IN ('epub','pdf','docx','txt')),
  local_uri TEXT,
  file_size INTEGER NOT NULL DEFAULT 0,
  checksum TEXT,
  cover_uri TEXT,
  cover_cloud_url TEXT,
  tigris_key TEXT,
  progress REAL NOT NULL DEFAULT 0 CHECK(progress >= 0 AND progress <= 1),
  current_position TEXT,
  total_pages INTEGER,
  current_page INTEGER,
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK(is_favorite IN (0,1)),
  status TEXT NOT NULL DEFAULT 'unread' CHECK(status IN ('unread','reading','finished')),
  auto_backup INTEGER NOT NULL DEFAULT 0 CHECK(auto_backup IN (0,1)),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_state TEXT NOT NULL DEFAULT 'local' CHECK(sync_state IN ('local','pending','synced','error'))
);
CREATE INDEX IF NOT EXISTS books_updated_at_idx ON books(updated_at DESC);
CREATE INDEX IF NOT EXISTS books_status_idx ON books(status);
CREATE TABLE IF NOT EXISTS bookmarks (
  id TEXT PRIMARY KEY NOT NULL,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  position TEXT NOT NULL,
  label TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bookmarks_book_idx ON bookmarks(book_id, created_at DESC);
CREATE TABLE IF NOT EXISTS highlights (
  id TEXT PRIMARY KEY NOT NULL,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  position TEXT NOT NULL,
  quote TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#F6D365',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS highlights_book_idx ON highlights(book_id, created_at DESC);
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY NOT NULL,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  highlight_id TEXT REFERENCES highlights(id) ON DELETE SET NULL,
  position TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_book_idx ON notes(book_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS reader_preferences (
  id TEXT PRIMARY KEY NOT NULL DEFAULT 'default',
  theme TEXT NOT NULL DEFAULT 'sepia',
  font_family TEXT NOT NULL DEFAULT 'Fraunces',
  font_size REAL NOT NULL DEFAULT 18,
  line_height REAL NOT NULL DEFAULT 1.6,
  letter_spacing REAL NOT NULL DEFAULT 0,
  horizontal_margin REAL NOT NULL DEFAULT 24,
  brightness REAL,
  spread_mode TEXT NOT NULL DEFAULT 'auto',
  page_animation TEXT NOT NULL DEFAULT 'slide',
  animation_duration_ms INTEGER NOT NULL DEFAULT 240,
  gesture_sensitivity REAL NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT NOT NULL CHECK(entity IN ('book','bookmark','highlight','note','preference')),
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK(operation IN ('upsert','delete')),
  payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(entity, entity_id)
);
CREATE TABLE IF NOT EXISTS migrations (
  version INTEGER PRIMARY KEY NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;
