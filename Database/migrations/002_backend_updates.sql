BEGIN;

-- Existing users and patients retain their identities. Assign missing wards/beds manually.
ALTER TABLE users ADD COLUMN IF NOT EXISTS ward_id uuid REFERENCES wards(id);
ALTER TABLE users ALTER COLUMN is_active SET DEFAULT false;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS bed varchar(32) CHECK (length(trim(bed)) > 0);
CREATE UNIQUE INDEX IF NOT EXISTS active_beds ON patients (ward_id, lower(trim(bed)))
  WHERE status = 'active';
CREATE UNIQUE INDEX IF NOT EXISTS ward_names ON wards (lower(trim(name)));

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

-- Manual readings have no computed score.
ALTER TABLE patient_obs ALTER COLUMN news2_score DROP NOT NULL,
  ALTER COLUMN news2_version DROP NOT NULL, ALTER COLUMN news2_version DROP DEFAULT;
CREATE UNIQUE INDEX IF NOT EXISTS observation_minute ON patient_obs
  (patient_id, date_trunc('minute', observed_at AT TIME ZONE 'UTC'));
CREATE INDEX IF NOT EXISTS observation_history ON patient_obs(patient_id, observed_at DESC);

-- A concern can be raised without a measurement.
ALTER TABLE escalations ADD COLUMN IF NOT EXISTS patient_id uuid REFERENCES patients(patient_id),
  ADD COLUMN IF NOT EXISTS reason text,
  ADD COLUMN IF NOT EXISTS raised_by uuid REFERENCES users(id),
  ALTER COLUMN obs_id DROP NOT NULL, ALTER COLUMN priority DROP NOT NULL;
UPDATE escalations e SET patient_id=o.patient_id FROM patient_obs o
  WHERE e.obs_id=o.obs_id AND e.patient_id IS NULL;
ALTER TABLE escalations ALTER COLUMN patient_id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS open_case ON escalations(patient_id) WHERE status <> 'closed';
CREATE TABLE IF NOT EXISTS escalation_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  escalation_id uuid NOT NULL REFERENCES escalations(escalation_id),
  actor_id uuid NOT NULL REFERENCES users(id),
  stage text NOT NULL CHECK(stage IN ('pending','acknowledged','in_review','closed')),
  note text NOT NULL CHECK(length(trim(note)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(escalation_id,stage)
);

ALTER TABLE handover_notes ADD COLUMN IF NOT EXISTS recipient_id uuid REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS drafted boolean NOT NULL DEFAULT false,
  ALTER COLUMN shift DROP NOT NULL;
CREATE INDEX IF NOT EXISTS inbox ON handover_notes(recipient_id, created_at DESC);
COMMIT;
