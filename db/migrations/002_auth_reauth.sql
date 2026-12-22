ALTER TABLE auth_sessions ADD COLUMN reauth_at timestamptz NOT NULL DEFAULT now();
