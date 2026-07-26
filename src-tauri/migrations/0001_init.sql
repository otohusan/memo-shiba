PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notebooks (
  id TEXT PRIMARY KEY NOT NULL,
  book_id TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chat_threads (
  id TEXT PRIMARY KEY NOT NULL,
  notebook_id TEXT NOT NULL,
  quoted_text TEXT,
  anchor_start INTEGER,
  anchor_end INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE,
  CHECK (
    (quoted_text IS NULL AND anchor_start IS NULL AND anchor_end IS NULL)
    OR
    (
      quoted_text IS NOT NULL
      AND (
        (anchor_start IS NULL AND anchor_end IS NULL)
        OR
        (
          anchor_start IS NOT NULL
          AND anchor_end IS NOT NULL
          AND anchor_start >= 0
          AND anchor_end > anchor_start
        )
      )
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_chat_threads_notebook_updated
  ON chat_threads(notebook_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY NOT NULL,
  thread_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'complete'
    CHECK (status IN ('complete', 'cancelled', 'error')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (thread_id) REFERENCES chat_threads(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_thread_created
  ON chat_messages(thread_id, created_at ASC);

CREATE TABLE IF NOT EXISTS ai_connections (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  base_url TEXT NOT NULL,
  model TEXT NOT NULL,
  api_style TEXT NOT NULL CHECK (
    api_style IN ('responses', 'chat_completions')
  ),
  credential_key TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

