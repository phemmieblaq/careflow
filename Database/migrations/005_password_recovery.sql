BEGIN;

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

COMMIT;
