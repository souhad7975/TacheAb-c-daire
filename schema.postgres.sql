CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
  team TEXT CHECK (team IN ('vendeur', 'acheteur', 'mobile', 'backend', 'securite') OR team IS NULL),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  creation_method TEXT NOT NULL DEFAULT 'registration' CHECK (creation_method IN ('registration', 'admin', 'system')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TEXT NOT NULL
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS creation_method TEXT NOT NULL DEFAULT 'registration'
  CHECK (creation_method IN ('registration', 'admin', 'system'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'users'::regclass
      AND conname = 'users_team_check'
      AND pg_get_constraintdef(oid) NOT LIKE '%backend%'
  ) THEN
    ALTER TABLE users DROP CONSTRAINT users_team_check;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'users'::regclass AND conname = 'users_team_check'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT users_team_check
      CHECK (team IN ('vendeur', 'acheteur', 'mobile', 'backend', 'securite') OR team IS NULL);
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique ON users (lower(username));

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
  id SERIAL PRIMARY KEY,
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
  id SERIAL PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES task_submissions(id) ON DELETE CASCADE,
  stored_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  UNIQUE (submission_id, stored_name)
);

CREATE TABLE IF NOT EXISTS task_events (
  id SERIAL PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES task_submissions(id) ON DELETE RESTRICT,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('submitted', 'approved', 'rejected')),
  note TEXT,
  created_at TEXT NOT NULL
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'task_submissions'::regclass AND attname = 'user_id' AND attnotnull
  ) THEN
    ALTER TABLE task_submissions ALTER COLUMN user_id DROP NOT NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'task_submissions'::regclass
      AND conname = 'task_submissions_user_id_fkey' AND confdeltype <> 'n'
  ) THEN
    ALTER TABLE task_submissions DROP CONSTRAINT task_submissions_user_id_fkey;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'task_submissions'::regclass
      AND conname = 'task_submissions_user_id_fkey' AND confdeltype = 'n'
  ) THEN
    ALTER TABLE task_submissions ADD CONSTRAINT task_submissions_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'task_submissions'::regclass
      AND conname = 'task_submissions_reviewed_by_fkey' AND confdeltype <> 'n'
  ) THEN
    ALTER TABLE task_submissions DROP CONSTRAINT task_submissions_reviewed_by_fkey;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'task_submissions'::regclass
      AND conname = 'task_submissions_reviewed_by_fkey' AND confdeltype = 'n'
  ) THEN
    ALTER TABLE task_submissions ADD CONSTRAINT task_submissions_reviewed_by_fkey
      FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'task_events'::regclass AND attname = 'actor_id' AND attnotnull
  ) THEN
    ALTER TABLE task_events ALTER COLUMN actor_id DROP NOT NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'task_events'::regclass
      AND conname = 'task_events_actor_id_fkey' AND confdeltype <> 'n'
  ) THEN
    ALTER TABLE task_events DROP CONSTRAINT task_events_actor_id_fkey;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'task_events'::regclass
      AND conname = 'task_events_actor_id_fkey' AND confdeltype = 'n'
  ) THEN
    ALTER TABLE task_events ADD CONSTRAINT task_events_actor_id_fkey
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS assigned_account_claims (
  username TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_submissions_task_id ON task_submissions(task_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_user_id ON task_submissions(user_id, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS task_submissions_one_pending_per_task
  ON task_submissions(task_id) WHERE status = 'submitted';
CREATE INDEX IF NOT EXISTS idx_submission_files_submission_id ON submission_files(submission_id, id);
CREATE INDEX IF NOT EXISTS idx_events_submission_id ON task_events(submission_id, id);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'preuves',
  'preuves',
  false,
  5242880,
  ARRAY[
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
