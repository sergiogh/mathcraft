ALTER TABLE families ADD COLUMN retention_months integer NOT NULL DEFAULT 12 CHECK (retention_months BETWEEN 1 AND 60);
ALTER TABLE profile_settings ADD COLUMN short_minutes integer NOT NULL DEFAULT 10 CHECK (short_minutes BETWEEN 5 AND 15);
ALTER TABLE diagnostic_baselines ALTER COLUMN session_id DROP NOT NULL;
CREATE INDEX exercises_created ON exercises(created_at);
ALTER TABLE assignments ALTER COLUMN guardian_id DROP NOT NULL;
