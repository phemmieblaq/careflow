# CareFlow launch review

**27 December 2026 · Local demo verified · Public deployment pending**

The [engineering case study](CareFlow-Portfolio.pdf) is the standalone interview handout. For the interactive version, open [the HTML file](CareFlow-Portfolio.html) locally alongside [the load comparison](CareFlow-Load-Test.html). No running services are needed to read either file.

## Five-minute walkthrough

Start with the release, monitoring stack and K3s labs already running. Use the setup sections in the [project guide](../README.md) if starting from scratch.

| Time | Action | What to explain |
|---|---|---|
| 0–1 min | Show the request diagram and run `ops/ctl check` | The release checks login, API access rejection and database permissions. |
| 1–2 min | Run `ops/gitops/lab status` then `ops/gitops/lab drill` | The drill temporarily changes replica counts in the isolated GitOps namespace. Follow status in a second terminal. |
| 2–3 min | Run `ops/monitor check` and open the [local dashboard](http://localhost:3100/d/careflow) | The dashboard observes the Compose release. GitOps runs separately. |
| 3–4 min | Compare the three load profiles | Explain why a memory-backed database and sequential login setup limit the conclusions. |
| 4–5 min | Run `ops/gitops/lab check` after the drill and explain the restore result | A healthy revision confirms the desired configuration. Data recovery needs its own test. |

If the cluster is unavailable, use the PDF and describe the recorded drill. Avoid showing terminal history, credentials or patient records during screen sharing.

## Evidence and limits

| Check | Local result | Scope |
|---|---|---|
| `ops/k3s/lab tls-check` | Passed | Private hostname, certificate, redirect, headers, route restrictions and blocked frontend-to-database connection |
| `ops/gitops/lab check` | Synced and healthy at db48b73 | Local mirror revision, one ready frontend, login and database endpoint |
| `ops/monitor check` | 12 queries passed | Four targets up, three services reachable |
| `ops/ctl restore-test` | 2.1 seconds | 62,640-byte dump and four table counts. Pause writes before repeating. The command leaves an unencrypted archive in ignored local storage. |
| [k6 report](CareFlow-Load-Test.pdf) | 2,269 requests with zero failures in the 30-user run | Prior synthetic benchmark on secure-v2. No public or clinical traffic. |

## Before publishing the portfolio

- [ ] Review the exact files and Git history intended for sharing. Exclude local state, credentials, dumps, personal details and private design assets. Revoke any previously disclosed app password and replace it privately.
- [ ] For a static preview, select only the two HTML files above and their PDFs. Keep the relative file names. Check the links from a clean browser session.
- [ ] For a source release, verify the required files are tracked, test a fresh checkout and record the hosted CI run against the exact commit. The local GitOps mirror does not watch GitHub.
- [ ] Approve the destination and visibility before publishing. A static portfolio can be shared independently of the application.

## Before exposing a live demo

- [ ] Confirm account eligibility, actual capacity, spending controls and teardown steps. Review the Terraform plan and approve cost exposure before creating resources. Keep the lab local if zero spend cannot be assured.
- [ ] Use isolated synthetic data, short-lived demo accounts, restricted outbound email, abuse controls and a scheduled reset. Test role and ward isolation against the candidate build.
- [ ] Configure a trusted certificate and renewal, restricted ingress and private database access. Keep dashboards and admin interfaces private. Repeat the HTTPS checks against the chosen setup.
- [ ] Store secrets outside Git. Test key recovery, encrypted off-host backups and full data integrity after restore. Record recovery targets and test migrations separately from application rollback.
- [ ] Assign an alert recipient and rehearse a failure. Stop rollout if login, authorization, handover persistence or recovery checks fail. Restore the last compatible application revision and verify again before reopening access.

A public demo must stay synthetic. Clinical use requires a separate safety, privacy, governance and operational review.
