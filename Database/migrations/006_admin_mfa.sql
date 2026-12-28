BEGIN;
-- Only sign out privileged accounts on the first upgrade.
DO $$ BEGIN
 IF to_regclass('admin_factors') IS NULL THEN
    DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role IN ('admin','super_admin'));
 END IF;
END $$;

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
COMMIT;
