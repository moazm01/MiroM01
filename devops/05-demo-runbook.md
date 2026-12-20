# Live Stage Demo Runbook (~10 min)

> **Golden rule:** Every team shows green. We show **red blocking**, **20% canary splitting**, **instant revert**, and **self-healing** — live from the CLI.

## Pre-demo checklist (T-2 hours)
1. Confirm GitHub runner online: `gh api repos/moazm01/MiroM01/actions/runners --jq '.runners[] | "\(.name): \(.status)"'`
2. Confirm local staging + Grafana healthy:
   - `curl -sS http://127.0.0.1:3200/api/health`
   - `docker compose -f devops/monitoring/docker-compose.yml up -d --wait` (open `http://localhost:3001/d/miro-m01-overview`)
3. Bring production AWS stack UP (~3.5 min):
   ```bash
   AWS_PROFILE=miro terraform -chdir=devops/infra/prod apply -auto-approve -var-file=terraform.tfvars.example
   ```
   Save `ALB=$(AWS_PROFILE=miro terraform -chdir=devops/infra/prod output -raw alb_url)`.
4. Verify live ALB + mobile hotspot ready (never trust stage Wi-Fi!).
5. Keep 4 terminal tabs + 3 browser tabs open: GitHub PRs, Grafana (`:3001`), AWS CodeDeploy console.

---

## Act 1 — Gate Blocks Bad Code (~2 min)
**Say:** *"A pipeline is a machine that refuses unsafe commits. Watch it lock the merge button even for the repo admin."*
```bash
# Show real blocked PR #7 evidence (or open a live PR with 1 broken assert)
cat devops/evidence/phase2/negative-test-checks.txt
gh pr list --state closed --limit 5
```
**Point out:** `test` failed in 20s, `gh pr merge` exited `1`, plus our security gate actually caught real CVE `GHSA-w3gc-668g-rf8f` (`cross-spawn@7.1.0`) on PR #6!

## Act 2 — Ephemeral PR Preview (~1.5 min)
**Say:** *"Every clean PR gets its own isolated environment on our on-prem runner for `$0` AWS cost, and deletes itself when merged."*
```bash
gh pr view 19 --json comments --jq '.comments[-1].body'
bash devops/scripts/preview-reaper.sh --dry-run
```
*(Optional live flex: open a PR changing the version badge color; watch `preview-gate` → `preview-up` comment the URL.)*

## Act 3 — Zero-Key Supply Chain Security (~1.5 min)
**Say:** *"No AWS access keys exist in GitHub. Every image is immutable, CVE-scanned, SBOM-attested, and cryptographically signed."*
```bash
gh secret list   # proves ZERO static AWS keys
cat devops/evidence/phase3/3.5-cosign-verify.txt
cat devops/evidence/phase3/3.6-immutable-tag-rejected.txt
cat devops/evidence/phase3/3.8-unsigned-rejected.txt
```

## Act 4 — Live 20% Sticky Canary + Judge-Triggered Revert (~3 min)
**Say:** *"Passing tests doesn't guarantee zero real-world bugs. So production only sends 20% of users to the new version, pinned by cookie, while watching 4 CloudWatch alarms."*
1. Start canary (or show live run):
   ```bash
   # During 20% bake window:
   bash devops/scripts/traffic.sh "$ALB" 2 30
   ```
   Show **`ERRORS=0`, `STICKY_FLIPS=0`**, ~80% old / ~20% new.
2. Ask a judge: *"Say revert whenever you want."*
   ```bash
   AWS_PROFILE=miro bash devops/scripts/rollback.sh
   bash devops/scripts/traffic.sh "$ALB" 1 15
   ```
   Show **100% back on blue in seconds** with zero failed requests!

## Act 5 — Alarm Auto-Rollback, Self-Heal & Observability (~2 min)
**Say:** *"Even if nobody is watching, the system heals itself."*
```bash
# Trip alarm mid-bake -> CodeDeploy auto-rolls back in ~20s (code: ALARM_ACTIVE)
AWS_PROFILE=miro aws cloudwatch set-alarm-state --alarm-name miro-m01-alb-5xx --state-value ALARM --state-reason "Live stage demo"
# Kill a running ECS task -> replacement starts in ~16s
TASK=$(AWS_PROFILE=miro aws ecs list-tasks --cluster miro-m01-prod --service-name miro-m01-web --query 'taskArns[0]' --output text)
AWS_PROFILE=miro aws ecs stop-task --cluster miro-m01-prod --task "$TASK" --reason "Live self-heal demo"
# Show EventBridge -> Lambda JSON audit logs + DORA metrics
AWS_PROFILE=miro aws logs filter-log-events --log-group-name /aws/lambda/miro-m01-notifier --filter-pattern '{ $.level = "*" }' --limit 5 --query 'events[].message' --output text
bash devops/scripts/dora.sh
```
Flash **Grafana** (`http://localhost:3001/d/miro-m01-overview`) showing live request rate, error rate, latency, and active version.

---

## Wi-Fi / AWS Outage Fallback
- Every real proof is archived under `devops/evidence/phase2/` through `phase7-8/`.
- Local on-prem stack (`:3200`) + Prometheus (`:9090`) + Grafana (`:3001`) + `smoke.sh` run **100% offline**!

## Post-demo teardown (T+10 min — protect credits!)
```bash
AWS_PROFILE=miro terraform -chdir=devops/infra/prod destroy -auto-approve -var-file=terraform.tfvars.example
AWS_PROFILE=miro aws ecs list-clusters
```
