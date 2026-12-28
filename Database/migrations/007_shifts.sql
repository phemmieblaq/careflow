BEGIN;

CREATE TABLE IF NOT EXISTS shifts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ward_id uuid NOT NULL REFERENCES wards(id),
 label varchar(60) NOT NULL,
 started_by uuid NOT NULL REFERENCES users(id),
 started_at timestamptz NOT NULL DEFAULT now(),
 ended_at timestamptz,
 ended_by uuid REFERENCES users(id),
 revision integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS active_ward_shift ON shifts(ward_id) WHERE ended_at IS NULL;

CREATE TABLE IF NOT EXISTS patient_assignments (
 shift_id uuid NOT NULL REFERENCES shifts(id),
 patient_id uuid NOT NULL REFERENCES patients(patient_id),
 hca_id uuid NOT NULL REFERENCES users(id),
 assigned_by uuid NOT NULL REFERENCES users(id),
 assigned_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(shift_id,patient_id)
);

CREATE TABLE IF NOT EXISTS care_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 shift_id uuid NOT NULL REFERENCES shifts(id),
 patient_id uuid NOT NULL REFERENCES patients(patient_id),
 hca_id uuid NOT NULL REFERENCES users(id),
 created_by uuid NOT NULL REFERENCES users(id),
 title varchar(180) NOT NULL,
 priority text NOT NULL CHECK(priority IN ('Routine','High')),
 due_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Completed','Reviewed')),
 completed_by uuid REFERENCES users(id),
 reviewed_by uuid REFERENCES users(id),
 FOREIGN KEY(shift_id,patient_id) REFERENCES patient_assignments(shift_id,patient_id)
);

-- The same event log powers the notification feed and task history.
CREATE TABLE IF NOT EXISTS task_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 shift_id uuid NOT NULL REFERENCES shifts(id),
 task_id uuid REFERENCES care_tasks(id),
 patient_id uuid REFERENCES patients(patient_id),
 actor_id uuid NOT NULL REFERENCES users(id),
 recipient_id uuid REFERENCES users(id),
 action text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS shift_history ON task_events(shift_id,id DESC);
COMMIT;
