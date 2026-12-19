# MiroM01 DevOps — Step-by-Step Execution Plan

> The agent's working checklist. Do the phases **in order**. A step counts as done only when its **Verify** check passes and the result is logged in `devops/04-build-log.md`.
> Companion docs: [00-BLUEPRINT.md](00-BLUEPRINT.md) (the *why*), `03-glossary-viva.md` (the terms).

## Rules for every step
1. **Do**: run the action. Use the CLI first. GUI is only for showing results.
2. **Verify**: run the check command and compare the output to the pass condition.
3. **Break it on purpose** (where marked 🔴): prove the stage *fails* when it should.
4. **Log**: append to `04-build-log.md` (date, step ID, command, output summary, PASS/FAIL, and a link to evidence in `devops/evidence/`).
5. **Glossary**: every new term used in the step gets added to `03-glossary-viva.md` (definition + why we used it).
6. If a step fails: find the root cause, then fix it, then re-verify. Never skip ahead.

Legend: ✅ pass condition · 🔴 negative test (must fail) · 💰 costs AWS credits

---

## PHASE 0 — Foundations & safety nets
Goal: tools installed, accounts secured, money protected.

| ID | Do | Verify ✅ |
|---|---|---|
| 0.1 | Create the `devops/` skeleton (`infra/ scripts/ monitoring/ evidence/`) plus empty docs `02–07` | `tree devops -L 1` shows every folder |
| 0.2 | Install CLIs in user space: `aws` v2, `terraform`, `cosign`, `trivy`, `syft`, `gitleaks`, `hadolint`, `actionlint`, `act` | `aws --version && terraform -version && cosign version && trivy -v && syft version && gitleaks version` all print versions |
| 0.3 | User logs in to AWS (`aws configure sso` or `aws configure`). The agent never sees the keys | `aws sts get-caller-identity` returns the account ID |
| 0.4 | 💰 Create an AWS Budget alarm (\$10, email alert) via CLI | `aws budgets describe-budgets --account-id <id>` lists it |
| 0.5 | Check the `gh` login and repo access | `gh auth status` ✅; `gh repo view moazm01/MiroM01` works |
| 0.6 | Make a `devops/pipeline` git branch; confirm the working tree is clean | `git status` clean, on the new branch |
| 0.7 | Baseline: run the existing checks locally | `npm ci && npm run lint && npm test && npm run build` → record results (failures found here are pre-existing debt; fix or document them) |

**Phase gate:** all CLIs work, AWS identity confirmed, budget alarm exists, baseline recorded.

---

## PHASE 1 — Containerize the app (virtualization → containerization)
Goal: MiroM01 runs as 3 small, secure containers on any machine.

| ID | Do | Verify ✅ |
|---|---|---|
| 1.1 | Code change: the host/port of web, api and mcp come from env vars (`HOST=0.0.0.0`), with defaults unchanged for local use | `npm run dev` still works on 127.0.0.1; `HOST=0.0.0.0 npm run backend` listens on all interfaces (`ss -ltnp`) |
| 1.2 | Add `GET /healthz` (liveness) and `GET /readyz` (DB reachable) to the backend, plus `/api/health` to web | `curl -fs localhost:3101/healthz` → 200 JSON |
| 1.3 | Add a basic `/metrics` (Prometheus text: request count, errors, latency, ws clients) | `curl localhost:3101/metrics` shows counters |
| 1.4 | Write `Dockerfile.web` (multi-stage, Next `output: standalone`, non-root, HEALTHCHECK) | `hadolint Dockerfile.web` clean; `docker build` OK; image < 250 MB (`docker images`) |
| 1.5 | Write `Dockerfile.api` (Node 22 alpine, non-root, `/data` volume, HEALTHCHECK) | `hadolint` clean; build OK; `docker run` → `/healthz` 200 |
| 1.6 | Write `Dockerfile.mcp` | builds and starts; `--http` responds |
| 1.7 | Add a `.dockerignore` (node_modules, .next, data, .git, .env*) | build context < 20 MB (shown in build log) |
| 1.8 | Write `docker-compose.yml` (web + api + mcp, named volume for SQLite, healthchecks, `depends_on: service_healthy`) | `docker compose up -d` → `docker compose ps` all `healthy`; open the browser, create a board, restart the stack, board still there |
| 1.9 | Add a `Makefile` with targets `lint test scan build up down smoke ci` | `make ci` runs lint+test+build locally and exits 0 |
| 1.10 | Write `devops/scripts/smoke.sh <base_url>`: health, readiness, API create/read/delete of a board, WebSocket handshake | `./smoke.sh http://localhost:3100` → all PASS, exit 0 |
| 1.11 | 🔴 Stop the api container, rerun smoke | smoke exits non-zero with a clear message |
| 1.12 | 🔴 Self-heal locally: `docker kill` the api; the compose `restart: unless-stopped` policy brings it back | `docker compose ps` healthy again in under 30 s |

**Phase gate:** `make up && make smoke` is green on a clean machine.

---

## PHASE 2 — Source control & PR quality/security gate (CI)
Goal: bad code **cannot** reach `main`.

| ID | Do | Verify ✅ |
|---|---|---|
| 2.1 | Add `CODEOWNERS`, a PR template, conventional-commit guidance in `CONTRIBUTING.md`, and a pre-commit hook (gitleaks + lint) | Committing a fake secret locally is blocked by the hook 🔴 |
| 2.2 | Write `.github/workflows/pr-gate.yml` with jobs: `lint` (eslint, tsc, hadolint, actionlint, shellcheck), `test` (npm test + coverage), `security` (gitleaks, `npm audit --audit-level=high`/osv-scanner, dependency-review, CodeQL/Semgrep → SARIF), `docker-build` (build only, no push). Use caching (`actions/setup-node` cache, buildx gha cache) and `concurrency` to cancel stale runs | `actionlint` clean; `act pull_request -j lint` runs locally |
| 2.3 | Push the branch, open a PR via `gh pr create` | `gh pr checks --watch` → all green |
| 2.4 | Turn on branch protection via `gh api`: require PR, require the checks above, 1 review, no force push | `gh api repos/:owner/:repo/branches/main/protection` shows the required checks |
| 2.5 | 🔴 PR with a broken unit test | `test` job red; `gh pr merge` refused ("required status check failing") |
| 2.6 | 🔴 PR with a fake AWS key | `security` job red (gitleaks) |
| 2.7 | 🔴 PR adding a known-vulnerable dep version | dependency-review/audit red |
| 2.8 | 🔴 PR with a lint error | `lint` red |
| 2.9 | Save the run URLs and log excerpts to `evidence/phase2/` | files exist; `06-failure-tests.md` updated |

**Phase gate:** 4 negative PRs blocked, 1 good PR merged. Evidence saved.

---

## PHASE 3 — Immutable build, scan, SBOM, sign, registry
Goal: one trusted, signed image per commit.

| ID | Do | Verify ✅ |
|---|---|---|
| 3.1 | Terraform bootstrap (`devops/infra/bootstrap`): S3 state bucket + lock (S3 native lockfile) | `terraform apply` OK; `aws s3 ls` shows the bucket |
| 3.2 | Terraform `modules/ecr`: 3 repos, `IMMUTABLE` tags, scan-on-push, lifecycle policy (keep last 15) | `aws ecr describe-repositories` shows immutability = IMMUTABLE |
| 3.3 | Terraform `modules/iam-oidc`: GitHub OIDC provider + role scoped to `repo:moazm01/MiroM01:*` with least-privilege policies | `aws iam get-role` OK; trust policy shows the `sub` condition |
| 3.4 | Write `release.yml` part 1: on push to `main`, build the 3 images, tag `sha-<7>`, Trivy scan (fail on HIGH/CRITICAL fixable), Syft SBOM, push by digest, `cosign sign` keyless + `cosign attest` the SBOM | Run green; `aws ecr describe-images` shows the tag; no AWS keys in GitHub secrets (`gh secret list`) |
| 3.5 | Verify the signature from the laptop: `cosign verify <ecr>@sha256:... --certificate-identity-regexp ... --certificate-oidc-issuer https://token.actions.githubusercontent.com` | "Verified OK" |
| 3.6 | 🔴 Try to push the same tag again | ECR rejects it (immutable) |
| 3.7 | 🔴 Build from an old vulnerable base image | Trivy step fails, nothing is pushed |
| 3.8 | 🔴 `cosign verify` an unsigned image pushed manually | verification fails |
| 3.9 | Prove reproducibility: the image digest used later in staging = the digest in prod (record it) | same digest in both logs |

**Phase gate:** signed image + SBOM in ECR, built only by CI, keyless.

---

## PHASE 4 — On-prem staging (hybrid half #1)
Goal: every merge auto-deploys to our own machine first.

| ID | Do | Verify ✅ |
|---|---|---|
| 4.1 | Register a self-hosted runner (labels `self-hosted, onprem, staging`) via `gh api` token + `config.sh`, run as a service | `gh api repos/:o/:r/actions/runners` shows it `online` |
| 4.2 | Write `docker-compose.staging.yml` that pulls images **by digest** from ECR | `docker compose -f ... config` shows digest refs |
| 4.3 | `release.yml` part 2: job `deploy-staging` on the on-prem runner: `cosign verify` → pull → `compose up -d` (rolling) → wait for healthy → `smoke.sh` | green; staging URL serves the new commit (version shown on `/api/health`) |
| 4.4 | Pass the commit SHA into the image (`APP_VERSION`) and show it in the UI footer + health | `curl /api/health` → `{"version":"sha-abc1234"}` |
| 4.5 | 🔴 Merge a change that breaks smoke (e.g. readyz returns 500) | `deploy-staging` red; prod jobs **skipped**; old staging version restored by the script |
| 4.6 | Add GitHub Environments `staging` and `production` (production: required reviewer + wait timer 0) via `gh api` | `gh api repos/:o/:r/environments` lists both |

**Phase gate:** merge → staging updated automatically, failures stop the pipeline.

---

## PHASE 5 — Production infrastructure as code (hybrid half #2) 💰
Goal: all of prod is created and destroyed by one command.

| ID | Do | Verify ✅ |
|---|---|---|
| 5.1 | `modules/network`: VPC, 2 public subnets in 2 AZs, IGW, SGs (ALB: 80/443 from the internet; tasks: only from the ALB). **No NAT gateway** | `terraform plan` clean; checkov/tfsec pass or have documented exceptions |
| 5.2 | `modules/alb`: ALB, prod listener :80, test listener :8080, target groups `blue` and `green`, health check `/api/health`, sticky sessions | `aws elbv2 describe-target-groups` shows 2 TGs |
| 5.3 | `modules/ecs`: cluster (Container Insights on), task defs (web+api sidecars, 0.25 vCPU/0.5 GB), service with `deploymentController = CODE_DEPLOY`, awslogs → CloudWatch | `aws ecs describe-services` → runningCount = desired |
| 5.4 | `modules/codedeploy`: custom `aws_codedeploy_deployment_config` **`Canary20Percent`** (`TimeBasedCanary`, `percentage=20`, `interval=var.bake_minutes`; demo 3–5, real 60) + deployment group (ECS blue/green, auto-rollback on failure + alarms, **keep blue for `var.blue_retention_minutes`** after promotion) | `aws deploy get-deployment-config --deployment-config-name Canary20Percent` shows 20%; `get-deployment-group` shows alarms + rollback + termination wait |
| 5.4b | ALB weighted forward with **target-group stickiness** so each user stays on one version during the bake | `aws elbv2 describe-listeners` shows `TargetGroupStickinessConfig.Enabled=true` |
| 5.4c | Shared-state decision (see blueprint §9): implement option A (shared DB) or B (stateful api excluded from canary + Litestream) | blue and green read the same data: create a board via green, read it via blue ✅ |
| 5.5 | `modules/alarms`: ALB target 5xx > threshold, unhealthy hosts ≥ 1, p95 latency; SNS topic | `aws cloudwatch describe-alarms` lists them |
| 5.6 | `infra.yml` workflow: on PR → fmt/validate/tflint/checkov + `plan` posted as a PR comment; on merge → `apply` (production environment approval) | PR shows the plan comment |
| 5.7 | Full apply from zero, timed | `terraform apply` < 15 min; ALB DNS serves the app; `smoke.sh http://<alb>` PASS |
| 5.8 | Full `terraform destroy`, then re-apply | destroy leaves nothing billable (`aws resourcegroupstaggingapi get-resources --tag-filters Key=project,Values=miro-m01` empty) |
| 5.9 | 🔴 Drift test: change the desired count in the console (GUI) → `terraform plan` detects the drift | plan shows a 1-resource change |
| 5.10 | Record the costs in `07-cost-and-teardown.md` | file updated |

**Phase gate:** prod is up and down by command; drift is detectable; GUI changes show up in code review.

---

## PHASE 6 — Zero-downtime blue/green + canary + auto-rollback
Goal: ship without users noticing, and undo by itself.

| ID | Do | Verify ✅ |
|---|---|---|
| 6.1 | Lambda `smoke-hook` (serverless): CodeDeploy `AfterAllowTestTraffic` hook runs health + API checks against the **test listener** (green only) and reports success/failure | `aws lambda invoke` test event works; logs in CloudWatch |
| 6.2 | `release.yml` part 3: `deploy-prod` (environment `production` = manual approval) → `cosign verify` → register the new task def with the image digest → `aws deploy create-deployment` with an appspec → `aws deploy wait deployment-successful` | green; `/api/health` on the ALB shows the new SHA |
| 6.3 | Zero-downtime proof: `devops/scripts/traffic.sh` runs a curl loop at 10 req/s during the deploy and counts non-200s | **0 failed requests** across the whole deploy |
| 6.4 | Canary proof: during the bake window, ~20% of users (distinct cookie jars in traffic.sh) get the new version via the `x-app-version` header | traffic.sh tally ≈ 80/20; each simulated user sees one version consistently (sticky) |
| 6.4b | Bake-window alarms: 5xx rate, p95 latency, unhealthy hosts, app `level=error` log metric filter, client JS error metric (`POST /api/client-errors`) | all 5 alarms exist and are attached to the deployment group |
| 6.4c | 🔴 **Manual mid-bake revert**: during 20%, run `devops/scripts/rollback.sh` (`aws deploy stop-deployment --auto-rollback-enabled`) | 100% back on blue in < 60 s; traffic.sh 0 errors; status `Stopped` + rollback deployment created |
| 6.4d | 🔴 **Late bug after promotion**: promote to 100%, then roll back within the blue retention window | traffic flips back to the still-running blue in < 60 s (no rebuild) |
| 6.4e | 🔴 **Bug found after retention**: `gh workflow run rollback.yml -f sha=<previous>` | the previous **signed** digest is redeployed through the same 20% canary; `cosign verify` passes |
| 6.5 | 🔴 Hook failure: a build whose `/readyz` fails on green | the hook fails → CodeDeploy stops → traffic never shifted → blue untouched |
| 6.6 | 🔴 Alarm rollback: a build with `CHAOS_ERROR_RATE=0.3` (env flag injects 500s) | the 5xx alarm fires during the canary → **automatic rollback** → users back on blue in under 1 min; CodeDeploy status `Stopped/RolledBack` |
| 6.7 | Manual rollback: `rollback.yml` (`workflow_dispatch`, input = previous SHA) + `devops/scripts/rollback.sh` | `gh workflow run rollback.yml -f sha=...` → previous version live |
| 6.8 | 🔴 Self-heal: `aws ecs stop-task` on a running task | ECS starts a replacement; ALB never routes to the dead task; traffic.sh 0 errors |
| 6.9 | EventBridge → Lambda `notifier` → Discord webhook for deploy start/success/rollback | message arrives in Discord |

**Phase gate:** bad releases are blocked or rolled back automatically, with evidence of 0 user-facing errors.

---

## PHASE 7 — Ephemeral preview environments (stretch, high wow factor)
Goal: every PR gets its own live URL, which disappears when the PR closes.

| ID | Do | Verify ✅ |
|---|---|---|
| 7.1 | `preview.yml` on PR open/sync: build image → run on the on-prem runner as compose project `pr-<n>` on port `4000+n`, exposed through a Cloudflare Tunnel / `cloudflared` quick tunnel (free HTTPS URL) | bot comment on the PR with the URL; URL loads the PR version |
| 7.2 | On PR closed: `compose down -v`, remove images, update the comment "Preview destroyed" | `docker ps` has no `pr-<n>`; URL dead |
| 7.3 | Reaper: nightly job kills previews older than 48 h | dry-run lists stale previews |
| 7.4 | 🔴 Preview of a PR that fails the gate | preview is **not** created (depends on the gate jobs) |

Ruling: previews run on-prem (free, fast) instead of per-PR Fargate stacks (slow, costly). An optional `PREVIEW_TARGET=aws` path is documented, not built.

---

## PHASE 8 — Observability & operations
Goal: see the system breathing; alarms drive actions.

| ID | Do | Verify ✅ |
|---|---|---|
| 8.1 | `devops/monitoring/docker-compose.yml`: Prometheus + Grafana (provisioned datasource + dashboard JSON in git) | Grafana at :3000 shows request rate, errors, latency, ws clients, version |
| 8.2 | Prometheus scrapes staging locally and prod via the ALB `/metrics` (token-protected) | targets `UP` in the Prometheus UI and `curl :9090/api/v1/targets` |
| 8.3 | CloudWatch dashboard as code (Terraform): ALB requests/5xx/latency, ECS CPU/mem, deployments | `aws cloudwatch get-dashboard` OK |
| 8.4 | Structured JSON logs from the backend (level, route, latency, version) | `aws logs tail /ecs/miro-api --follow` shows JSON lines |
| 8.5 | DORA metrics script (`devops/scripts/dora.sh`): deploy frequency, lead time, change failure rate, MTTR from `gh run list` + CodeDeploy history | prints a 4-metric table |
| 8.6 | 🔴 Trigger an alarm with traffic.sh + chaos flag | alarm state ALARM → SNS → Discord |

---

## PHASE 9 — Documentation, viva prep, rehearsal
Goal: every judge question gets an exact, confident answer.

| ID | Do | Verify ✅ |
|---|---|---|
| 9.1 | Complete `02-pipeline-stages.md`: per stage: purpose, tool, file, failure behaviour, sample log | every workflow job is covered |
| 9.2 | Complete `03-glossary-viva.md`: ≥ 60 terms, each with a 1-line definition, "why we used it", and "where in our repo" | grep count ≥ 60; each has all 3 fields |
| 9.3 | Rubric map: each competition requirement → our implementation → file → demo moment | every rubric line has an entry |
| 9.4 | Architecture diagrams (Mermaid) + ADRs (Fargate vs EKS, GH Actions vs Jenkins, SQLite limit, on-prem previews) | render in GitHub |
| 9.5 | `05-demo-runbook.md`: exact commands, timings, who speaks, fallback per act | dry run follows it word for word |
| 9.6 | Record a full successful demo run (screen video) as the offline fallback | video file exists |
| 9.7 | 3 timed rehearsals (incl. one with Wi-Fi off → fallback) | each < time limit; issues fixed |
| 9.8 | Mock viva: 40 likely questions answered without notes | ≥ 90% correct |
| 9.9 | Demo day: `terraform apply` 2 h before, smoke, pre-warm caches; `terraform destroy` after | budget intact |

---

## Live-demo script (summary; full version in 05-demo-runbook.md)
1. **Gate blocks bad code**: PR with a failing test + leaked key → red, merge blocked.
2. **Preview**: good PR (change the title colour live, chosen by the judges) → preview URL in the PR.
3. **Signed build**: merge → show the digest, SBOM, `cosign verify`.
4. **20% canary, zero downtime**: approve prod → live 80/20 tally, 0 errors → a judge says "revert" → `rollback.sh` → 100% old version in seconds.
5. **Chaos**: deploy a chaos build → alarm → auto-rollback; `ecs stop-task` → self-heal. Discord pings throughout.

## Must-have vs stretch
- **Must**: P0–P6, P9 (this alone covers the full rubric).
- **Stretch**: P7 previews, P8 Grafana/DORA, Litestream S3 backup, OPA/Conftest policy-as-code, Dependabot/Renovate auto-merge.
