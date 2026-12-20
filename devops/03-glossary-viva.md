# MiroM01 DevOps — Viva Glossary

Exact definitions, **why we used it**, and **where it lives in our repo**. Updated at the end of every phase.

## Phase 0 — Foundations & Access
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **IAM User (least daily privilege)** | Named AWS identity for CLI/API use instead of the root account. | Root keys can't be scoped or safely rotated; MFA protects root. | AWS account `119826413226` (`miro-devops-cli`) |
| **AWS Budget Alarm** | Automated cost threshold alert (actual & forecasted). | Protects limited `$96.85` credits from runaway bills. | `miro-m01-monthly-10usd` |
| **CLI-first / Pipeline-as-Code** | Everything configured via versioned scripts and CLIs, not GUI clicks. | Reproducible, auditable, reviewable in PRs, fast to rebuild. | `Makefile`, `devops/scripts/` |
| **Agent Toolkit / MCP** | Model Context Protocol bridge giving AI tooling sandboxed AWS docs & CLI rules. | Grounds every AWS command in current docs & audit rules. | `AGENTS.md`, `~/.gemini/settings.json` |

## Phase 1 — Containerization & Service Health
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **Container** | Lightweight isolated user-space process sharing the host OS kernel. | Identical runtime on laptop, staging, and AWS ECS with far less overhead than a VM. | `Dockerfile.web`, `Dockerfile.api`, `Dockerfile.mcp` |
| **Docker Image** | Immutable, layered filesystem snapshot containing an app and its runtime. | Guarantees "build once, run anywhere" without dependency drift. | `miro-m01-{web,api,mcp}` |
| **Multi-stage Build** | Dockerfile with separate build and runtime stages, copying only final artifacts. | Shrinks image size and removes compilers/devDeps from production attack surface. | `Dockerfile.web`, `Dockerfile.api`, `Dockerfile.mcp` |
| **Non-root Container** | Running container processes under an unprivileged numeric UID (`1001:1001`). | Limits blast radius if the app is compromised. | `USER 1001:1001` in all 3 Dockerfiles |
| **`.dockerignore`** | Exclusion list sent to the Docker daemon before building. | Keeps build context small and prevents leaking `.env` or `.git` into images. | `.dockerignore` |
| **Docker Compose** | Declarative multi-container runner for local, staging, and preview environments. | Mirrors our 3-service production split locally with one command (`make up`). | `docker-compose.yml` |
| **Named Volume** | Docker-managed persistent storage mounted into a container. | Keeps SQLite data across container restarts/rebuilds. | `miro_data:/data` |
| **Liveness Probe (`/healthz`)** | Endpoint reporting whether the process itself is alive. | Lets Docker/ECS detect hung processes and restart them. | `server/local-backend.mjs`, `app/api/health/route.ts`, `mcp/miro-mcp.mjs` |
| **Readiness Probe (`/readyz`)** | Endpoint reporting whether the service can handle real traffic (DB reachable). | Prevents routing traffic to a container before dependencies are ready. | `server/local-backend.mjs` |
| **Metrics Endpoint (`/metrics`)** | Prometheus text exposition of request count, errors, latency, and active WS clients. | Gives observability tools real numbers to graph and alert on. | `server/local-backend.mjs` |
| **Smoke Test** | Fast post-deploy check verifying critical paths work end-to-end. | Catches broken deploys immediately (HTTP, CRUD, WebSocket upgrade). | `devops/scripts/smoke.sh` |
| **Hadolint** | Static linter for Dockerfiles checking best practices and security rules. | Fails bad container patterns before building images. | `Makefile` (`lint`) |
| **Self-healing (`restart: unless-stopped`)** | Automatic container restart policy on crash/kill. | Restores availability automatically without human intervention. | `docker-compose.yml` |
| **Next.js Standalone Output** | Minimal self-contained `server.js` bundle with only traced runtime deps. | Avoids shipping the entire `node_modules` folder in the web image. | `next.config.mjs` |
| **Chaos Flag (`CHAOS_ERROR_RATE` / `CHAOS_READY_FAIL`)** | Off-by-default env toggles that simulate failures. | Lets us prove failed smoke tests and auto-rollback live on stage without messy hacks. | `server/local-backend.mjs` |

## Phase 2 — Source Control & CI Security Gate
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **Trigger (`on:`)** | Event that starts a CI/CD workflow (PR, push, dispatch, cron). | Ensures every PR is automatically checked before merging. | `.github/workflows/pr-gate.yml` |
| **Runner** | Machine that executes workflow jobs (GitHub-hosted or self-hosted). | Runs checks cleanly in isolated environments; hybrid later adds our on-prem runner. | `runs-on: ubuntu-latest` |
| **Job / Step** | Job is an isolated runner execution; steps are sequential commands inside it. | Parallel jobs (`lint`, `test`, `security`, `docker-build`) keep PR feedback fast. | `.github/workflows/pr-gate.yml` |
| **Concurrency** | Cancels older in-flight runs on the same PR when new commits arrive. | Saves CI minutes and avoids stale check results. | `concurrency:` block |
| **Build Cache (`type=gha`)** | Reuses unchanged npm and Docker layers between CI runs. | Cut build time from minutes to ~20–30s for `api` and `mcp`. | `actions/setup-node`, `docker/build-push-action` |
| **Matrix Strategy** | Runs the same job template across multiple inputs in parallel. | Builds `web`, `api`, and `mcp` simultaneously without duplicating YAML. | `matrix.service` |
| **Branch Protection** | Server-side rules blocking direct pushes, force pushes, and red merges. | Even admins can't merge broken code into `main` (`enforce_admins: true`). | GitHub `main` protection |
| **Pre-commit Hook** | Local script run before `git commit` completes. | Shift-left: catches secrets on the laptop before they ever hit GitHub. | `.githooks/pre-commit` |
| **Gitleaks** | Secret scanner inspecting diffs/history for keys, tokens, and high-entropy strings. | Stops credential leaks before commits or merges. | `.githooks/pre-commit`, `pr-gate.yml` |
| **Dependency Review** | PR diff scanner blocking newly introduced HIGH/CRITICAL CVEs. | Caught real `cross-spawn@7.1.0` (`GHSA-w3gc-668g-rf8f`) on PR #6. | `actions/dependency-review-action@v4` |
| **Dependabot** | Automated bot opening PRs to fix vulnerable or outdated packages. | Continuously reduces supply-chain risk (5 PRs auto-opened). | GitHub Security + `.github/dependabot.yml` |
| **CODEOWNERS** | File mapping paths to required reviewers. | Routes pipeline/IaC/Dockerfile changes to the DevOps owner. | `.github/CODEOWNERS` |
| **Actionlint** | Static validator for GitHub Actions YAML syntax and expressions. | Catches workflow bugs locally before pushing. | `Makefile`, `pr-gate.yml` |
| **Shift-left** | Moving quality and security checks as early as possible in the SDLC. | Fixing a bug on a laptop/PR is 10x cheaper than in production. | pre-commit + PR gate |

## Phase 3 — Immutable Build, Scan, SBOM, Sign, Registry
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **OIDC Keyless Federation** | Short-lived AWS STS credentials exchanged for a GitHub Actions JWT (`AssumeRoleWithWebIdentity`). | Zero static `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` secrets anywhere in GitHub. | `devops/infra/modules/iam-oidc/`, `.github/workflows/release.yml` |
| **Immutable OIDC Subject (`sub`)** | GitHub claim format embedding numeric owner/repo IDs (`repo:moazm01@249240045/MiroM01@1476014759:*`). | Prevents repo-rename takeover attacks; trust policy explicitly allows both standard and immutable `sub` claims. | `devops/infra/modules/iam-oidc/main.tf` |
| **Amazon ECR** | AWS private OCI container registry integrated with IAM and ECS. | Stores `miro-m01-{web,api,mcp}` images with AES256 encryption, scan-on-push, and lifecycle retention (15 images). | `devops/infra/modules/ecr/` |
| **Immutable Image Tags** | Registry setting (`IMMUTABLE`) rejecting overwrites to an existing tag like `sha-f7fedbb`. | Guarantees a commit SHA tag cannot be silently mutated after signing or testing. | `devops/infra/modules/ecr/main.tf` |
| **Image Digest (`@sha256:...`)** | Content-addressable SHA-256 hash of the image manifest. | Proves the exact byte-identical image built in CI is what runs in staging and production. | `.github/workflows/release.yml`, `devops/04-build-log.md` |
| **Trivy** | Container and OS/language vulnerability scanner. | Blocks `HIGH`/`CRITICAL` fixable CVEs **before** pushing to ECR (`--ignore-unfixed --exit-code 1`). | `.github/workflows/release.yml` |
| **SBOM (Syft SPDX JSON)** | Machine-readable Software Bill of Materials listing every OS & npm package in an image. | Enables instant vulnerability auditing and regulatory supply-chain traceability. | `.github/workflows/release.yml` (`sbom-*.spdx.json`) |
| **Cosign Keyless Signing & Attestation** | Sigstore tool minting ephemeral Fulcio certificates via GitHub OIDC and attaching `.sig` + `.att` to OCI images. | Proves images and SBOMs originated from `moazm01/MiroM01` `release.yml` without managing private signing keys. | `.github/workflows/release.yml`, `cosign verify` |
| **Rekor Transparency Log** | Public immutable append-only ledger recording every Sigstore signing event. | Allows offline/laptop verification (`cosign verify`) against trusted inclusion proofs. | `devops/evidence/phase3/3.5-cosign-verify.txt` |
| **Terraform Bootstrap** | Separate root module provisioning persistent state bucket, ECR, and OIDC roles (`project = "miro-m01-bootstrap"`). | Survives production `terraform destroy` cycles while keeping remote state encrypted and versioned. | `devops/infra/bootstrap/` |

## Phase 4 — On-Prem Staging & Hybrid Runner
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **Self-hosted Runner** | Dedicated agent on our own machine executing GitHub Actions jobs. | Forms the on-prem half of our hybrid model and deploys to local Docker staging for `$0`. | `miro-onprem-staging`, `.github/workflows/release.yml` |
| **GitHub Environments** | Named deployment targets (`staging`, `production`) supporting protection rules and approvals. | Enforces manual approval gate before production deploys while allowing automatic staging deploys. | GitHub `staging` / `production` envs |
| **Same-origin Reverse Proxy** | Single entry point routing `/` to `web`, `/api` & `/ws` to `api`. | Mirrors AWS ALB path routing locally and eliminates CORS/hardcoded port bugs behind tunnels or load balancers. | `devops/nginx/default.conf` |
| **Dynamic DNS Resolver (Nginx)** | `resolver 127.0.0.11 valid=1s` with variable `proxy_pass`. | Prevents `502` errors from stale container IPs when Docker recreates upstream containers. | `devops/nginx/default.conf` |
| **Digest-pinned Deployment** | Deploying `repo@sha256:...` instead of mutable tags. | Guarantees the exact signed image artifact that passed staging smoke tests is promoted to prod. | `docker-compose.staging.yml` |
| **Workflow `paths-ignore`** | Skip CI/release triggers when only docs or evidence change. | Prevents wasting 6-minute ECR builds on Markdown-only PRs. | `.github/workflows/release.yml` |

## Phase 5 — Production AWS Infrastructure as Code
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **Terraform Remote State & Native Lockfile** | Encrypted S3 state file with `use_lockfile = true` preventing concurrent writes. | Team-safe IaC state without DynamoDB table cost. | `devops/infra/prod/versions.tf` |
| **VPC / Public Subnets / IGW** | Isolated virtual network spanning 2 AZs with Internet Gateway routing. | High-availability foundation with zero NAT gateway cost (`~$33/mo` saved). | `devops/infra/modules/network/` |
| **Security Group Chaining** | ECS task SG accepts inbound traffic **only** from `alb_sg`. | Defense-in-depth: containers cannot be hit directly from the internet. | `devops/infra/modules/network/main.tf` |
| **ECS Fargate** | Serverless container compute managed by AWS (Firecracker microVMs). | Zero EC2 patching, free control plane (vs `~$73/mo` EKS), native CodeDeploy blue/green. | `devops/infra/modules/ecs/` |
| **ALB Weighted Forward & Stickiness** | L7 load balancer splitting traffic between blue/green target groups with `lb_cookie` stickiness. | Keeps each user on one version during the 20% canary bake window. | `devops/infra/modules/alb/main.tf` |
| **Test Listener (`:8080`)** | Secondary ALB listener pointed solely at the `green` target group. | Lets pre-traffic smoke hooks validate green at 0% real-user exposure. | `devops/infra/modules/alb/main.tf` |
| **CodeDeploy `TimeBasedCanary`** | Custom deployment config shifting 20% of traffic, waiting `bake_minutes`, then promoting to 100%. | Catches real-world bugs on 1-in-5 users before full rollout. | `devops/infra/modules/codedeploy/main.tf` |
| **Blue Retention Window** | `terminationWaitTimeInMinutes` keeping old blue tasks alive after 100% shift. | Instant traffic-flip rollback if a late bug appears post-promotion. | `devops/infra/modules/codedeploy/main.tf` |
| **Single-Writer Stateful Fallback** | Canarying stateless `web` across blue/green while both hit one SQLite `api` service. | Avoids SQLite WAL corruption and split-brain data loss during reverts. | `devops/infra/modules/ecs/main.tf` |
| **CloudWatch Alarms** | Metric thresholds (`5xx`, `UnHealthyHostCount`, `p95`, JSON error logs) wired to CodeDeploy. | Turns observability directly into automated rollback triggers. | `devops/infra/modules/alarms/` |
| **Infrastructure Drift** | Real cloud state diverging from Terraform code after a manual console change. | Detected via `terraform plan -detailed-exitcode` (`exit 2`, `desired_count: 2 -> 1`). | `devops/evidence/phase5/5.2-5.9-verify.txt` |
| **FinOps / Ephemeral Prod** | Provisioning prod via IaC before demos and running `terraform destroy` after. | Keeps total AWS spend pennies per session inside `$10/mo` budget. | `devops/07-cost-and-teardown.md` |

## Phase 6 — Progressive Delivery, Serverless Hooks & Self-Healing
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **Blue/Green Deployment** | Runs new version (`green`) alongside live version (`blue`) and switches traffic atomically. | Zero downtime and instant rollback because `blue` remains alive. | `devops/infra/modules/codedeploy/` |
| **Lifecycle Hook (`AfterAllowTestTraffic`)** | Lambda executed against the test listener (`:8080`) before real users hit `green`. | Blocks broken releases at 0% real-user exposure. | `devops/infra/modules/lambdas/src/smoke_hook.py` |
| **Sticky Canary** | Cookie-pinned weighted routing (`lb_cookie`, `3600s`) during the 80/20 bake. | Prevents users from flipping between UI versions across requests (`STICKY_FLIPS=0`). | `devops/scripts/traffic.sh`, `modules/alb/` |
| **Auto-Rollback (`ALARM_ACTIVE`)** | CodeDeploy automatically halts and reverts when any bound CloudWatch alarm fires. | Protects users within seconds (`d-YG8XXD0HN`) without waiting for humans. | `devops/evidence/phase6/6.6-6.9-auto-rollback-selfheal.txt` |
| **Manual Revert (`rollback.sh`)** | One-command `stop-deployment --auto-rollback-enabled` for mid-bake aborts. | Lets an operator or judge revert 20% canary in seconds. | `devops/scripts/rollback.sh` |
| **Post-Retention Rollback (`rollback.yml`)** | Workflow redeploying any prior Cosign-verified ECR digest via `Canary20Percent`. | Safe rollback even after blue tasks have terminated. | `.github/workflows/rollback.yml` |
| **EventBridge + Lambda Notifier** | Serverless event router logging CodeDeploy/Alarm state changes (and optional Discord webhook). | Pay-per-ms (`$0`) real-time deployment audit trail and alerting. | `devops/infra/modules/lambdas/src/notifier.py` |
| **Self-Healing (`desiredCount` reconciliation)** | Orchestrator automatically replaces killed or crashed tasks to match desired state. | Killed ECS task replaced automatically in ~16s (`aws ecs stop-task`). | `devops/evidence/phase6/6.6-6.9-auto-rollback-selfheal.txt` |

## Phase 7 & 8 — Ephemeral Previews, Observability & DORA
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **Ephemeral Preview Environment** | Temporary isolated stack (`pr-<n>`) spun up per PR and destroyed on close. | Reviewers/judges test live URLs without polluting staging or paying AWS bills. | `.github/workflows/preview.yml`, `docker-compose.preview.yml` |
| **Preview Reaper** | Scheduled/CLI script deleting stale preview stacks older than 48h. | Prevents orphaned containers and volumes from consuming disk/RAM. | `devops/scripts/preview-reaper.sh` |
| **Prometheus** | Pull-based time-series metrics database scraping `/metrics` every 10s. | Open-source, `$0` on-prem telemetry feeding Grafana dashboards. | `devops/monitoring/prometheus.yml` |
| **Grafana Provisioning** | Dashboards and datasources committed as JSON/YAML and auto-loaded at boot. | Reproducible observability-as-code — zero manual UI clicks. | `devops/monitoring/grafana/` |
| **CloudWatch Dashboard as Code** | AWS metrics dashboard declared inside Terraform (`aws_cloudwatch_dashboard`). | Recreated automatically with every `terraform apply`. | `devops/infra/modules/dashboard/` |
| **DORA Metrics** | Industry-standard delivery KPIs: Deploy Frequency, Lead Time, Change Failure Rate, MTTR. | Proves pipeline effectiveness with objective engineering numbers. | `devops/scripts/dora.sh` |

## Competition Rubric & Core Concepts
| Term | Definition | Why we used it | Where |
|---|---|---|---|
| **Virtualization vs Containerization** | VMs virtualize hardware with a guest OS; containers share host kernel in isolated namespaces; Fargate runs containers inside **Firecracker microVMs**. | Combines VM-grade tenant isolation with container speed and low overhead. | `modules/ecs/`, `Dockerfile.*` |
| **Hybrid Cloud** | Combines private/on-prem infrastructure with public cloud connected by secure automation. | On-prem runner/staging/previews/Grafana (`$0`) + AWS prod SaaS. | `08-architecture-adrs-rubric.md` |
| **SaaS (Software as a Service)** | Multi-user app delivered over HTTP without users installing or patching servers. | MiroM01 served behind ALB with automated updates & zero downtime. | `modules/alb/`, `modules/ecs/` |
| **Microservices** | Splitting an app into independently buildable/deployable services communicating over network APIs. | `web`, `api`, and `mcp` build, scale, and deploy independently. | `Dockerfile.{web,api,mcp}` |
| **Serverless Computing** | Event-driven compute with no server management and pay-per-ms billing. | Ideal for glue tasks (`smoke-hook`, `notifier`); honest non-fit for SQLite/WS. | `modules/lambdas/` |
| **GitOps** | Git is the single source of truth for app code, pipelines, infra, and dashboards. | Every change flows through PRs; drift detected via `terraform plan`. | `.github/workflows/`, `devops/infra/` |
| **SLSA / Supply-Chain Security** | Framework ensuring artifacts are built hermetically, scanned, attested (SBOM), and signed. | Blocks tampered or vulnerable images before reaching staging or prod. | `release.yml`, `cosign`, `syft`, `trivy` |
| **MTTR (Mean Time to Recovery)** | Average time to restore service after an incident. | Dropped to ~20s via auto-rollback (`d-YG8XXD0HN`) and ~16s self-heal. | `devops/scripts/dora.sh`, `06-failure-tests.md` |
| **Expand / Contract Pattern** | Two-step backward-compatible DB schema change (add new column before removing old). | Keeps old blue and new green versions compatible during a 20% canary. | `.github/pull_request_template.md` |
| **Artifact** | Immutable output produced by a build stage (image digest, SBOM, test report). | Same artifact promoted staging → prod instead of rebuilding. | ECR `@sha256`, `sbom-*.spdx.json` |
| **Secret Management** | Never committing credentials; using short-lived federated tokens or SSM Parameter Store. | Zero static AWS keys in GitHub (`gh secret list` empty). | `modules/iam-oidc/`, `.githooks/pre-commit` |
| **SDLC (DevOps Loop)** | Continuous Plan → Code → Build → Test → Release → Deploy → Operate → Monitor cycle. | Every single phase is automated and traceable from commit to dashboard. | `08-architecture-adrs-rubric.md` |
