-- MathQuest initial schema. All profile-owned rows cascade from profiles; profiles cascade from families.
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timezone text NOT NULL DEFAULT 'Europe/Madrid',
  ranking_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  alias text NOT NULL CHECK (char_length(alias) BETWEEN 1 AND 24),
  avatar_id text NOT NULL DEFAULT 'compass',
  preferences_json jsonb NOT NULL DEFAULT '{}',
  timezone text NOT NULL DEFAULT 'Europe/Madrid',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX profiles_family ON profiles(family_id);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL UNIQUE CHECK (char_length(email) <= 254),
  password_hash text,
  role text NOT NULL CHECK (role IN ('guardian', 'student')),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  profile_id uuid UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  disabled_at timestamptz,
  CHECK ((role = 'student') = (profile_id IS NOT NULL))
);
CREATE INDEX users_family ON users(family_id);

CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  user_agent text
);
CREATE INDEX auth_sessions_user ON auth_sessions(user_id);

CREATE TABLE setup_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('setup', 'reset')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX setup_tokens_user ON setup_tokens(user_id);

CREATE TABLE rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE skills (
  id text PRIMARY KEY,
  unit_id text NOT NULL,
  name text NOT NULL,
  prerequisites text[] NOT NULL DEFAULT '{}',
  enabled_default boolean NOT NULL DEFAULT true,
  content_version integer NOT NULL,
  position integer NOT NULL
);

CREATE TABLE profile_settings (
  profile_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  session_minutes integer NOT NULL DEFAULT 20 CHECK (session_minutes IN (10, 15, 20, 25, 30)),
  timer_pref text NOT NULL DEFAULT 'calm' CHECK (timer_pref IN ('off', 'calm', 'visible')),
  enabled_units text[] NOT NULL DEFAULT '{}',
  enabled_extensions text[] NOT NULL DEFAULT '{}',
  sharing_opt_in boolean NOT NULL DEFAULT false,
  leaderboard_opt_in boolean NOT NULL DEFAULT true,
  timezone text NOT NULL DEFAULT 'Europe/Madrid',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE skill_state (
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  skill_id text NOT NULL REFERENCES skills(id),
  active_level smallint NOT NULL DEFAULT 1 CHECK (active_level BETWEEN 1 AND 4),
  mastery_cached numeric(5, 2) NOT NULL DEFAULT 50,
  independent_n integer NOT NULL DEFAULT 0,
  stage smallint NOT NULL DEFAULT 0,
  due_at timestamptz,
  last_review_date date,
  status text NOT NULL DEFAULT 'new',
  state_json jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, skill_id)
);
CREATE INDEX skill_state_due ON skill_state(profile_id, due_at);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('mission', 'practice', 'review', 'sprint', 'exam', 'diagnostic', 'assignment')),
  state text NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'in_progress', 'completed', 'expired', 'abandoned')),
  local_date date NOT NULL,
  timezone_snapshot text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  target_count integer NOT NULL DEFAULT 0,
  active_ms bigint NOT NULL DEFAULT 0,
  config_json jsonb NOT NULL DEFAULT '{}',
  deadline_at timestamptz,
  challenge_id text,
  challenge_version integer
);
CREATE INDEX sessions_profile_date ON sessions(profile_id, local_date);
CREATE UNIQUE INDEX sessions_one_open_sprint ON sessions(profile_id) WHERE mode = 'sprint' AND state IN ('new', 'in_progress');

CREATE TABLE exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  family_key text NOT NULL,
  template_key text NOT NULL,
  template_id text NOT NULL,
  content_version integer NOT NULL,
  seed text NOT NULL,
  fingerprint text NOT NULL,
  public_json jsonb NOT NULL,
  private_json jsonb NOT NULL,
  primary_skill_id text NOT NULL REFERENCES skills(id),
  difficulty smallint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exercises_profile_fp ON exercises(profile_id, fingerprint);

CREATE TABLE session_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  position integer NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'answered', 'correct', 'wrong', 'skipped', 'saved')),
  max_points text NOT NULL DEFAULT '1',
  kind text NOT NULL DEFAULT 'new',
  slot_json jsonb NOT NULL DEFAULT '{}',
  UNIQUE (session_id, position)
);
CREATE INDEX session_items_exercise ON session_items(exercise_id);

CREATE TABLE attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_item_id uuid NOT NULL REFERENCES session_items(id) ON DELETE CASCADE,
  attempt_no integer NOT NULL,
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 8 AND 64),
  input_json jsonb NOT NULL,
  is_correct boolean NOT NULL,
  partial_points text NOT NULL DEFAULT '0',
  hint_count integer NOT NULL DEFAULT 0,
  independent boolean NOT NULL,
  error_tags text[] NOT NULL DEFAULT '{}',
  active_ms integer NOT NULL DEFAULT 0,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  grading_version integer NOT NULL,
  result_json jsonb NOT NULL DEFAULT '{}',
  UNIQUE (session_item_id, attempt_no),
  UNIQUE (profile_id, idempotency_key)
);
CREATE INDEX attempts_profile_time ON attempts(profile_id, submitted_at);
CREATE INDEX attempts_item ON attempts(session_item_id);

CREATE TABLE hint_events (
  session_item_id uuid NOT NULL REFERENCES session_items(id) ON DELETE CASCADE,
  sequence integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_item_id, sequence)
);

CREATE TABLE xp_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  source_id text NOT NULL,
  points integer NOT NULL,
  ranking_points integer NOT NULL DEFAULT 0,
  local_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_id, event_type, source_id)
);
CREATE INDEX xp_events_profile_date ON xp_events(profile_id, local_date);

CREATE TABLE daily_activity (
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  local_date date NOT NULL,
  completed_missions integer NOT NULL DEFAULT 0,
  gradable_count integer NOT NULL DEFAULT 0,
  xp integer NOT NULL DEFAULT 0,
  active_ms bigint NOT NULL DEFAULT 0,
  streak_credit boolean NOT NULL DEFAULT false,
  freeze_used boolean NOT NULL DEFAULT false,
  PRIMARY KEY (profile_id, local_date)
);

CREATE TABLE challenge_definitions (
  id text NOT NULL,
  version integer NOT NULL,
  type text NOT NULL,
  scope_json jsonb NOT NULL,
  duration_seconds integer NOT NULL,
  scoring_version integer NOT NULL,
  PRIMARY KEY (id, version)
);

CREATE TABLE personal_bests (
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  challenge_id text NOT NULL,
  challenge_version integer NOT NULL,
  duration integer NOT NULL,
  score integer NOT NULL,
  correct_count integer NOT NULL,
  wrong_count integer NOT NULL,
  session_id uuid REFERENCES sessions(id) ON DELETE SET NULL,
  achieved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, challenge_id, challenge_version, duration)
);
CREATE INDEX personal_bests_challenge ON personal_bests(challenge_id, challenge_version, duration);

CREATE TABLE badges (
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  badge_code text NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  source_id text,
  PRIMARY KEY (profile_id, badge_code)
);

CREATE TABLE assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guardian_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  scope_json jsonb NOT NULL,
  due_date date,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'done', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assignments_profile ON assignments(profile_id);

CREATE TABLE exam_results (
  session_id uuid PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  raw_points text NOT NULL,
  max_points text NOT NULL,
  rubric_json jsonb NOT NULL,
  status text NOT NULL,
  graded_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL
);

CREATE TABLE exam_answers (
  session_item_id uuid NOT NULL REFERENCES session_items(id) ON DELETE CASCADE,
  part_id text NOT NULL,
  revision integer NOT NULL,
  input_json jsonb NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  late boolean NOT NULL DEFAULT false,
  PRIMARY KEY (session_item_id, part_id)
);

CREATE TABLE guardian_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  guardian_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE diagnostic_baselines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  actor_id uuid,
  action text NOT NULL,
  resource_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_events_family ON audit_events(family_id, created_at);
