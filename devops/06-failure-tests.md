# Failure & Negative Test Evidence

Every gate in our pipeline is proven to **stop bad releases**, not just pass good ones.

## Phase 1 — Container & Smoke Tests (2026-12-19)

### 1.11 Stopped API blocks smoke test ✅
- **Setup:** `docker compose stop api`
- **Command:** `bash devops/scripts/smoke.sh http://localhost:3100 http://localhost:3101 http://localhost:3102`
- **Result:** Exit code **`1`** (`3 passed, 5 failed` — failed `/healthz`, `/readyz`, `/metrics`, `x-app-version`, board create).
- **Meaning:** Any deployment where `api` fails to come up will fail the smoke stage and block promotion.

### 1.12 Container restart policy lesson (honest engineering note)
- `docker kill miro-api-1` did **not** trigger `restart: unless-stopped` because Docker treats an explicit host `docker kill` as an operator stop.
- In production (Phase 6), **AWS ECS Fargate** maintains `desiredCount` and automatically replaces killed tasks (`aws ecs stop-task`).

## Phase 2 — CI Quality & Security Gate (2026-12-20)

### 2.1 Pre-commit secret hook blocks staged secrets ✅
- During commit on `devops/pipeline`, `gitleaks protect --staged` caught a hardcoded base64 string (`Sec-WebSocket-Key` in `devops/scripts/smoke.sh:60`) and blocked the commit (`leaks found: 1`).
- Fix: generated the nonce dynamically at runtime via `node` `crypto.randomBytes(16)` instead of adding an allowlist entry.

### 2.3 Security gate caught a real HIGH vulnerability on PR #6 ✅
- `actions/dependency-review-action@v4` blocked PR #6 after detecting `cross-spawn@7.1.0` (`GHSA-w3gc-668g-rf8f`, high severity command injection on Windows).
- Fix: updated `cross-spawn` → `7.1.2` (`8ad30d6`). Alerts on `main` dropped from 10 (6 high) → 9 (5 high).

### 2.5 Failing unit test blocks merge into `main` ✅
- **PR:** `#7` (`test/phase2-negative-gate`, closed & deleted)
- **Result:** `test` failed in 20s; the other 5 checks passed.
- **Merge attempt:** `gh pr merge 7 --merge` → **REFUSED** (`MERGE_EXIT=1`: *"Pull request #7 is not mergeable: the base branch policy prohibits the merge."*).
- **Evidence:** [evidence/phase2/negative-test-checks.txt](evidence/phase2/negative-test-checks.txt)

## Phase 3 — Immutable Build, Scan, SBOM, Sign, Registry (2026-12-20)

### 3.6 Immutable tag prevents overwriting released images ✅
- **Command:** `docker push 119826413226.dkr.ecr.us-east-1.amazonaws.com/miro-m01-mcp:sha-f7fedbb`
- **Result:** Rejected by ECR with `The image tag 'sha-f7fedbb' already exists in the 'miro-m01-mcp' repository and cannot be overwritten because the tag is immutable.` (`PUSH_EXIT=1`).
- **Evidence:** [evidence/phase3/3.6-immutable-tag-rejected.txt](evidence/phase3/3.6-immutable-tag-rejected.txt)

### 3.7 Trivy blocks vulnerable base image before registry push ✅
- **Setup:** Built a throwaway test image in `/tmp` from `FROM node:18.0.0-alpine` (deleted immediately after).
- **Command:** `trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 miro-vuln-test:local`
- **Result:** Exited **`1`** (`TRIVY_EXIT=1`) with HIGH/CRITICAL fixable CVEs; nothing pushed to ECR.
- **Note:** During pre-release validation, Trivy also caught 38 fixable CVEs in the `node:22-alpine` runtime (`busybox` + unused `npm`/`yarn`/`corepack`); resolved by `apk upgrade --no-cache` and stripping package managers from `runner` stages in `Dockerfile.{web,api,mcp}`.
- **Evidence:** [evidence/phase3/3.7-trivy-blocks-vuln.txt](evidence/phase3/3.7-trivy-blocks-vuln.txt)

### 3.8 Unsigned image rejected by Cosign verification ✅
- **Setup:** Pushed `miro-m01-mcp:unsigned-test` (`sha256:cb356f2f7e54f7e0e616130d3741431f173382506cb227bba857a95f6f985aae`), ran `cosign verify` against GitHub OIDC issuer + `moazm01/MiroM01` identity regex, then deleted `unsigned-test` from ECR.
- **Result:** Failed verification (`Error: no signatures found`, `VERIFY_EXIT=10`).
- **Evidence:** [evidence/phase3/3.8-unsigned-rejected.txt](evidence/phase3/3.8-unsigned-rejected.txt)

## Phase 4 — On-Prem Staging (Hybrid Half #1) (2026-12-20)

### 4.5 `CHAOS_READY_FAIL=1` blocks staging and auto-rolls back ✅
- **PR:** `#12` (`test/phase4-chaos-ready-fail`, `56f6769`), run `50536981660`
- **Result:** `deploy-staging` detected the failing readiness probe, failed the job so downstream production gates were skipped, and automatically restored the previous healthy staging release (`sha-bcea3ca`).
- **Evidence:** [evidence/phase4/4.5-chaos-rollback.txt](evidence/phase4/4.5-chaos-rollback.txt)

### 4.5b Real bug caught during recovery: Docker+Nginx stale upstream IP caching ✅
- **Symptom:** After container recreation on PR #13 (`5eb5031`) and PR #14 (`879c1f1`), Nginx returned `502` on `/api/health` and `/` because it cached the old container IP at startup (and later because `nginx -s reload` is asynchronous).
- **Fix:** PR #15 (`d1ed7c6`) added `resolver 127.0.0.11 valid=1s ipv6=off;` with dynamic upstream variables and reload wait; `release.yml` also now uses `curl --retry 10 --retry-delay 1 --retry-all-errors` on `/api/health` before running `smoke.sh`.
- **Recovery run:** `50539392150` (`completed/success`, `sha-d1ed7c6`).
- **Evidence:** [evidence/phase4/4.5-recovery-green.txt](evidence/phase4/4.5-recovery-green.txt)

## Phase 5 — Production AWS IaC (2026-12-20)

### 5.9 Terraform drift detection catches out-of-band GUI/CLI changes ✅
- **Setup:** Changed `miro-m01-web` `desiredCount` from `1` → `2` via AWS CLI (simulating a manual AWS Console edit).
- **Command:** `AWS_PROFILE=miro terraform -chdir=devops/infra/prod plan -no-color -detailed-exitcode -var-file=terraform.tfvars.example`
- **Result:** Exited **`2`** (`DRIFT_PLAN_EXIT=2`), reporting exactly 1 change: `~ desired_count = 2 -> 1` (`Plan: 0 to add, 1 to change, 0 to destroy.`).
- **Evidence:** [evidence/phase5/5.2-5.9-verify.txt](evidence/phase5/5.2-5.9-verify.txt)

## Phase 6 — Zero-Downtime 20% Canary, Hooks, Auto-Rollback & Self-Healing (2026-12-20)

### 6.1 Pre-traffic Lambda smoke hook catches unhealthy green target ✅
- Direct invoke before green registration hit `:8080` (`HTTP 503`) and returned structured `{"status": "Failed", ...}`.
- **Evidence:** [evidence/phase6/6.1-smoke-hook.txt](evidence/phase6/6.1-smoke-hook.txt)

### 6.4c Manual mid-bake revert flips 20% canary back to blue ✅
- During `d-SPQ4K70HN` (`80/20` split, `60/60` requests `ERRORS=0`, `STICKY_FLIPS=0`), `devops/scripts/rollback.sh` stopped the deployment with `--auto-rollback-enabled`, triggering `d-WIVZTU0HN` and restoring `100% sha-d1ed7c6` with `0` errors.
- **Evidence:** [evidence/phase6/6.2-6.4-canary.txt](evidence/phase6/6.2-6.4-canary.txt)

### 6.6 CloudWatch alarm triggers automatic rollback during 20% bake ✅
- During `d-5UJOVV0HN` at `80/20` split, setting `miro-m01-alb-5xx` to `ALARM` caused CodeDeploy to stop in ~20s (`code: ALARM_ACTIVE`) and auto-trigger rollback `d-YG8XXD0HN`.
- **Evidence:** [evidence/phase6/6.6-6.9-auto-rollback-selfheal.txt](evidence/phase6/6.6-6.9-auto-rollback-selfheal.txt)

### 6.8 ECS Fargate self-heals killed task automatically ✅
- Running `aws ecs stop-task` on `8ff88bac89cc4a4f92e9793d2ecf6ef5` triggered ECS to schedule and run replacement task `bb2d48fab8694e60937d26c3765334da` within ~16s.
- **Evidence:** [evidence/phase6/6.6-6.9-auto-rollback-selfheal.txt](evidence/phase6/6.6-6.9-auto-rollback-selfheal.txt)
