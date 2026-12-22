ALTER TABLE sessions DROP CONSTRAINT sessions_state_check;
ALTER TABLE sessions ADD CONSTRAINT sessions_state_check CHECK (state IN ('new', 'in_progress', 'paused', 'completed', 'expired', 'abandoned'));
ALTER TABLE sessions DROP CONSTRAINT sessions_mode_check;
ALTER TABLE sessions ADD CONSTRAINT sessions_mode_check CHECK (mode IN ('mission', 'practice', 'review', 'retry', 'sprint', 'exam', 'diagnostic', 'assignment'));
