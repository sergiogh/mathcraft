-- Refuerzo: skills the guardian wants practised harder for one student (e.g. from corrected school exams).
CREATE TABLE profile_focus (
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  skill_id text NOT NULL REFERENCES skills(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, skill_id)
);
