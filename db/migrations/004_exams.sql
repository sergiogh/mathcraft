ALTER TABLE session_items ADD COLUMN flagged boolean NOT NULL DEFAULT false;
ALTER TABLE exam_results ADD COLUMN blueprint_id text NOT NULL DEFAULT '';
ALTER TABLE exam_results ADD COLUMN attempt_index integer NOT NULL DEFAULT 1;
ALTER TABLE exam_results ADD COLUMN profile_id uuid REFERENCES profiles(id) ON DELETE CASCADE;
CREATE INDEX exam_results_profile ON exam_results(profile_id, blueprint_id);
ALTER TABLE assignments ADD COLUMN source text NOT NULL DEFAULT 'guardian';
