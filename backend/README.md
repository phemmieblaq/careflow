# CareFlow API

Start in src/app.ts. It lists the public endpoints and then installs the session check before all private routes. src/index.ts only opens the HTTP port. Express handlers receive the request and send the response. PostgreSQL supplies the stored data.

| File inside src | Responsibility |
| --- | --- |
| config/db.ts | Shared PostgreSQL connection pool |
| signup.ts | Existing registration and password hashing |
| auth/session.ts | Password verification, eight-hour bearer sessions and user lookup |
| admin/routes.ts | Ward directory, account approval and patient assignment |
| ward/routes.ts | Ward snapshot, observations and handovers |
| ward/cases.ts | Opening a case and progressing its stage |
| shared/http.ts | Input checks, transaction rollback and error responses |

## Local setup

Run from the project root with the existing Compose environment. The schema command below is for a fresh database. For existing installations, follow the [database upgrade guide](../Database/README.md).

```sh
docker compose up -d
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < Database/careflow_schema.sql
curl http://localhost:4000/api/db-health
docker compose exec -T backend npm run build
sh backend/tests/run.sh
```

The workflow test uses synthetic records in a temporary schema. It checks repeat installation, role and ward isolation, signup, sessions, conflicting beds, duplicate measurements, rollback, case stages, handovers and logout.

## First Super Admin

Use the trusted local Docker terminal from the repository root. Apply database migration 004 first on existing installations. Choose an authorised operator with a verified work email that is not registered yet. Keep credentials private.

```sh
docker compose exec backend npm run create:superadmin
```

Enter the first and last names, work email and a unique password of 15–128 characters. Password entry is hidden. Confirm the password and wait for the success message. Sign in at http://localhost:3000/login to reach /super-admin. The command runs once per database. A database lock serialises setup and the access log records the initial grant. There is no public bootstrap endpoint or default password. Keep a secure recovery plan for the owner account.

## Managing administrators

1. From /super-admin, enter an independently verified email for a new administrator. This role has organisation-wide directory access. Each staff member needs a separate identity.
2. Copy the activation URL and one-time code. Send them privately to the verified recipient through a trusted channel. The server stores a hash. The code expires in 24 hours. Revoke and reissue if it is lost. The same invitation also goes to the configured mail service. Local development captures it in Mailpit. A localhost link only works on the machine running CareFlow.
3. The recipient opens /accept-invite, enters the invited email, name, code and new password, then signs in at /login. This creates an ordinary Admin. It cannot create another Super Admin.
4. Disable or re-enable regular administrators on /super-admin. Disabling removes their sessions. Recent access history lists the latest 30 grants, invitations, acceptances and status changes.
5. Open Ward administration to manage wards, patients, HCA and nurse requests. Clinical observations and case review remain restricted to clinical accounts.

The management API lives under /api/super-admin. POST /api/admin-invitation redeems a code. Use only for development until controls including MFA, verified delivery, privileged reauthentication and production monitoring are in place.

## API map

Base URL is http://localhost:4000/api. Send JSON bodies. GET /health and /db-health are public. POST /signup takes first, last, email, role and password. POST /login takes email and password and returns token and expiresAt. Send Authorization with value Bearer followed by a space and the token on all subsequent requests. GET /me returns the current actor. POST /logout revokes that session.

| Admin endpoint | Input |
| --- | --- |
| GET /admin/directory | Wards, staff including inactive requests, and patients |
| POST /admin/wards or PATCH /admin/wards/:id | name |
| PATCH /admin/staff/:id | wardId, role (hca or nurse), active (boolean). Verify role before approval. Existing sessions are revoked. |
| POST /admin/patients | first, last, wardId, bed |
| PATCH /admin/patients/:code | Same fields plus status (active or discharged) |

| Ward endpoint | Input |
| --- | --- |
| GET /ward | Assigned patients, eligible staff, observations, cases with events and personal handovers |
| POST /ward/patients/:code/observations | at (epoch milliseconds), values in frontend order, oxygen, consciousness, optional flag |
| POST /ward/patients/:code/cases | reason |
| POST /ward/cases/:id/events | stage and note. Nurse only, in order from pending through acknowledged, in_review and closed |
| POST /ward/patients/:code/handovers | recipientId, note, optional drafted boolean |
| POST /ward/handovers/:id/review | Recipient only |

Use patient_code such as PT-1001 in :code and UUIDs in :id. Example synthetic observation body, replacing at with a recent unused timestamp before testing.

```json
{"at":1760000000000,"values":[12,96,120,70,37],"oxygen":"No","consciousness":"Alert","flag":true}
```

The values array follows respiratory rate, SpO₂, systolic pressure, pulse and temperature. The server leaves manual scores empty. An observation and its requested escalation commit together. A duplicate observation minute or a second open case returns 409 and rolls back both writes. Invalid input returns 400, missing session 401, insufficient role 403 and unavailable records 404.

## Signed-in workspace

Next.js reads the HTTP-only session cookie and requests the signed-in identity from GET /api/me. Missing or expired sessions go to login. The backend checks the current role, active status and assigned ward on each request. Staff access edits revoke existing sessions.

HCA and nurse pages consume GET /api/ward. Only nurses can progress cases. Administrators use GET /api/admin/directory and the corresponding write endpoints. Staff register through signup before an administrator assigns a ward and activates the account. PATCH /api/me/preferences accepts a partial options object or a seen flag for notification read status.

Run `cd frontend && npm run test:ui` from the repository root with the Compose stack running, host Chrome installed and port 3311 available. The test creates an isolated schema and temporary services with HCA, nurse and administrator fixtures.

The current snapshot loads full ward history. Add pagination, audit controls, login rate limits, deployment hardening and clinical validation before any real patient use.

## Password recovery and email

Apply Database/migrations/005_password_recovery.sql to installations at version 004, then apply Database/migrations/006_admin_mfa.sql. New installations use the complete snapshot. Rebuild the backend after adding Nodemailer. Use `docker compose up -d --build --renew-anon-volumes --no-deps mailpit backend` when the database is already running.

### Test locally

1. Open http://localhost:3000/forgot-password and enter an active account’s work email.
2. Open http://localhost:8025 on this Mac. Mailpit captures all local mail including approvals, invitations, password reset links and confirmations. Anyone with access to this test inbox can read those links. Use a private development machine and fictional accounts.
3. Open the reset link within 15 minutes. The code is carried in the URL fragment and removed from the address bar after the form loads. Enter a password of 15–128 characters twice. Sign in again after the confirmation.
4. Under Profile → Change password and sessions, use the current password to change it or end other sessions. Super Admin has an Account security link. The page also shows expiry times and recent security events.

An inactive account cannot recover access through a password reset. Public requests always receive the same response. The API limits recovery attempts in process and checks the last 15 minutes of issued tokens in PostgreSQL. Replace process-local throttling with a shared limiter and trusted client identification for multi-instance deployments. Delivery currently runs in the API process without a durable retry queue.

### Assisted recovery

For active clinical staff, use Staff → Manage → Password and sessions. For regular administrators, use the Super Admin dashboard. Verify identity independently according to your organisation’s policy, confirm that check and enter your own current password. Issue a single-use code, then deliver it through a private approved channel. The recipient visits /reset-password and chooses their own password. Close the controls after delivery. Administrators can also revoke staff sessions. No staff member can generate an assisted code for a Super Admin.

### Administrator sign-in

Before starting the backend generate a random 32-byte hex CAREFLOW_MFA_KEY once (for example with `openssl rand -hex 32`). Keep it in the ignored root .env for local Docker and a secret manager in production. Back it up separately. Replacing it without migrating existing secrets breaks enrolled authenticators. Restart the backend after configuration. Use HTTPS and restrict terminal access in production.

Both admin roles must enrol immediately after creation or upgrade. Sign in with the existing password, scan the QR code in Google Authenticator and enter the six digits within five minutes. Save all ten single-use backup codes offline. Only the latest sign-in challenge works. Each authenticator time step can be used once. Five failed factor checks lock verification for 15 minutes.

General admins need a reset link plus an authenticator or backup code. For assisted codes expand General administrator verification. Clinical staff need only their link. Super Admin password recovery requires an interactive terminal and an enrolled factor.

```sh
docker compose exec backend npm run reset-super-admin
```

Enter the owner email, new password twice and a fresh Google Authenticator or backup code. This ends all sessions and preserves MFA. Wait for a new six-digit code before signing in. A backup code works for one operation, so reserve another for login if the phone is lost. There is no recovery bypass for lost factors, no factor replacement flow yet and no password recovery before administrator enrolment. Arrange an independently verified recovery procedure before production.

### External SMTP

Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM and CAREFLOW_WEB_URL in the deployment secret configuration and recreate the backend. Use a verified sender and a trusted HTTPS origin. Port 465 uses implicit TLS and other remote ports require STARTTLS. Do not expose Mailpit publicly or use it for production recovery. No real mail provider is configured by default.

Reference: [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

### Gmail for local testing

Use Node 22.13+ on the host and start Docker first. In the ignored project root .env set SMTP_USER and SMTP_FROM to the same Gmail account, SMTP_HOST=mailpit, SMTP_PORT=1025, SMTP_PASSWORD= and CAREFLOW_DEV_LOCAL_LINKS=true. Enable Google 2-Step Verification and create a Google app password. Run `npm --prefix backend run setup:gmail` from the project root. Enter the app password at the hidden prompt. The script verifies Gmail before saving the password and recreating the backend. It sends no test message. Future messages go to each actual recipient. Old Mailpit messages stay local.

Use fictional records and inboxes you control. Localhost links require a browser on the development machine. To restore Mailpit set SMTP_HOST=mailpit, SMTP_PORT=1025 and clear SMTP_PASSWORD, then run `docker compose up -d --no-deps --force-recreate backend`. Revoke unused app passwords in Google. For deployment remove CAREFLOW_DEV_LOCAL_LINKS, set NODE_ENV=production, configure CAREFLOW_WEB_URL with a public HTTPS origin and store SMTP credentials in the deployment secret manager.

## Ward shifts

Use two separate browser profiles with an active nurse and HCA in the same ward. On /nurse/shift start a named shift, allocate a patient and delegate a task. Open /shift as the HCA, check the notification bell and mark the task complete. The nurse can review it, then end the shift. To carry unfinished work into the next shift, use Hand over to next shift. This starts a new shift with the current allocations. Reassign patients to incoming staff as needed.

The server permits one active shift per ward. Only an assigned HCA may complete a task. Only a ward nurse can manage the shift or review work. A changed shift revision rejects stale writes. The notification feed uses the latest 30 relevant task events. Long polling sends a change signal after commit. Each request rechecks the session and compares the current shift revision, so different backend instances converge on the next poll. Alerts appear inside the open app. They are not a guaranteed emergency paging service.

## NEWS2 and handover development checks

Run migration 008 on a version 007 database. Use synthetic records only. This feature has automated software tests but has not undergone independent clinical validation.

- In separate browser profiles, sign in as an HCA and nurse on the same ward. Record a complete set for a fictional eligible adult, with Scale 1, room air and alert consciousness. Test 22 breaths/min, 95% SpO₂, systolic BP 98 mmHg, pulse 115 bpm and 37.2 °C. The expected total is 7. Review the four contributing parameters and the emergency prompt in both windows. Generate an SBAR, verify its contents, add the clinical actions actually taken, then send it to the nurse.
- Both preview and submission use src/clinical/news2.ts. Only the submitted reading is persisted. Staff must check eligibility and select the scale. Scale 2 requires the reference to a documented clinician decision. The app cannot verify that reference or clinical eligibility independently. Use the appropriate alternative clinical pathway when NEWS2 is unsuitable.
- The app uses a nurse assessment request for scores 1–4, medical team review via the registered nurse for a single 3, urgent response at 5–6 and emergency response at 7+. Staff can raise concern at any score. Worsening, repeat urgent or emergency readings, single-parameter triggers and manual concerns require fresh acknowledgement. A lower reading does not close or downgrade an open case. A late entry is flagged and can still trigger review. The case history retains previous alerts.
- Follow-up prompts use the observation time, with 12 hours at zero, 4 hours as the earlier end of the 4–6 hour band, hourly for single 3 or urgent and continuous monitoring for emergency. The higher open case severity takes precedence. These are prompts in Escalations, not automated measurements or a substitute for an individual plan. The system does not implement locally authorised overrides.
- The database commits case events and clinical update revisions with the observation. Ward clients refresh through live polling. A notification is visible to the ward team, not proof of receipt or action. There is no external pager, on-call roster, guaranteed delivery, automatic emergency call or timed fallback to a senior team. Follow the local emergency pathway directly. Agree escalation routes, individual plans, fallback procedures and clinical safety testing with clinical leads before deployment.
- The first acknowledgement metric uses the first nurse acknowledgement, excluding observation updates. Historical reports reflect patients currently active in the ward. Generated handovers require review and are checked against the latest observation and open case event when submitted.

Scoring and response references are [RCP Chart 1](https://www.rcp.ac.uk/media/alxev00t/news2-chart-1_the-news-scoring-system_0_0.pdf) and [RCP Chart 4](https://www.rcp.ac.uk/media/mrllczrj/news2-chart-4_clinical-response-to-news-trigger-thresholds_0.pdf).

Reproduced from: Royal College of Physicians. National Early Warning Score (NEWS) 2: Standardising the assessment of acute-illness severity in the NHS. Updated report of a working party. London: RCP, 2017.
