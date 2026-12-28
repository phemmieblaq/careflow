BEGIN;

-- Unsent notes belong only to their author in the originating ward.
CREATE TABLE IF NOT EXISTS handover_drafts (
    author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ward_id uuid NOT NULL REFERENCES wards(id),
    patient_id uuid NOT NULL REFERENCES patients(patient_id),
    revision uuid NOT NULL DEFAULT gen_random_uuid(),
    note text NOT NULL CHECK (length(trim(note)) BETWEEN 1 AND 8000),
    source uuid REFERENCES patient_obs(obs_id),
    event_id bigint REFERENCES escalation_events(id),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (author_id, ward_id, patient_id)
);

COMMIT;
