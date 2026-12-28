BEGIN;
-- Never infer scales or calculate scores retrospectively for legacy readings.
ALTER TABLE patient_obs ADD COLUMN IF NOT EXISTS news2 jsonb;
ALTER TABLE escalation_events DROP CONSTRAINT IF EXISTS escalation_events_escalation_id_stage_key;
ALTER TABLE escalation_events ADD COLUMN IF NOT EXISTS observation_id uuid REFERENCES patient_obs(obs_id);
ALTER TABLE escalation_events ADD COLUMN IF NOT EXISTS trigger_level varchar(20);
CREATE INDEX IF NOT EXISTS clinical_history ON escalation_events(escalation_id,id);
CREATE TABLE IF NOT EXISTS clinical_updates (
 ward_id uuid PRIMARY KEY REFERENCES wards(id),
 revision bigint NOT NULL DEFAULT 1
);
COMMIT;
