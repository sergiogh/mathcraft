-- "Cálculo rápido" (unit ARI). An empty enabled_units list already means "all units".
-- Profiles that stored an explicit list would never see the new unit, so add it once to those lists.
UPDATE profile_settings
SET enabled_units = array_append(enabled_units, 'ARI')
WHERE cardinality(enabled_units) > 0 AND NOT ('ARI' = ANY (enabled_units));
