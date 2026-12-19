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
