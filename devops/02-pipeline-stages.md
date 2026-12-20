# Pipeline Stages Reference

All workflows live in `.github/workflows/` and are validated with `actionlint`. Every push to `main` passes through the full gate before touching production.

## Workflow Inventory

| Workflow | Trigger | Runner | Purpose |
|---|---|---|---|
| `.github/workflows/pr-gate.yml` | `pull_request` → `main` | GitHub-hosted (`ubuntu-latest`) | Required 6-check quality & security gate blocking bad merges (`enforce_admins=true`) |
| `.github/workflows/preview.yml` | `pull_request` open/sync/close | GitHub-hosted gate → **on-prem** `miro-onprem-staging` | Ephemeral `pr-<n>` stack on `:4000+<n>`, PR URL comment, auto-destroy on close |
| `.github/workflows/release.yml` | `push` → `main` (ignores `*.md`/`evidence/**`) | GitHub-hosted + **on-prem** + `production` env | Build once → Trivy → Syft → ECR digest → Cosign sign → staging → 20% canary prod |
| `.github/workflows/infra.yml` | PR/push touching `devops/infra/**`, `workflow_dispatch` | GitHub-hosted (OIDC `miro-m01-gha-infra`) | `terraform fmt/validate/plan` (PR comment) + `production`-gated `apply`/`destroy` |
| `.github/workflows/rollback.yml` | `workflow_dispatch` | GitHub-hosted (`production` env) | Post-retention rollback to any prior Cosign-verified ECR digest via `Canary20Percent` |

---

## Stage-by-Stage Breakdown

### 1. Trigger, Routing & Concurrency
- **How:** `on:` events, `paths-ignore` for docs/evidence, `concurrency: cancel-in-progress: true` on PR workflows (disabled on `release.yml` and `infra.yml` so deploys/applies never cancel mid-flight).
- **Real proof:** PR #16 (`docs/phase4-complete`) skipped redundant ECR builds cleanly.

### 2. Lint & Static Analysis (`pr-gate.yml` → `lint`)
- **Tools:** ESLint (`npm run lint`), TypeScript (`npx tsc --noEmit`), `hadolint` on all 3 Dockerfiles, `actionlint` on workflow YAML.
- **Failure mode:** Any error fails `lint` and locks the PR merge button.
- **Sample timing:** `~25–34s` with npm cache.

### 3. Unit & Integration Tests (`pr-gate.yml` → `test`)
- **Tools:** `node --test` (`npm test` — 14 suites covering DSL, layout, blueprints, markdown export, and live stdio MCP server round-trip).
- **Failure mode:** Proven on **PR #7** — intentional failing assertion failed in `20s`, `gh pr merge 7` exited `1` ([evidence/phase2/negative-test-checks.txt](evidence/phase2/negative-test-checks.txt)).

### 4. Security Gate (`pr-gate.yml` → `security`)
- **Tools:** `gitleaks` (git diff secret scan), `actions/dependency-review-action@v4` (blocks newly added HIGH/CRITICAL CVEs), `npm audit` report.
- **Real catches:** Pre-commit `gitleaks` caught hardcoded base64 `Sec-WebSocket-Key`; Dependency Review blocked PR #6 on **`cross-spawn@7.1.0` (`GHSA-w3gc-668g-rf8f`, HIGH)** until patched to `7.1.2`.

### 5. Container Build Matrix (`pr-gate.yml` → `docker-build`)
- **Tools:** `docker/build-push-action@v6` matrix over `[web, api, mcp]` (`push: false`) with `type=gha` layer cache.
- **Sample timing:** `~20–30s` (`api`/`mcp`), `~1m45s` (`web`) warm cache.

### 6. Immutable Build, Scan, SBOM & Keyless Sign (`release.yml` → `build-sign-push`)
- **Auth:** GitHub OIDC → `arn:aws:iam::119826413226:role/miro-m01-gha-deploy` (**0 static AWS keys** in `gh secret list`).
- **Steps:** Build once tagged `sha-<7>` → **Trivy** scan (`HIGH,CRITICAL`, `--ignore-unfixed --exit-code 1`) → **Syft** SPDX JSON SBOM → push to **Amazon ECR** (`IMMUTABLE` tags) → **Cosign** keyless sign (`.sig`) + SBOM attestation (`.att`).
- **Real proofs:** `cosign verify` returned `Verified OK` (3.5); re-push rejected by ECR (3.6); `node:18.0.0-alpine` blocked by Trivy (3.7); unsigned image rejected with exit `10` (3.8).

### 7. Hybrid On-Prem Staging (`release.yml` → `deploy-staging` → `post-staging-gate`)
- **Runner:** Self-hosted `miro-onprem-staging` (labels `[self-hosted, onprem, staging]`).
- **Steps:** Pull ECR images **by `@sha256` digest** → `docker compose -p miro-staging up -d --wait` → reload nginx (`resolver 127.0.0.11 valid=1s`) → retry `/api/health` → run `devops/scripts/smoke.sh` (12 checks incl. board CRUD, version header match, WebSocket `101`).
- **Failure mode:** Auto-restores `.env.prev` + previous compose/nginx config and fails job so prod never runs. Proven on **PR #12** (`CHAOS_READY_FAIL=1` restored healthy `sha-bcea3ca`).

### 8. Production 20% Canary, Hooks & Rollback (`release.yml` → `deploy-prod`)
- **Gate:** GitHub Environment `production` + FinOps idle guard (skips cleanly with `::notice::` if prod stack is torn down).
- **Steps:** `cosign verify` signed digest → register new ECS task revision → CodeDeploy **`miro-m01-Canary20Percent`**:
  1. `0%` real users: `miro-m01-smoke-hook` Lambda runs `AfterAllowTestTraffic` against ALB test listener `:8080`.
  2. `20%` real users (sticky `lb_cookie` `3600s`) for `bake_minutes` watching 4 CloudWatch alarms (`alb-5xx`, `web-unhealthy-hosts`, `alb-p95-latency`, `api-error-logs`).
  3. Clean bake → `100%` promotion while blue tasks stay alive for `blue_retention_minutes`.
  4. Breach or manual `rollback.sh` → instant rollback to blue; EventBridge → `miro-m01-notifier` Lambda logs every transition (+ Discord if webhook configured).
- **Real proofs:** `TOTAL=60 ERRORS=0 STICKY_FLIPS=0` (`83.3% / 16.7%`); manual revert `d-WIVZTU0HN`; alarm auto-rollback `d-YG8XXD0HN` (~20s); ECS self-heal (~16s).

### 9. Infrastructure as Code (`infra.yml`)
- **Tools:** Terraform `1.11+` (S3 remote state + native lockfile), OIDC `miro-m01-gha-infra`.
- **PR:** posts full `terraform plan` comment; **drift check:** `terraform plan -detailed-exitcode` exited `2` when `desiredCount` changed `1→2` out-of-band.
