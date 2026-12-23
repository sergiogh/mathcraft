-- Every unit is enabled for every student (empty list = all units); the guardian can still narrow it in settings.
UPDATE profile_settings SET enabled_units = '{}' WHERE cardinality(enabled_units) > 0;
-- The practice set created after an exam is titled in Spanish, like the rest of the student's screens.
UPDATE assignments SET scope_json = jsonb_set(scope_json, '{label}', '"Práctica después del examen"')
WHERE source = 'exam' AND scope_json->>'label' = 'Practice after your exam';
