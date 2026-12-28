# CareFlow database

The snapshot includes staff preferences and the notification read timestamp.

| Situation | Script |
| --- | --- |
| Empty database | Run careflow_schema.sql once for the complete current structure |
| Original six-table database | Back up the database and apply migrations 002 through 009 in order |
| Database already at 002 | Run migrations 003 through 009 |
| Database already at 003 | Run migrations 004 through 009 |
| Database already at 004 | Run migrations 005 through 009 |
| Database already at 005 | Run migrations 006 through 009 |
| Database already at 006 | Run migrations 007 through 009 |
| Database already at 007 | Run migrations 008 and 009 |
| Database already at 008 | Run migrations/009_handover_drafts.sql |
| Rebuild from history in an empty database | Run migrations/001_initial_schema.sql then migrations 002 through 009 |
| Optional local examples | Run seeds/demo_data.sql after setup |

The snapshot and migration chain are alternative installation paths. CREATE TABLE IF NOT EXISTS skips an existing table, so it cannot add missing columns. Use numbered migrations for upgrades.

## Docker commands

From the project root, start PostgreSQL and define this shell function for the current terminal.

```sh
docker compose up -d db
careflow_sql() {
  docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$1"
}
```

For an empty database run `careflow_sql Database/careflow_schema.sql`.

For an original six-table database run `careflow_sql Database/migrations/002_backend_updates.sql` then `careflow_sql Database/migrations/003_account_preferences.sql`, `careflow_sql Database/migrations/004_admin_roles.sql` and `careflow_sql Database/migrations/005_password_recovery.sql` followed by `careflow_sql Database/migrations/006_admin_mfa.sql` and `careflow_sql Database/migrations/007_shifts.sql` and `careflow_sql Database/migrations/008_news2.sql` and `careflow_sql Database/migrations/009_handover_drafts.sql`. The transaction backfills case patient IDs from observations. It leaves missing staff wards and patient beds unassigned. Conflicting ward names, occupied beds, observation minutes or open cases can block the unique indexes. Review conflicting records before retrying.

For optional fixtures in a development database run `careflow_sql Database/seeds/demo_data.sql`. It adds two fictional wards and three patients, skips conflicts and creates no credentials. The frontend browser demo has its own independent seed.

## Future changes

Keep applied migration files unchanged. Add the next numbered migration under migrations and update the complete table definitions in careflow_schema.sql. Include the new migration in backend/tests/run.sh. Migrations are applied manually in order.

With Docker services running, use `sh backend/tests/run.sh` from the project root. The test creates temporary PostgreSQL schemas, compares fresh and upgraded definitions, checks seed repeatability and legacy patient preservation, runs the API workflow and cleans up.

## Five-ward development staff

For local development only, ward_staff.mjs normalises the original five ward names and adds one active HCA and one active nurse per ward. It skips existing emails. Run from the repository root with the backend container running. This is independent of demo_data.sql, which adds two extra example wards.

```sh
file=$(mktemp /private/tmp/careflow-logins.XXXXXXXX)
docker compose exec -T backend node --import tsx --input-type=module < Database/seeds/ward_staff.mjs > "$file"
echo "$file"
```

Only newly created accounts appear in the temporary file. Store their passwords securely before removing the file. Rerunning the script cannot recover passwords.

## Privileged access

Migration 004 adds the super_admin role, admin_invitations and admin_access_log. It creates no accounts. Follow the [one-time owner setup](../backend/README.md#first-super-admin).

Migration 005 adds password_reset_tokens and account_security_events. Password changes revoke outstanding codes and sessions in the same transaction.

Migration 006 stores encrypted administrator authenticators and ends existing admin sessions on first upgrade. Configure CAREFLOW_MFA_KEY as described in the [backend guide](../backend/README.md#administrator-sign-in).

Migration 007 adds shifts, patient_assignments, care_tasks and task_events. No active shift is created automatically.

Migration 008 adds a versioned NEWS2 breakdown to each newly scored observation, supports repeated escalation stages and adds ward notification revisions. Historical readings retain their original scores or nulls. Do not backfill a guessed SpO₂ scale.

Migration 009 stores one private handover draft per author, ward and patient. Sending a draft removes it in the same transaction that inserts the delivered note.
