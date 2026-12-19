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
