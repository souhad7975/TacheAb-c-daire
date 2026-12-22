PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  display_name TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
  team TEXT CHECK (team IN ('vendeur', 'acheteur', 'mobile', 'backend', 'securite') OR team IS NULL),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  creation_method TEXT NOT NULL DEFAULT 'registration' CHECK (creation_method IN ('registration', 'admin', 'system')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  assigned_to TEXT NOT NULL,
  assigned_username TEXT NOT NULL,
  team TEXT CHECK (team IN ('vendeur', 'acheteur', 'mobile') OR team IS NULL),
  phase INTEGER NOT NULL,
  points INTEGER NOT NULL,
  due_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_submissions (
  id INTEGER PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE RESTRICT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TEXT NOT NULL,
  proof_file TEXT NOT NULL,
  proof_name TEXT NOT NULL,
  proof_mime TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('submitted', 'approved', 'rejected')),
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  review_note TEXT
);

CREATE TABLE IF NOT EXISTS submission_files (
  id INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES task_submissions(id) ON DELETE CASCADE,
  stored_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  UNIQUE (submission_id, stored_name)
);

CREATE TABLE IF NOT EXISTS task_events (
  id INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES task_submissions(id) ON DELETE RESTRICT,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('submitted', 'approved', 'rejected')),
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assigned_account_claims (
  username TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_submissions_task_id ON task_submissions(task_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_user_id ON task_submissions(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_submission_files_submission_id ON submission_files(submission_id, id);
CREATE INDEX IF NOT EXISTS idx_events_submission_id ON task_events(submission_id, id);

INSERT OR IGNORE INTO submission_files (submission_id, stored_name, original_name, mime_type)
SELECT id, proof_file, proof_name, proof_mime FROM task_submissions;
