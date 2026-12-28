# CareFlow

A ward coordination application built with Next.js, an Express API and PostgreSQL. Staff record observations, manage escalations and exchange handovers. This repository includes a local deployment and recovery lab for synthetic data.

**[Two-page engineering case study](docs/CareFlow-Portfolio.pdf)** · [Interactive architecture](docs/CareFlow-Portfolio.html) · [Interview walkthrough and launch checklist](docs/Launch-Checklist.md)

The local GitOps drill verified drift repair and rollback. A separate synthetic [k6 benchmark](docs/CareFlow-Load-Test.pdf) recorded 2,269 workflow requests with zero failures in one minute. Public deployment remains pending.

## Architecture

```mermaid
flowchart LR
  Browser -->|localhost port 3300| Next[Next.js standalone]
  Next -->|internal port 4000| API[Express]
  API -->|careflow_app| DB[(PostgreSQL 18)]
  DB -->|pg_dump| Archive[Local archive]
  Archive -->|pg_restore| Scratch[(Temporary verification DB)]
```

The [development stack](compose.yaml) supports hot reload on port 3000. The [release stack](compose.release.yaml) has separate credentials, network, images and persistent storage. Only the web port is published. Both Node processes run as non-root users with dropped Linux capabilities. The database owner initializes tables and grants the API role access to application data.

## Five-minute demo after the initial build

Use Docker with Compose v2, Bash, curl and OpenSSL. Run from the repository root. The first build uses the network for images, npm packages and fonts.

```bash
ops/ctl init                 # once per installation
ops/ctl release demo-001
ops/ctl status
ops/ctl check
ops/ctl restore-test
ops/ctl release demo-002
ops/ctl rollback
ops/ctl status
ops/ctl stop
ops/ctl start
```

Open [the login page](http://localhost:3300/login). A fresh deployment has no accounts or patients. Release email is disabled. The rehearsal does not require a login. Use unique tags, especially after interrupted builds. Run one deployment at a time. To promote an already built, trusted local pair of images, use `ops/ctl deploy TAG` with matching `careflow-frontend` and `careflow-backend` tags.

## What to demonstrate in an interview

1. Show the two [GitHub Actions jobs](.github/workflows/careflow.yml). One checks TypeScript, linting, migrations, API behaviour and Chrome user journeys with isolated mail. The other builds and runs the release on an ephemeral runner, restores synthetic data and switches back to the first image tag. Neither publishes images or deploys to a remote environment.
2. Run `ops/ctl check`. Explain why a running container can still fail a release. The checks exercise the login endpoint, unauthenticated API rejection, database role and table access.
3. Show `ops/ctl status` before and after rollback. Both tags can use the same source to rehearse the mechanism. Only a successful deployment updates the version file. A failed upgrade attempts to restart the last working pair of images.
4. Time `time ops/ctl restore-test`. Report the measured rehearsal duration and dataset size. A local restore on a tiny database cannot predict recovery time at hospital scale.

## Operator notes

- Use `ops/ctl backup` before schema work. Archives in `ops/.state` are local, unencrypted and excluded from Git. Keep the matching release.env safe, including the MFA encryption key. Never publish credentials, database dumps or patient data.
- The restore drill takes a fresh dump, creates a randomly named database, restores with fail-fast enabled, compares four row counts under the application role, then drops only the scratch database. Pause writes to avoid count mismatches. This checks selected counts, not every value.
- On failure run `ops/ctl status` and inspect `docker logs --tail 50 careflow-release-backend-1` locally. Keep the previous images. Use `ops/ctl rollback` for a bad application release. Database changes persist. Schema initialization runs only on an empty volume. Review and apply compatible migrations and role grants separately.
- Before hosted use, plan TLS, managed secrets, off-host encrypted backups, alerting, access review and clinical safety validation. This lab uses one Docker host and has no high availability guarantee.

## Phase 2 — local monitoring

Use the **release** environment on port 3300. The development stack on port 3000 is separate. For an older release without instrumentation, build a fresh tag with `ops/ctl release metrics-001` first. Use Node 22 or 24 on the host for the checks.

```bash
ops/monitor up       # provision dashboards, validate rules and check live metrics
ops/monitor status
ops/monitor check    # verify all dashboard queries through Grafana
ops/monitor drill    # briefly interrupt only the probe, then verify recovery
ops/monitor stop     # preserve local history
```

- [Grafana dashboard](http://localhost:3100/d/careflow) opens as a viewer. [Prometheus targets](http://localhost:9090/targets) and [alert states](http://localhost:9090/alerts) are local. Keep these ports on loopback. Anyone using this computer can view them. The generated Grafana admin password stays in `ops/.state/monitor.env`.
- Prometheus collects every 10 seconds with seven-day and 512 MB retention settings. The API exposes aggregate status classes, response duration and Node process metrics on internal port 9464. CPU and memory describe the API process only. The database probe times an HTTP request including a PostgreSQL query.
- Health checks are excluded from user request metrics. Run `ops/ctl check` to create an expected 401 response. After the next scrape, look for 4xx traffic. The p95 plot can be empty after two idle minutes. A 4xx response is distinct from a server error.
- During the drill watch ScrapeFailed move from pending to firing after 30 seconds of failed collections. The probe restarts automatically. Missing probe readings mean unknown availability. Check the targets before diagnosing an application outage. Run `ops/monitor up` to recover after a forced interruption.
- ServiceUnavailable means a probe reached the exporter but the service check failed for 30 seconds. Check `ops/ctl status` and `ops/ctl check`. RepeatedServerErrors uses the estimated five-minute increase in 5xx responses. Review API logs locally. Alerts are displayed locally without email or paging.

## Phase 3 — investigating requests with Loki and Grafana Alloy

Open [API logs](http://localhost:3100/d/careflow-logs) or use **Investigate API logs** from the service health dashboard. Both dashboards preserve the selected time range when switching. The first panel shows HTTP 4xx and 5xx responses. The second includes successful application requests. Successful health checks are excluded.

```bash
# Start the release first. Build a new tag if it predates logging.
ops/monitor up
ops/monitor logs
```

The second command sends an unauthenticated synthetic request to the local release API, checks for the expected 401 in Grafana and verifies that the test marker is absent. Copy the printed request ID into the dashboard's browser search, or use these LogQL queries in Grafana Explore with the Loki data source if signed in as an editor.

```logql
{service_name="careflow-api"} |= "REPLACE_WITH_REQUEST_ID"
{service_name="careflow-api"} | json | status >= 500
{service_name="careflow-api"} | json | duration_ms > 1000
```

The API generates an X-Request-ID for each request. Only its ID, allowlisted area and method, status code and elapsed milliseconds are sent to Alloy. Loki indexes service and severity. Request IDs stay in JSON to avoid creating a stream per request. No raw container output, SQL, exception messages, URLs or request payloads are collected. The API request ID is internal when Next.js makes a server-side call.

Loki stores logs in a local Docker volume with a 72-hour retention policy. Deletion is asynchronous. Grafana viewers on this machine can read them. Neither Loki nor Alloy publishes a host port. Use synthetic data only.

Delivery is best effort. If monitoring stops or 16 sends are pending, requests can lose their log entries without blocking the response. These are operational logs, unsuitable for clinical audit. For missing logs check `ops/monitor status`, confirm the API release supports logging, then run `ops/monitor logs`. Recheck after a rollback because older images can lack the sender.

## Phase 4 — DevSecOps with Trivy

Run from the repository root with Docker, Git, OpenSSL and Node 22 or 24. The first vulnerability check downloads a scanner image pinned by digest and the vulnerability database. A Docker volume caches the database. Scans run locally without a hosted scanner account.

```bash
node --test ops/security/report.test.mjs
ops/security/scan self-test     # detect a disposable private key
ops/security/scan secrets       # Git-visible working tree
ops/security/scan source        # secrets plus both npm locks, including dev dependencies
ops/security/scan images        # current local release pair
ops/security/scan               # source and current images
```

### Rehearse the CI gate locally

Initialize the release once with `ops/ctl init` on a fresh machine. Use a unique tag. The following sequence stops on failure.

```bash
(
  set -eu
  export RELEASE_TAG="checked-$(date -u +%Y%m%d%H%M%S)"
  ops/security/scan source
  docker compose --env-file ops/.state/release.env -p careflow-release -f compose.release.yaml build
  ops/security/scan images "$RELEASE_TAG"
  ops/ctl deploy "$RELEASE_TAG"
)
```

The release job runs the gate before starting the images. Its rollback rehearsal retags the same scanned image pair. The standalone `ops/ctl release` shortcut does not enforce the gate. Hosted branch protection and deployment approval are separate repository settings.

### Read the result

- **BLOCK** means a High or Critical vulnerability has a listed fix. Update the owning dependency or rebuild the runtime base, then scan the replacement images.
- **REVIEW** means a lower severity issue or a High or Critical finding without a listed fix. Inspect the package version and affected target. Recheck after database updates.
- **SECRET** fails the scan. The reporter omits matched text and source excerpts. Revoke exposed credentials and remove them from source. Never paste a real credential into a test.
- A failed scanner, missing npm inventory or absent OS inventory also fails the gate. Fix the scan before releasing.

The snapshot contains tracked files and non-ignored untracked regular files. It excludes ignored local credentials, Git history and running database volumes. Trivy applies its own file selection and detection rules. The two release images are exported to a private temporary directory, scanned without exposing Docker's socket to Trivy, then removed from that directory. Reports show package identifiers and finding locations. This does not scan third-party monitoring images or establish clinical readiness.

## Phase 5 — local Kubernetes with Kind

The [manifests](ops/kubernetes) run an isolated single-node lab on Docker. Use Docker Desktop, kubectl, OpenSSL and a local release image pair from Phase 4. If Kind is missing, the first run uses Go to install Kind v0.30.0 under the ignored `ops/.state/bin` directory. The lab uses its own kubeconfig in `ops/.state/kind-config`. Keep that file private.

```mermaid
flowchart LR
  Browser -->|localhost port 3400| Web[frontend NodePort]
  Web --> F[2 Next.js pods]
  F -->|backend port 4000| API[backend ClusterIP]
  API --> B[2 Express pods]
  B -->|db port 5432| PG[PostgreSQL StatefulSet]
  PG --> V[Node-local persistent volume]
```

```bash
ops/kube up                  # use current local release, or supply a scanned tag
ops/kube status
ops/kube check
ops/kube scale frontend 3    # manual scale-out
ops/kube scale frontend 2    # restore baseline before the drill
ops/kube drill               # replace one API pod, then roll the frontend
ops/kube restart             # rolling frontend restart only
```

Open [Kubernetes login](http://localhost:3400/login). The lab starts with a fresh database and no accounts. The local Compose environments and monitoring dashboards remain independent. The browser is the only client that needs a published application port.

For direct inspection, scope kubectl to this lab without changing your default context.

```bash
kubectl --kubeconfig ops/.state/kind-config -n careflow get pods -o wide
kubectl --kubeconfig ops/.state/kind-config -n careflow get endpointslices
kubectl --kubeconfig ops/.state/kind-config -n careflow rollout history deployment/frontend
```

PostgreSQL initializes the schema and grants from a ConfigMap on first boot. The database owner password stays separate from the API credentials. The persistent volume survives pod replacement but is tied to this Kind node. Deleting the cluster destroys its local data. Use synthetic records only. Two replicas allow application pod replacement, but the single node and single database remain failure points.

## Phase 6 — Helm release management

Use the existing Kind lab and its preloaded images from Phase 5. The helper uses Helm 3 (tested with 3.19.0), Node, OpenSSL and kubectl. Install Helm on PATH or in `ops/.state/bin`. The wrapper scopes cluster commands to `kind-careflow-lab`, namespace `careflow-helm`. The Phase 5 workloads in `careflow` stay independent.

```bash
ops/helmctl package          # lint both profiles and build a versioned .tgz
ops/helmctl up local         # install or upgrade to one frontend and one API
ops/helmctl check            # Helm smoke pod and application DB role check
ops/helmctl up demo          # upgrade to two frontend and two API replicas
ops/helmctl status
ops/helmctl history
ops/helmctl rollback 1       # example only, choose the desired revision from history
ops/helmctl serve            # keep running while browsing localhost:3500/login
```

Use [Helm login](http://localhost:3500/login) while forwarding. Ctrl+C ends forwarding. Restart forwarding if a rollout replaces the selected frontend pod. The lab has its own empty PostgreSQL database. No cloud account, registry push or public endpoint is required.

- Edit [defaults](ops/helm/careflow/values.yaml) and [demo overrides](ops/helm/demo.yaml). The values schema rejects invalid replica counts. The wrapper defaults to the current local release tag. For another preloaded image pair, use `ops/helmctl up local TAG`.
- Package through the helper so the chart includes the canonical schema and role grants from the repository. The generated archive lives under `ops/.state/charts/`. Bump Chart.yaml's version when publishing a changed package. The wrapper generates the two Kubernetes Secrets separately and reuses them across upgrades.
- Helm waits for workloads and uses atomic install and upgrade. Smoke checks run afterwards. If they fail, inspect history and explicitly roll back to a known working revision. Rollback creates another revision. It does not undo database writes or schema changes. The initialization scripts run only on empty storage.

## Phase 7 — Terraform for Oracle Cloud Infrastructure

Use `ops/infra check` from the repository root. It checks formatting, initializes the locked OCI provider without a remote backend, validates the configuration and runs Terraform mock plans. Terraform 1.13.5 is tested. Install it on PATH or under `ops/.state/bin`. Provider downloads need internet access. Tests require no Oracle account and create no cloud infrastructure.

The [Terraform configuration](ops/terraform) defaults to zero resources. The enabled design includes a virtual cloud network, internet gateway, route table, security list, subnet and one Ubuntu 24.04 ARM instance for a future K3s installation. The subnet uses only the custom security list. Inbound traffic is restricted to TCP 22 from one operator IPv4 address. Outbound traffic is allowed. No HTTP, database or Kubernetes API access is opened to the internet.

### Before any real deployment

1. Review [Oracle Always Free limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) and the tenancy's actual usage. This design allocates 2 A1 OCPUs, 12 GB RAM and a 50 GB boot volume. Check compute hours, all boot and block volumes, public networking and any other billable use. Check Always Free eligibility and capacity in the home region. If uncertain, keep the lab disabled.
2. Review [the input example](ops/terraform/lab.tfvars.example). The London values and documentation IP are placeholders. Use a dedicated compartment, a compatible availability domain, an operator /32 and an OpenSSH public key. Oracle API credentials and private keys belong outside the repository. Keep the capacity acknowledgement false until the checks are complete. It is a manual confirmation, not a billing cap.
3. Agree on state storage and access before using live credentials. The supplied configuration uses local state. Protect it and keep any real variables and saved plans outside Git. Inspect a live plan separately before authorising creation. The VM has destroy protection. Changing the input back to null is not a shutdown procedure.
4. Prepare ARM64 application images and a K3s deployment separately. The Kind lab's existing amd64 images and local-only pull policy are unsuitable for direct deployment on the ARM host. Do not use real patient data.

The mock tests validate the default, resource sizing and ingress rules. They reject unconfirmed capacity, broad SSH access, invalid key format, a non-home region and a missing compatible OS image. They cannot confirm Oracle account permissions, pricing, regional availability or VM boot success.

## Phase 8 — private K3s staging and ARM64 preparation

There are two distinct targets. The local k3d cluster runs K3s in Docker with native release images. The Oracle design targets one ARM64 machine. Local testing cannot verify cloud-init on that machine, Oracle capacity, routing or billing. No command in the local rehearsal applies Terraform.

### Local rehearsal

Use Docker, k3d 5.8.3, kubectl, Helm 3 and the Phase 4 images. The project tools directory `ops/.state/bin` is on the wrappers' PATH. The cluster name is `careflow-stage`. Its kubeconfig is separate from Kind and the user default.

```bash
ops/k3s/lab up
ops/k3s/lab status
ops/k3s/lab check
ops/k3s/lab serve
```

While forwarding, [the K3s login page](http://localhost:3600/login) redirects to local HTTPS. See Phase 9 for the isolated browser preview. Ctrl+C stops forwarding. Run `ops/k3s/lab stop` to conserve memory and `ops/k3s/lab up` to resume. The lab has independent credentials and PostgreSQL storage. It does not import users from Compose or Kind. Use synthetic data only.

### Build a private transfer bundle

```bash
ops/infra check
ops/k3s/arm build arm-lab-v2
ops/k3s/arm bundle arm-lab-v2
```

Use a fresh tag for subsequent releases. Buildx requires Linux ARM64 emulation on Intel Macs. The bundle command tests the application images, runs Trivy and writes a private directory under `ops/.state`. It contains application images, a Helm package, a Linux ARM64 Helm binary, installer, tag, shared release functions and SHA-256 checksums. Nothing is uploaded. The deployment still requires outbound network access for PostgreSQL and K3s system images.

### Oracle handoff, pending account and cost review

1. Complete the Phase 7 account, pricing, state and live plan checks. Confirm the region, free allowance, capacity, SSH access and key ownership. Keep Terraform disabled until the account and exact plan are approved.
2. On first boot, [cloud-init](ops/terraform/k3s.tf) checks the CPU and K3s binary checksum, then starts a systemd service. The shared [K3s configuration](ops/k3s/config.yaml) separates the pod and service networks from the Oracle VCN. Traefik and ServiceLB remain disabled. Check cloud-init completion, service logs and node readiness before proceeding. Existing hosts will not rerun first-boot configuration automatically.
3. After separately authorising transfer, verify the SSH host key and transfer only the reviewed bundle to a private directory on the dedicated host. Compare its checksum list with the local original over a trusted channel. Inspect the installer before running it as root. It expects a single ARM64 node and creates the namespace and secrets, loads the application images, pulls PostgreSQL 18 and runs Helm tests. Keep the cluster administrator kubeconfig on the host.
4. For a private preview use a loopback-only Kubernetes port forward on the host and an SSH tunnel. Public ingress, domain, TLS and production data are outside this phase.

## Phase 9 — private HTTPS and network policies

The K3s staging profile enables the [NGINX gateway](ops/helm/careflow/templates/gateway.yaml) in chart 0.2.0. Kind and the default ARM bundle keep the gateway disabled. The lab serves only the Next.js site. It terminates TLS at NGINX, with HTTP inside the cluster. There is no public DNS record, public certificate or internet-facing listener.

```bash
# Existing K3s release with its images already imported
ops/helmctl --stage up local
ops/k3s/lab tls-check
ops/k3s/lab preview
```

For a new or stopped cluster run `ops/k3s/lab up` instead of the first command. The preview requires Chrome and the frontend's Playwright dependencies. It starts forwarding on loopback, opens a temporary browser profile with a certificate exception limited to the staging public key, and stops forwarding when the tab closes. It leaves system trust unchanged. Use synthetic data only.

For manual testing, use `ops/k3s/lab serve` instead of preview. Port 3600 redirects to `https://careflow.localhost:8443`. Both commands need the same two ports. A regular browser may warn about the self-signed certificate. Use the preview or run this in another terminal to verify the certificate explicitly.

```bash
curl --cacert ops/.state/tls/stage.crt --resolve careflow.localhost:8443:127.0.0.1 \
  -sS -o /dev/null -w '%{http_code}\n' https://careflow.localhost:8443/login
```

The stage upgrade generates a 90-day local server certificate and renews it when fewer than seven days remain. Rerun the upgrade before expiry. Keep the private key under the ignored `ops/.state/tls` directory. Kubernetes mounts the TLS Secret only in the gateway. The gateway requires the configured host and overwrites forwarded host and protocol headers.

The [ingress policies](ops/helm/careflow/templates/network.yaml) allow the gateway to reach the frontend, the frontend to reach the API and the API to reach PostgreSQL. Helm smoke pods can check the frontend and API. These rules require an enforcing network plugin. They do not restrict outbound connections. The TLS check verifies the redirect, certificate, headers, blocked routes, database health through the API and denied direct database access from the frontend.

For a future public release, verify account costs, DNS ownership, TLS issuance and automatic renewal, firewall rules and application access separately. The Oracle firewall remains SSH-only.

## Phase 10 — API load testing with k6

Run after deploying a local release with `ops/ctl`. Docker Compose uses the locally built API tag from `ops/.state/versions`. The first run downloads a pinned k6 image. No k6 account, cloud runtime or public endpoint is required.

| Command | Concurrent staff | Scheduled load |
|---|---:|---:|
| `ops/load/run smoke` | 2 | 12 seconds |
| `ops/load/run baseline` | 10 | 45 seconds |
| `ops/load/run peak` | 30 | 60 seconds |

Each run creates a unique internal Docker network, a disposable API and a PostgreSQL 18 database backed by memory. The test uses the real schema, application role and synthetic fixtures. No published ports, SMTP credentials or existing databases are used. The cleanup trap removes only the generated test project and its volumes. Directing the runner at external hosts is intentionally unsupported.

The [workload](ops/load/ward.js) signs in distinct HCA and nurse accounts sequentially before load starts. Staff fetch their ward and pause 0.5–1.5 seconds per iteration. HCAs send a handover every fourth iteration. Nurses review pending notes addressed to them. Checks cover HTTP responses, patient scope and handover privacy. The runner compares successful submissions and reviews with stored counts before cleanup. Some notes may still be pending when the test ends.

The test exits unsuccessfully on a failed check, missing write coverage, mismatched counts or a threshold failure. Initial engineering targets per operation are p95 below 500 ms and p99 below 1 second, with workflow and overall HTTP failure rates below 1%. These are local regression targets, not clinical service guarantees. The existing release workflow runs the short test only on manual GitHub Actions runs.

Read the printed results directory under `ops/.state/load/` for report.md, summary.json, handovers.txt and resources.txt. CPU and memory peaks are periodic Docker samples including setup. CPU can exceed 100% when multiple cores are busy. Throughput uses workflow requests divided by scheduled seconds. The test measures a small synthetic ward with memory-backed storage, not browser rendering, concurrent login capacity, TLS, Kubernetes or public cloud limits.

The [local benchmark report](docs/CareFlow-Load-Test.html) compares the three profiles. To generate another comparison, pass the directories printed by the runs in place of the examples below.

```bash
node ops/load/compare.mjs ops/.state/load/cfloadFIRST ops/.state/load/cfloadSECOND > comparison.html
```

## Phase 11 — Local GitOps with Argo CD

Run these from the project root with Docker Desktop and the existing Phase 9 K3s lab running. For a fresh lab, first follow the K3s setup above so PostgreSQL 18 and the secure-v2 application images are present on the node.

```bash
ops/gitops/install    # install or upgrade the pinned Argo CD chart
ops/gitops/lab up     # create the isolated release and wait for health
ops/gitops/lab status
ops/gitops/lab check
ops/gitops/lab drill
git -C ops/.state/gitops/main log -3 --oneline
ops/gitops/lab serve  # http://localhost:3700/login, Ctrl+C stops forwarding
```

The [runner](ops/gitops/lab) targets only k3d-careflow-stage. Argo CD runs in argocd with admin login disabled. Use the CLI commands above. The [project](ops/gitops/application.yaml) permits a single Git URL and only Services, ConfigMaps, Deployments and StatefulSets in careflow-gitops. That namespace has independent secrets and a fresh PostgreSQL volume. Existing staff accounts belong to other environments. Automatic pruning is disabled, so review obsolete resources manually.

On first setup the runner copies selected files from the packaged Helm chart into a separate ignored Git repository. This snapshot includes SQL initialization scripts and excludes Helm test hooks and the optional TLS gateway. Subsequent runs keep its history. Changes to the main project do not automatically update this snapshot. The local publish command bundles main into a ConfigMap and rolls the read-only HTTP Git server in careflow-source. Argo CD fetches main and renders Helm. Only commit non-sensitive lab configuration there. The bundle includes history, is readable inside the cluster and must fit in a ConfigMap. Use this arrangement only for small, local demonstrations.

### Interview demonstration

1. Run status in another terminal while the drill runs. A manual scale to two conflicts with the single replica in Git. Argo CD repairs the drift.
2. The drill commits two replicas in the separate repository and updates the in-cluster mirror. Argo CD now maintains two ready replicas.
3. A Git revert restores one replica while preserving history. This rolls back configuration only. Database contents stay in place.
4. At each checkpoint the runner checks the exact Git revision, Synced and Healthy status, replica count, login page and database health endpoint. This does not exercise a staff sign-in.

If interrupted, inspect the Git log and status. Run `ops/gitops/lab rollback` if the scale-up commit is still at the tip. If the revert already exists, run `ops/gitops/lab publish` to retry delivery. Use `ops/gitops/lab up` to rebuild the mirror after recreating K3s.

## Phase 12 — Portfolio and deployment readiness

Open the [interactive case study](docs/CareFlow-Portfolio.html) locally to explore request routing, deployment and recovery. Use the [PDF](docs/CareFlow-Portfolio.pdf) for interviews. The [launch review](docs/Launch-Checklist.md) separates the local evidence from the work required before publication or live hosting.

To refresh the handout after updating the results, open the HTML in Chrome and print to PDF on A4 with backgrounds enabled and browser headers and footers disabled. Verify both pages before sharing.

## Phase 13 — London Terraform preview

The [preview script](ops/oracle-preview) requires the OCI CLI CAREFLOW security-token profile, a current browser session and the initialized Terraform provider from Phase 7. Run it from the repository root for an empty London tenancy. First review account-wide usage, current [Always Free limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) and any existing infrastructure. Only after confirming the allowance for the proposed sizing, run the following command.

```bash
TF_VAR_free_capacity_confirmed=true ops/oracle-preview
```

The script reads London AD-1 and previews a new protected careflow-lab compartment plus six infrastructure resources. The literal compartment_id value "create" requests a new compartment. Use an existing dedicated compartment OCID in a separate real configuration if appropriate. The default lab remains disabled.

The preview uses a documentation-only SSH address and discards its temporary SSH private key. Never apply these inputs. Text output and variable files in ops/.state/preview.* contain account identifiers. Keep them private. No executable plan is saved. Before deployment, choose protected state storage, supply a real administrator IPv4 /32 and SSH public key, confirm the allowance again and review a fresh plan. A successful preview does not reserve host capacity or establish actual billing.
