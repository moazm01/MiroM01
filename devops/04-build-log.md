# Build Log

Chronological record of every step: what, why, command, result.

| Date | Step | What / Why | Command | Result |
|---|---|---|---|---|
| 2026-12-19 | 0.1 | Created `devops/` with blueprint, execution plan, access guide | — | PASS |
| 2026-12-19 | 0.2 | Installed DevOps CLIs into user space (no sudo) so everything is scriptable | `bash devops/scripts/bootstrap-tools.sh` | PASS: aws 2.44.5, terraform 1.17.3, cosign 3.1.7, trivy 0.77.0, syft 1.58.0, gitleaks 8.30.1, hadolint 2.17.0, actionlint 1.7.12, act 0.2.99 |
| 2026-12-19 | 0.5 | Checked GitHub access | `gh auth status`; `gh repo view moazm01/MiroM01 --json visibility,viewerPermission` | PASS: logged in, scopes repo+workflow, ADMIN, PUBLIC |
| 2026-12-19 | — | Checked Docker works without sudo | `docker ps` | PASS |
| 2026-12-19 | 0.3 | AWS CLI login verified (IAM user `miro-devops-cli`, account `119826413226`, region `us-east-1`, credits `$96.85` ~1 yr left) | `AWS_PROFILE=miro aws sts get-caller-identity` | PASS |
| 2026-12-19 | 0.3b | Installed `uv` + AWS Agent Toolkit (`~/.gemini/settings.json` updated with `AWS_MCP_PROXY_PROFILES=miro`, `AGENTS.md` added with AWS rules) | `aws configure agent-toolkit --yes --region us-east-1 --profile miro`; `aws agent-toolkit list-available-skills` | PASS |
| 2026-12-19 | 0.4 | Created `$10` monthly AWS Budget alarm (`miro-m01-monthly-10usd`, alerts at 50% / 80% actual & 100% forecasted to `moazmuhammad196@gmail.com`) | `AWS_PROFILE=miro aws budgets create-budget ...` | PASS |
| 2026-12-19 | 1.1–1.3 | Added env-driven host binding (`0.0.0.0` in containers, `127.0.0.1` default locally), `x-app-version`, `/readyz`, `/metrics`, optional `CHAOS_*` flags, `ALLOWED_ORIGINS`, `app/api/health/route.ts`, `NEXT_PUBLIC_BACKEND_URL` override, and Next `output: "standalone"` | `npx tsc --noEmit && node --check server/local-backend.mjs mcp/miro-mcp.mjs` | PASS |
| 2026-12-19 | 1.4–1.8 | Wrote `.dockerignore`, `Dockerfile.web`, `Dockerfile.api`, `Dockerfile.mcp` (multi-stage, non-root `1001:1001`, HEALTHCHECK), `docker-compose.yml`. Fixed missing `lib/dsl/` copy in `Dockerfile.mcp` after first startup check caught `ERR_MODULE_NOT_FOUND`. | `hadolint Dockerfile.* && docker compose up -d --wait` | PASS (`hadolint` clean; api 250 MB, mcp 273 MB, web 364 MB; all 3 healthy) |
| 2026-12-19 | 1.9–1.10 | Wrote `Makefile` and `devops/scripts/smoke.sh` (fixed duplicate delete check & WS curl timeout handling) | `bash devops/scripts/smoke.sh http://localhost:3100 http://localhost:3101 http://localhost:3102` | PASS (11/11, incl. WebSocket 101, CRUD, metrics) |
| 2026-12-19 | 1.8p | Persistence test across container restart using named volume `miro_data:/data` | create board → `docker compose restart api` → read board → delete | PASS (`persist-check` survived restart) |
| 2026-12-19 | 1.11 | Negative test: stopped `api` and re-ran smoke test | `docker compose stop api && smoke.sh` | PASS (exited `1`, 3 passed / 5 failed) |
| 2026-12-19 | 1.12 | Note: `docker kill` marks a container manually stopped under `restart: unless-stopped` (won't auto-restart). Real self-healing is demonstrated via ECS `stop-task` in Phase 6 (and can be enabled locally with `restart: always`). | `docker inspect miro-api-1` | DOCUMENTED |
| 2026-12-20 | 2.1 | Added `.github/CODEOWNERS`, `.github/pull_request_template.md`, `.githooks/pre-commit` (gitleaks staged scan). Hook caught a hardcoded sample `Sec-WebSocket-Key` in `smoke.sh`; replaced with runtime `crypto.randomBytes(16)`. | `git config core.hooksPath .githooks` | PASS |
| 2026-12-20 | 2.2 | Created `.github/workflows/pr-gate.yml` (4 jobs: `lint`, `test`, `security`, `docker-build` matrix with GHA cache & concurrency). Verified with `actionlint`. | `actionlint .github/workflows/pr-gate.yml` | PASS |
| 2026-12-20 | 2.3 | Opened PR #6 (`devops/pipeline` → `main`). First run caught 2 real issues: multi-file `hadolint-action` arg and disabled Dependency Graph. Fixed both; enabling Dependabot surfaced 10 alerts & `dependency-review-action` caught `cross-spawn@7.1.0` (`GHSA-w3gc-668g-rf8f`). Patched to `7.1.2`. | `gh pr checks 6 --watch` | PASS (6/6 green) |
| 2026-12-20 | 2.4 | Enabled `main` branch protection via `gh api` (strict required checks for all 6 jobs, `enforce_admins: true`, no force push, no deletion) and merged PR #6 (`1e64fbe`). | `gh api repos/moazm01/MiroM01/branches/main/protection -X PUT` | PASS |
| 2026-12-20 | 2.5 | Negative test PR #7 (`test/phase2-negative-gate`): intentional failing unit test turned `test` red in 20s; `gh pr merge 7` was **refused** (`MERGE_EXIT=1`). Saved log to `devops/evidence/phase2/negative-test-checks.txt`. Closed & deleted branch. | `gh pr merge 7 --merge` | PASS (blocked) |
