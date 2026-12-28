#!/bin/sh
# Run from the repository root. Only remove a schema created by this invocation.
set -eu
schema="cf_check_$(date +%s)$$"
sql() {
  docker compose exec -T db sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
}
upgrade="${schema}2"
echo "BEGIN; CREATE SCHEMA $schema; CREATE SCHEMA $upgrade; COMMIT;" | sql
cleanup() {
  echo "SET client_min_messages=warning; DROP SCHEMA $schema, $upgrade CASCADE;" | sql
}
trap cleanup EXIT
{
  echo "SET search_path TO $schema; SET client_min_messages=warning;"
  cat Database/careflow_schema.sql Database/careflow_schema.sql
  cat Database/seeds/demo_data.sql Database/seeds/demo_data.sql
  cat <<'SQL'
DO $$ BEGIN
  IF (SELECT count(*) FROM patients) <> 3 OR (SELECT count(*) FROM wards) <> 2 THEN
    RAISE EXCEPTION 'Unexpected demo seed counts';
  END IF;
END $$;
SQL
  echo "SET search_path TO $upgrade;"
  cat Database/migrations/001_initial_schema.sql
  echo "INSERT INTO wards(name) VALUES ('Legacy');"
  echo "INSERT INTO patients(first_name,last_name,ward_id) SELECT 'Test','Legacy',id FROM wards;"
  cat Database/migrations/002_backend_updates.sql Database/migrations/002_backend_updates.sql
  cat Database/migrations/003_account_preferences.sql Database/migrations/003_account_preferences.sql
  cat Database/migrations/004_admin_roles.sql Database/migrations/004_admin_roles.sql
  cat Database/migrations/005_password_recovery.sql Database/migrations/005_password_recovery.sql
  cat Database/migrations/006_admin_mfa.sql Database/migrations/006_admin_mfa.sql
  cat Database/migrations/007_shifts.sql Database/migrations/007_shifts.sql
  cat Database/migrations/008_news2.sql Database/migrations/008_news2.sql
  cat Database/migrations/009_handover_drafts.sql Database/migrations/009_handover_drafts.sql
  cat <<'SQL'
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM patients WHERE last_name='Legacy') THEN
    RAISE EXCEPTION 'Upgrade lost the legacy patient';
  END IF;
END $$;
SQL
} | sql

# Compare PostgreSQL's schema exports after normalising the temporary names.
dump() {
  docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --schema-only --no-owner --no-privileges --restrict-key=CareFlowTest -n "$1"' sh "$1"
}
fresh_dump=$(dump "$schema")
upgrade_dump=$(dump "$upgrade")
if [ "$(echo "$fresh_dump" | sed "s/$schema/temp_schema/g")" != "$(echo "$upgrade_dump" | sed "s/$upgrade/temp_schema/g")" ]; then
  echo "Fresh schema and migrations differ" >&2
  exit 1
fi
echo "Fresh schema and migrations match"
docker compose exec -T -e SMTP_HOST= -e PGOPTIONS="--search_path=$schema" backend node --import tsx --test tests/news2.mjs tests/email.mjs tests/workflow.mjs
