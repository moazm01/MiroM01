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
