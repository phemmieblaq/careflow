-- CAREFLOW  |  PostgreSQL schema  |  Fresh installation
-- Each table appears once, followed by its indexes. No application data is included.
--
-- 01  wards                 Ward directory
-- 02  users                 Identity, role and ward assignment
-- 03  sessions              Sign-in sessions
-- 04  admin_invitations     Administrator invitations
-- 05  admin_access_log      Administrator access history
-- 06  patients              Patient and bed assignments
-- 07  patient_obs           Observations
-- 08  escalations           Current case status
-- 09  escalation_events     Case history
-- 10  handover_notes        Staff communication
--
-- 11  password_reset_tokens    One-time recovery links
-- 12  account_security_events  Password and session history
--
-- Relationships (parent -> child)
-- wards -> users, patients
-- users -> sessions, admin_invitations, admin_access_log
-- patients -> patient_obs, escalations, handover_notes
-- escalations -> escalation_events
-- The REFERENCES clauses identify the staff involved in each record.
--
-- Run this file against an empty database. Existing installations use migrations/.

BEGIN;

-- 01  wards
-- Ward names are unique even when the case or surrounding spaces differ.

CREATE TABLE IF NOT EXISTS wards (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name                 varchar(100) NOT NULL UNIQUE,
    is_active            boolean NOT NULL DEFAULT true,
    created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ward_names
    ON wards (lower(trim(name)));

-- 02  users
-- New accounts start inactive. A ward can be assigned during approval.

CREATE TABLE IF NOT EXISTS users (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name           varchar(100) NOT NULL,
    last_name            varchar(100) NOT NULL,
    email                varchar(100) NOT NULL UNIQUE,
    password_hash        text NOT NULL,
    role                 varchar(30) NOT NULL
        CHECK (role IN ('hca', 'nurse', 'admin', 'super_admin')),
    is_active            boolean NOT NULL DEFAULT false,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    ward_id              uuid REFERENCES wards(id),
    preferences          jsonb NOT NULL DEFAULT '{}'::jsonb,
    feed_seen_at         timestamptz
);

-- 03  sessions
-- Each session belongs to one user. Only the token hash is stored.

CREATE TABLE IF NOT EXISTS sessions (
    token_hash           text PRIMARY KEY,
    user_id              uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at           timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user
    ON sessions (user_id);

-- 04  admin_invitations
-- Only one unaccepted, unrevoked invitation can exist per email.

CREATE TABLE IF NOT EXISTS admin_invitations (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email                varchar(100) NOT NULL,
    token_hash           text NOT NULL UNIQUE,
    invited_by           uuid NOT NULL REFERENCES users(id),
    expires_at           timestamptz NOT NULL,
    accepted_at          timestamptz,
    revoked_at           timestamptz,
    CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS pending_admin_invite
    ON admin_invitations (email)
    WHERE accepted_at IS NULL AND revoked_at IS NULL;

-- 05  admin_access_log
-- The initial_owner index permits only one bootstrap entry.

CREATE TABLE IF NOT EXISTS admin_access_log (
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id             uuid NOT NULL REFERENCES users(id),
    action               text NOT NULL
        CHECK (action IN ('bootstrap', 'invite', 'revoke', 'accept', 'enable', 'disable')),
    target_email         varchar(100) NOT NULL,
    created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS initial_owner
    ON admin_access_log (action)
    WHERE action = 'bootstrap';

-- 06  patients
-- Codes begin at PT-1001. Active patients cannot share an assigned bed in one ward.

CREATE SEQUENCE IF NOT EXISTS patient_code_seq
    START WITH 1001 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS patients (
    patient_id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_code         varchar(30) NOT NULL UNIQUE
        DEFAULT ('PT-' || nextval('patient_code_seq')::text),
    first_name           varchar(100) NOT NULL,
    last_name            varchar(100) NOT NULL,
    ward_id              uuid NOT NULL REFERENCES wards(id),
    status               varchar(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'discharged', 'archived')),
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    bed                  varchar(32) CHECK (length(trim(bed)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS active_beds
    ON patients (ward_id, lower(trim(bed)))
    WHERE status = 'active';

-- 07  patient_obs
-- One reading per patient per UTC minute. A missing score is stored as NULL.

CREATE TABLE IF NOT EXISTS patient_obs (
    obs_id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id           uuid NOT NULL REFERENCES patients(patient_id),
    recorded_by          uuid NOT NULL REFERENCES users(id),
    respiratory_rate     smallint NOT NULL
        CHECK (respiratory_rate BETWEEN 0 AND 100),
    spo2                 smallint NOT NULL
        CHECK (spo2 BETWEEN 0 AND 100),
    supplemental_oxygen  boolean NOT NULL,
    systolic_bp          smallint NOT NULL
        CHECK (systolic_bp BETWEEN 0 AND 300),
    pulse                smallint NOT NULL
        CHECK (pulse BETWEEN 0 AND 300),
    temperature          numeric(4, 1) NOT NULL
        CHECK (temperature BETWEEN 25.0 AND 45.0),
    consciousness        varchar(20) NOT NULL
        CHECK (
            consciousness IN (
                'alert',
                'new_confusion',
                'voice',
                'pain',
                'unresponsive'
            )
        ),
    news2_score          smallint
        CHECK (news2_score BETWEEN 0 AND 20),
    news2_version        varchar(30),
    observed_at          timestamptz NOT NULL,
    created_at           timestamptz NOT NULL DEFAULT now(),
    news2                jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS observation_minute
    ON patient_obs (patient_id, date_trunc('minute', observed_at AT TIME ZONE 'UTC'));

CREATE INDEX IF NOT EXISTS observation_history
    ON patient_obs (patient_id, observed_at DESC);

-- 08  escalations
-- A patient can have one open case. The observation link is optional.

CREATE TABLE IF NOT EXISTS escalations (
    escalation_id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    obs_id               uuid REFERENCES patient_obs(obs_id),
    status               varchar(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'acknowledged',
            'in_review',
            'closed'
        )),
    priority             varchar(20)
        CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    acknowledged_by      uuid REFERENCES users(id),
    acknowledged_at      timestamptz,
    closed_by            uuid REFERENCES users(id),
    closed_at            timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    patient_id           uuid NOT NULL REFERENCES patients(patient_id),
    reason               text,
    raised_by            uuid REFERENCES users(id),

    CONSTRAINT acknowledgment_fields_together
        CHECK (
            (acknowledged_by IS NULL AND acknowledged_at IS NULL)
            OR
            (acknowledged_by IS NOT NULL AND acknowledged_at IS NOT NULL)
        ),

    CONSTRAINT closure_fields_together
        CHECK (
            (closed_by IS NULL AND closed_at IS NULL)
            OR
            (closed_by IS NOT NULL AND closed_at IS NOT NULL)
        ),

    CONSTRAINT closed_requires_closure
        CHECK (
            status <> 'closed'
            OR
            (closed_by IS NOT NULL AND closed_at IS NOT NULL)
        )
);

CREATE UNIQUE INDEX IF NOT EXISTS open_case
    ON escalations (patient_id)
    WHERE status <> 'closed';

-- 09  escalation_events
-- Each row records who moved a case to a stage and when.

CREATE TABLE IF NOT EXISTS escalation_events (
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    escalation_id        uuid NOT NULL REFERENCES escalations(escalation_id),
    actor_id             uuid NOT NULL REFERENCES users(id),
    stage                text NOT NULL
        CHECK (stage IN ('pending', 'acknowledged', 'in_review', 'closed')),
    note                 text NOT NULL CHECK (length(trim(note)) > 0),
    created_at           timestamptz NOT NULL DEFAULT now(),
    observation_id       uuid REFERENCES patient_obs(obs_id),
    trigger_level        varchar(20)
);

-- 10  handover_notes
-- created_by identifies the sender. reviewed_at records recipient review.

CREATE TABLE IF NOT EXISTS handover_notes (
    handover_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id           uuid NOT NULL REFERENCES patients(patient_id),
    created_by           uuid NOT NULL REFERENCES users(id),
    note                 text NOT NULL
        CHECK (length(trim(note)) > 0),
    priority             varchar(20) NOT NULL DEFAULT 'normal'
        CHECK (priority IN ('normal', 'urgent')),
    shift                varchar(20)
        CHECK (shift IN ('morning', 'afternoon', 'night')),
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    recipient_id         uuid REFERENCES users(id),
    reviewed_at          timestamptz,
    drafted              boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS inbox
    ON handover_notes (recipient_id, created_at DESC);


-- 11  password_reset_tokens
-- Only the digest is stored. A completed reset invalidates every outstanding code.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash           text NOT NULL UNIQUE,
    created_at           timestamptz NOT NULL DEFAULT now(),
    expires_at           timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
    used_at              timestamptz,
    invalidated_at       timestamptz
);

CREATE INDEX IF NOT EXISTS resets_by_account
    ON password_reset_tokens (user_id, created_at DESC);

-- 12  account_security_events
-- No passwords, session identifiers or recovery codes belong in the audit trail.
CREATE TABLE IF NOT EXISTS account_security_events (
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id              uuid NOT NULL REFERENCES users(id),
    actor_id             uuid REFERENCES users(id),
    action               text NOT NULL CHECK (action IN (
        'reset_requested', 'assisted_reset', 'password_reset', 'password_changed',
        'sessions_revoked', 'delivery_failed'
    )),
    created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS security_history
    ON account_security_events (user_id, created_at DESC);



CREATE TABLE IF NOT EXISTS admin_factors (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    encrypted_secret text NOT NULL,
    enrolled boolean NOT NULL DEFAULT false,
    last_step bigint NOT NULL DEFAULT -1,
    backups text[] NOT NULL DEFAULT '{}',
    challenge_hash text UNIQUE,
    challenge_until timestamptz,
    failures integer NOT NULL DEFAULT 0,
    locked_until timestamptz
);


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
CREATE INDEX IF NOT EXISTS clinical_history ON escalation_events(escalation_id,id);
CREATE TABLE IF NOT EXISTS clinical_updates (
 ward_id uuid PRIMARY KEY REFERENCES wards(id),
 revision bigint NOT NULL DEFAULT 1
);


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
