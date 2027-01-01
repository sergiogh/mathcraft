-- A family is now a group (a class, a family, a group of friends): it gets a name shown to its tutors and students.
ALTER TABLE families ADD COLUMN name text NOT NULL DEFAULT 'Mi grupo' CHECK (char_length(name) BETWEEN 1 AND 40);
-- The super admin creates groups and tutors. Only a CLI script sets this flag.
ALTER TABLE users ADD COLUMN is_admin boolean NOT NULL DEFAULT false;

-- A "toque": one student challenges a groupmate to a 24 h point race.
CREATE TABLE races (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  challenger_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  opponent_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'active', 'declined', 'expired', 'finished', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  ends_at timestamptz,
  resolved_at timestamptz,
  challenger_xp integer,
  opponent_xp integer,
  winner_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  CHECK (challenger_id <> opponent_id),
  CHECK ((state = 'active') <= (accepted_at IS NOT NULL AND ends_at IS NOT NULL))
);
-- One open race per pair, whoever started it.
CREATE UNIQUE INDEX races_open_pair ON races (LEAST(challenger_id, opponent_id), GREATEST(challenger_id, opponent_id)) WHERE state IN ('pending', 'active');
CREATE INDEX races_family_state ON races (family_id, state);
CREATE INDEX races_challenger ON races (challenger_id, created_at);
CREATE INDEX races_opponent ON races (opponent_id);
