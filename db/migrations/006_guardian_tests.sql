-- Guardian practice profile: the guardian's own results, never shown as a student.
ALTER TABLE profiles ADD COLUMN sandbox boolean NOT NULL DEFAULT false;
-- Kept apart from users.profile_id so "a student owns exactly one profile" stays a DB invariant,
-- and removing the practice profile can never cascade into the guardian's account.
ALTER TABLE users ADD COLUMN sandbox_profile_id uuid UNIQUE REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE users ADD CONSTRAINT users_sandbox_guardian CHECK (sandbox_profile_id IS NULL OR role = 'guardian');

-- Guardian-written questions with a fixed answer. Soft-deleted so finished exams keep reviewing.
CREATE TABLE custom_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  skill_id text NOT NULL REFERENCES skills(id),
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 3),
  prompt text NOT NULL CHECK (char_length(prompt) BETWEEN 1 AND 600),
  answer_json jsonb NOT NULL,
  worked_solution text[] NOT NULL DEFAULT '{}' CHECK (cardinality(worked_solution) <= 8),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE INDEX custom_questions_family ON custom_questions(family_id, created_at DESC);

-- Family exam papers: bank blocks plus own questions, rescaled to 10 when an exam is built.
CREATE TABLE custom_papers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  minutes integer NOT NULL CHECK (minutes BETWEEN 5 AND 90),
  slots_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE INDEX custom_papers_family ON custom_papers(family_id, created_at DESC);
