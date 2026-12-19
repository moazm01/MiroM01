# MiroM01 — Zero-Downtime GitOps Pipeline: Master Blueprint

> Status: PLAN (nothing built yet). Goal: win the COMSATS DevOps competition with a pipeline that is CLI-driven, fully automated, demonstrably safe, and cheap enough for limited AWS credits.

---

## 0. First-principles: what is a CI/CD pipeline *for*?

A pipeline is a **machine that converts a git commit into running production software, and refuses to do so if the commit is unsafe**. Everything reduces to 4 questions:

| Question | Pipeline answer |
|---|---|
| Is this change **correct**? | lint, type-check, unit/integration tests |
| Is it **safe**? | secret scan, dependency scan, SAST, image scan, IaC scan |
| Is it **reproducible & trusted**? | immutable build once, tagged by git SHA, signed, SBOM |
| Can we **ship and undo** it without users noticing? | blue/green + canary + health checks + auto-rollback |

Our judges' rubric (cloud, virtualization, containers, IaC, SCM, CI/CD, microservices, serverless, monitoring, SDLC) maps onto these 4 questions. The design below hits every rubric item *with a reason*, not as buzzword bingo.

---

## 1. Ground truth about MiroM01 (what we actually have)

Found by inspecting the repo:

| Fact | Consequence for design |
|---|---|
| Next.js 16 frontend (`:3100`) + separate Node backend `server/local-backend.mjs` (SQLite + WebSocket, `:3101`) + optional MCP server (`:3102`) | **Natural microservices split: `web`, `api`, `mcp`** → 3 container images |
| Tests: `node --test` (`npm test`), lint: `npm run lint`, build: `npm run build` | Stages 2–3 work today, zero new tooling |
| Binds to `127.0.0.1` | Must become `0.0.0.0` via env var inside containers (first code change) |
| **State = SQLite file** (`data/miro.db`, WAL) | ⚠️ Biggest design risk. WAL does **not** work on NFS/EFS and two blue/green copies can't share one file. See §9 |
| Only workflow is `update-readme.yml`; no Dockerfile, no CI | Greenfield — we build everything |
| `origin` = `github.com/moazm01/MiroM01` | GitHub Actions + `gh` CLI is the obvious CI engine |
| Local box has `docker`, `gh`, `git`, `node`; **no** `aws`, `terraform` | We install: AWS CLI v2, Terraform (or OpenTofu), cosign, trivy, act (all CLI, all free) |

---

## 2. Architecture stack (decisions + why)

| Layer | Choice | Why (viva answer) | Alternative rejected |
|---|---|---|---|
| **SCM** | Git + GitHub, trunk-based, protected `main`, PRs, CODEOWNERS, conventional commits | Industry standard; `gh` CLI controls everything | GitLab (no reason to migrate) |
| **CI engine** | **GitHub Actions** (YAML in repo = pipeline-as-code) | Native to repo, free minutes, OIDC to AWS, huge marketplace | Jenkins (server to maintain, costs credits) |
| **Runners** | GitHub-hosted for most + **1 self-hosted runner on our own machine (on-prem)** | Gives the **hybrid** story with real substance and saves cloud credits | All-hosted (no hybrid) |
| **Container** | Docker multi-stage, non-root, distroless/alpine, healthcheck; **buildx cache** | Small, reproducible, secure | VM images (slow) |
| **Registry** | **Amazon ECR** (scan-on-push, immutable tags, lifecycle policy) + GHCR as free fallback | Private, IAM-integrated, ECS pulls natively | Docker Hub (rate limits, public) |
| **Supply chain** | **Syft** SBOM + **Trivy** scan + **cosign keyless sign** (GitHub OIDC) + verify before deploy | "Immutable build & sign": proves *this exact image* came from *this exact commit* | Unsigned `:latest` |
| **IaC** | **Terraform** (modules: network, ecr, ecs, codedeploy, alarms, lambda, iam-oidc) + S3 remote state (cheap) | Declarative, reviewable in PRs, `plan` in PR comment, `destroy` after demo saves credits | CloudFormation (more verbose), manual console |
| **Compute** | **ECS on Fargate** | Containers without managing servers; **only ECS has native CodeDeploy blue/green + canary**. EKS control plane alone ≈ \$73/mo — wastes credits | EKS (cost), EC2 (patching) |
| **Routing** | **ALB** with 2 target groups (blue/green), path rules: `/` → web, `/api,/ws` → api, sticky sessions for WebSocket; test listener `:8443` for pre-shift smoke tests | Traffic shifting is just weights on the listener | NLB (no L7 routing) |
| **Deploy engine** | **AWS CodeDeploy (ECS blue/green)** with a **custom `Canary20Percent` deployment config** (20% of real users, configurable bake window) + lifecycle hooks (Lambda smoke test) + alarm-based auto-rollback | Exactly the feature list you named | Hand-rolled scripts |
| **Serverless** (applicable parts only) | **Lambda**: (a) CodeDeploy `AfterAllowTestTraffic` smoke-test hook, (b) EventBridge → deploy/rollback notifier (Discord/Slack), (c) preview-env reaper. **S3 + CloudFront** for static assets/PWA shell | Small glue tasks = perfect serverless fit (pay per ms, ~\$0) | Lambda for the whole app (WebSocket + SQLite ≠ good fit — we say so honestly) |
| **Secrets/config** | GitHub OIDC → IAM role (**no long-lived AWS keys anywhere**); runtime secrets in SSM Parameter Store | Keys can't leak if they don't exist | Access keys in GitHub secrets |
| **Observability** | CloudWatch (logs, Container Insights, ALB 5xx/latency alarms → **drive rollback**) + on-prem **Prometheus + Grafana** (docker compose, free) scraping `/metrics` & health | Alarms are not decoration — they are the rollback trigger | Datadog (cost) |
| **Self-healing** | ECS service scheduler + container `HEALTHCHECK` + ALB health checks + CloudWatch alarm → auto-rollback | Kill a task live on stage, watch it come back | — |
| **Local/dev parity** | `docker compose` + `Makefile` (`make ci` runs the same checks locally) + pre-commit hooks (gitleaks, lint) + `act` | "Shift-left": fail on laptop before CI | — |

### Hybrid deployment model (real, not buzzword)
```
          ON-PREM (our machine / lab)                         AWS CLOUD
 ┌───────────────────────────────────────┐        ┌──────────────────────────────────┐
 │ self-hosted GH runner (build/test)    │        │ ECR  ──►  ECS Fargate (PROD)     │
 │ docker-compose STAGING + PREVIEWS     │──push─►│ ALB blue/green + CodeDeploy      │
 │ Prometheus + Grafana                  │◄─pull──│ CloudWatch, Lambda, S3/CloudFront│
 │ MiroM01 local-first instance (edge)   │        │ Terraform-managed               │
 └───────────────────────────────────────┘        └──────────────────────────────────┘
```
- **Private/on-prem:** runner, staging, PR previews, dashboards (free, our hardware).
- **Public cloud:** production SaaS, registry, traffic management.
- **Why hybrid is genuinely right for MiroM01:** it is a *local-first* product — edge/on-prem instances are a feature, cloud is the SaaS tier. Cost, latency, and data-sovereignty arguments all hold.

---

## 3. The pipeline (stage by stage)

```mermaid
flowchart LR
  A[Push / PR / tag] --> B[1 Trigger & route]
  B --> C[2 Lint & static analysis]
  C --> D[3 Unit + integration tests]
  D --> E[4 Security gate]
  E --> F[5 Build image once]
  F --> G[6 Scan + SBOM + sign]
  G --> H[7 Push to ECR]
  H --> I[8 Staging deploy]
  I --> J[9 Smoke + e2e tests]
  J --> K[10 Manual approval]
  K --> L[11 Prod blue/green canary]
  L --> M{Alarms OK?}
  M -- yes --> N[100% shift, retire blue]
  M -- no --> O[Auto-rollback + notify]
```

### Workflows (files in `.github/workflows/`)
| Workflow | Trigger | Purpose |
|---|---|---|
| `pr-gate.yml` | `pull_request` | Quality + security gate; blocks merge via required checks |
| `preview.yml` | PR opened/sync/closed | Ephemeral preview env; URL commented on PR; destroyed on close |
| `release.yml` | push to `main` | Build → scan → sign → push → staging → smoke → approval → prod |
| `infra.yml` | PR touching `infra/**` | `terraform fmt/validate/plan` + tfsec/checkov, plan posted to PR; apply on merge |
| `rollback.yml` | `workflow_dispatch` | One-click/CLI rollback to any previous signed SHA |
| `nightly.yml` | cron | Full dep/vuln rescan, drift detection (`terraform plan` diff), base image refresh |

### Stage detail

| # | Stage | Tools | Fails when | Evidence for logs |
|---|---|---|---|---|
| 1 | Trigger & routing | `on:` events, path filters, `concurrency` (cancel stale) | — | Run list via `gh run list` |
| 2 | Lint & static analysis | ESLint, `tsc --noEmit`, hadolint (Dockerfile), shellcheck, actionlint, `terraform fmt/validate` | any error | annotated logs |
| 3 | Tests | `npm test` (node:test), + new API integration tests against a booted backend, coverage via `c8` threshold | test fails / coverage drop | test report artifact |
| 4 | Security gate | **gitleaks** (secrets), **npm audit / OSV-scanner** (deps), **CodeQL** or Semgrep (SAST), **dependency-review-action** (PR diff), **checkov/tfsec** (IaC) | HIGH/CRITICAL finding | SARIF → GitHub Security tab |
| 5 | Build | `docker buildx` multi-stage, layer cache (`type=gha`), tag = `git SHA` (never `latest`), build once | build error | image digest |
| 6 | Scan/SBOM/Sign | Trivy image scan, Syft SBOM, **cosign sign** + attest | HIGH/CRIT CVE, signing error | SBOM + signature artifacts |
| 7 | Registry | ECR push by **digest**, immutable tags | — | ECR scan results |
| 8 | Staging deploy | on-prem `docker compose` on self-hosted runner (same image digest) | unhealthy | healthcheck logs |
| 9 | Smoke/e2e | curl health, API CRUD round trip, WebSocket handshake, (optional Playwright) | any check red | smoke report |
| 10 | Approval | GitHub **Environment protection** (required reviewer on `production`) | rejected | audit trail |
| 11 | Prod deploy | Terraform-managed ECS service + CodeDeploy blue/green; **verify cosign signature before deploy** | alarm triggers / hook fails | CodeDeploy events |
| 12 | Post-deploy | synthetic checks, CloudWatch dashboard, notification | — | Discord/Slack message |

### Deployment strategy glossary (we use all three, deliberately)
- **Rolling** → staging/on-prem compose (simple, brief overlap).
- **Blue/Green** → prod: whole new task set (green) starts beside live (blue); ALB test listener validates green first.
- **Canary** → prod traffic shift: **20% of real users → bake window watching alarms → 100%**. Bad? Shift back to blue in seconds (blue is still running). See §3.1.

### 3.1 Progressive delivery: the 20% canary with a bake window
**Goal:** a release that passed every test can still break with real users. So it reaches only **20% of users** first, stays there long enough to show real-world bugs, and can be reverted instantly at any point.

| Phase of release | Traffic | How bugs are caught | How we revert |
|---|---|---|---|
| Pre-traffic | 0% (green on test listener only) | Lambda smoke hook | Automatic: deployment stops, nobody affected |
| **Canary bake** | **20% green / 80% blue** | CloudWatch alarms: 5xx rate, p95 latency, unhealthy hosts, app error-log metric, client-side JS error metric | **Auto** if any alarm fires; **manual** anytime: `devops/scripts/rollback.sh` (`aws deploy stop-deployment --auto-rollback-enabled`) → 100% blue in seconds |
| Promoted | 100% green | same alarms | Blue is **kept alive** for a retention window (`terminationWaitTimeInMinutes`), so a rollback is still an instant traffic flip, not a rebuild |
| After retention | 100% green, blue deleted | same alarms | `rollback.yml` redeploys the previous **signed image digest** (another canary, ~minutes) |

Design details:
- **Custom deployment config** (Terraform `aws_codedeploy_deployment_config`, `TimeBasedCanary`): `percentage = 20`, `interval = var.bake_minutes`. Demo: 3–5 min. Real-world default: 60 min (verify the AWS max interval when building).
- **Sticky canary**: ALB target-group stickiness on the weighted forward action, so a user stays on the same version for the whole bake and doesn't flip between versions on each request.
- **Version visible**: `/api/health` and the UI footer show `sha-xxxx`, plus a response header `x-app-version`, so we can prove the 80/20 split live.
- **Rollback = traffic flip, not rebuild**: the old version is never stopped until the new one has proven itself.
- **⚠️ Requirement:** both versions must read and write the **same database**, or users moved back from green would lose data written during the canary. → see §9 (state ruling) and **expand/contract** (backward-compatible) DB changes.
- **Optional extra:** a feature-flag kill switch (env/SSM param) to disable one risky feature without any redeploy.

---

## 4. Live-stage demo ("take over") — 5 acts, ~10 min

| Act | What we do | What judges see | Proves |
|---|---|---|---|
| **1. Gate blocks bad code** | Open PR with (a) a broken test, (b) a vulnerable dep or fake AWS key | Required checks go red, merge button disabled, PR comment explains | Shift-left, security gate |
| **2. Ephemeral preview** | Open good PR (change app title/colour) | Bot comments a unique preview URL in ~3–4 min; close PR → env auto-destroyed | Ephemeral environments, IaC/automation |
| **3. Immutable build & sign** | Merge; show image digest, SBOM, `cosign verify` in terminal | Same digest flows staging→prod; unsigned image *refused* | Supply-chain security |
| **4. Zero-downtime canary** | Prod deploy with a `while true; curl` loop + Grafana open 20% of users on green (live 80/20 tally), 0 failed requests; judge-triggered `rollback.sh` mid-bake flips everyone back in seconds | Blue/green + canary + health checks |
| **5. Disaster → self-heal** | (a) Deploy a deliberately broken build (`/healthz` 500 or error-rate spike) → CodeDeploy **auto-rolls back**; (b) `aws ecs stop-task` → ECS replaces it | Users never see an error; Discord pings "ROLLED BACK" | Rollback, self-healing, observability |

Fallback plan: record a full successful run as video + keep a pre-warmed pipeline run; demo flag `DEMO_SAFE=1` keeps cloud costs/time bounded. Stage Wi-Fi is the #1 risk → mobile hotspot + all commands scripted in `devops/scripts/demo-*.sh`.

CLI-first control surface (every action scriptable; GUI optional):
`gh` (PRs, runs, secrets, envs, branch protection) · `aws` (ecr, ecs, deploy, logs) · `terraform` · `docker` · `cosign` · `trivy` · `act` · `make`

---

## 5. Repo layout (everything DevOps in one folder)

```
Miro/
├── .github/workflows/        # pipelines (GitHub requires this location)
├── Dockerfile.web  Dockerfile.api  Dockerfile.mcp
├── docker-compose.yml        # local/staging/preview
├── Makefile                  # make lint test scan build up demo
└── devops/
    ├── 00-BLUEPRINT.md       # this file
    ├── 01-architecture.md    # diagrams, decisions (ADRs)
    ├── 02-pipeline-stages.md # each stage explained + logs
    ├── 03-glossary-viva.md   # every term: definition + "why we used it"
    ├── 04-build-log.md       # chronological journal of every step/command/result
    ├── 05-demo-runbook.md    # stage script, timings, fallbacks
    ├── 06-failure-tests.md   # evidence: failing test blocks deploy, rollback proof
    ├── 07-cost-and-teardown.md
    ├── infra/                # terraform modules + envs
    ├── scripts/              # demo-*.sh, rollback.sh, smoke.sh, bootstrap.sh
    ├── monitoring/           # prometheus, grafana dashboards, cloudwatch alarms
    └── evidence/             # saved logs/screenshots from real runs
```

Rubric → document mapping goes in `03-glossary-viva.md`: virtualization (VMs vs containers vs Fargate microVMs/Firecracker), containerization, SaaS/hybrid models, DevOps roles (dev, ops, SRE, release/security eng — who owns which stage), SDLC phases (plan→code→build→test→release→deploy→operate→monitor), app modernization (monolith→3 services, local-first→cloud SaaS), emerging trends (GitOps, supply-chain security/SLSA, DevSecOps, ephemeral envs, OIDC keyless auth, FinOps, platform engineering).

---

## 6. Build phases (order matters — each ends with verifiable proof)

| Phase | Deliverable | Done = |
|---|---|---|
| **P0 Foundations** | Install `aws`, `terraform`, `cosign`, `trivy`; AWS account + budget alarm; branch protection | `aws sts get-caller-identity` works |
| **P1 Containerize** | 3 Dockerfiles, compose, `/healthz`, env-based host binding, `Makefile` | `make up` serves app; healthcheck green |
| **P2 CI gate** | `pr-gate.yml` (lint/test/security) + required checks | Broken PR is blocked (screenshot + log) |
| **P3 Build/sign/registry** | buildx, SBOM, Trivy, cosign, ECR push | `cosign verify` passes; vulnerable image fails |
| **P4 Staging on-prem** | self-hosted runner, compose deploy, smoke tests | Push → staging updates; smoke red blocks |
| **P5 IaC prod** | Terraform: VPC, ECR, ECS, ALB, CodeDeploy, alarms, OIDC role | `terraform apply` from zero in <15 min; `destroy` clean |
| **P6 Blue/green + canary + rollback** | CodeDeploy hooks, alarms, rollback workflow | Intentional bad deploy auto-rolls back |
| **P7 Ephemeral previews** | `preview.yml`, reaper Lambda | PR comment URL; closed PR = env gone |
| **P8 Observability** | Grafana dashboards, CW alarms, Discord notifier | Live dashboard during canary |
| **P9 Docs & viva** | Glossary, ADRs, runbook, rehearsal x3 | Dry run with stopwatch, no GUI |

Doc rule: after each phase, append to `04-build-log.md` (what, why, exact command, output/evidence).

---

## 7. AWS credit budget (estimates; verify in console)

| Item | Approx. | Strategy |
|---|---|---|
| ALB | ~\$0.03/hr (~\$20/mo) | Exists only when prod is up |
| Fargate (2 small tasks + blue/green overlap) | ~\$0.05–0.10/hr | 0.25 vCPU / 0.5 GB tasks |
| NAT Gateway | ~\$33/mo ⚠️ | **Don't create one** — public subnets + SG lockdown |
| ECR, CloudWatch, Lambda, S3 | cents | lifecycle policies |
| EKS | \$73/mo ⚠️ | not used |

**Policy:** prod = `terraform apply` only for dev bursts and the demo day; `terraform destroy` after. Staging/previews/monitoring run on-prem for \$0. Set AWS Budget alarm (e.g. \$10) **first**. Expect a few dollars total if disciplined.

---

## 8. Why this wins (differentiators vs. a typical team)
1. **Failure is the demo** — most teams show green; we show red *blocking* and auto-rollback *saving*.
2. **No static AWS keys** (OIDC), **signed images**, **SBOM** — real DevSecOps.
3. **Everything is code**: pipeline, infra, dashboards, policy; destroy-and-recreate on request.
4. **Honest engineering** — we state limits (SQLite, WebSocket) and show the modernization path.
5. **Every term has a rehearsed 2-line definition + "why we used it."**

---

## 9. Risks & rulings

| Risk | Ruling |
|---|---|
| **SQLite + blue/green/Fargate** (EFS breaks WAL; two copies diverge). **More serious now that the 20% canary serves real users for a long bake** | **Decision needed (§10):** (A) move prod data to a shared external DB (RDS Postgres free tier / DynamoDB) so blue and green share state, which is real app modernization; or (B) keep SQLite in a single, separately deployed stateful `api` service and canary only the stateless tiers, with Litestream → S3 backups. Recommended: **A** if time allows, else B. |
| WebSocket across canary split | ALB sticky sessions; WS clients auto-reconnect; shown in demo as feature |
| Pipeline slow on stage | Cache layers, path filters, pre-warmed runs; keep demo path < 6 min |
| Wi-Fi/AWS outage on stage | Local compose fallback + recorded run |
| Credits run out | Budget alarm + destroy discipline + on-prem for everything non-prod |
| Scope creep | Must-have = P0–P6 + P9. Nice-to-have = P7, P8 polish, Lambda reaper |

---

## 10. What I need from you
1. **AWS account**: region preference (suggest `ap-south-1` Mumbai or `me-central-1`; pick cheapest with Fargate+CodeDeploy), and you run `aws configure sso`/login yourself — I'll never ask you to paste secrets in chat.
2. **Competition date** + stage time limit (sets how much of P7/P8 to build).
3. OK to install `aws`, `terraform`, `cosign`, `trivy` locally (user-space, no root if possible)?
4. Is the GitHub repo `moazm01/MiroM01` OK to protect/modify (branch rules, Actions, Environments)? Is it public (free Actions + CodeQL) or private?
5. Discord/Slack for notifications (Discord webhook is free and fastest).
