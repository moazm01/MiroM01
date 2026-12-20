#!/usr/bin/env bash
# Instant rollback for MiroM01 production CodeDeploy blue/green canary.
# Stops the active InProgress deployment with --auto-rollback-enabled so 100% traffic returns to blue in seconds.
set -euo pipefail

APP="${CODEDEPLOY_APP:-miro-m01-web}"
DG="${CODEDEPLOY_DG:-miro-m01-web-dg}"
DEPLOY_ID="${1:-}"
AWS_ARGS=()
[[ -n "${AWS_PROFILE:-}" ]] && AWS_ARGS+=(--profile "$AWS_PROFILE")

if [[ -z "$DEPLOY_ID" ]]; then
  DEPLOY_ID=$(aws "${AWS_ARGS[@]}" deploy list-deployments \
    --application-name "$APP" \
    --deployment-group-name "$DG" \
    --include-only-statuses InProgress Queued Ready \
    --query 'deployments[0]' --output text)
fi

if [[ -z "$DEPLOY_ID" || "$DEPLOY_ID" == "None" ]]; then
  echo "No active deployment found on $APP/$DG." >&2
  echo "To revert after blue retention expired, run: gh workflow run rollback.yml -f web_digest=sha256:..." >&2
  exit 1
fi

echo ">> Stopping deployment $DEPLOY_ID with auto-rollback enabled..."
aws "${AWS_ARGS[@]}" deploy stop-deployment --deployment-id "$DEPLOY_ID" --auto-rollback-enabled
echo ">> Waiting for rollback deployment status..."
for i in $(seq 1 20); do
  INFO=$(aws "${AWS_ARGS[@]}" deploy get-deployment --deployment-id "$DEPLOY_ID" --query 'deploymentInfo.{status:status,rollback:rollbackInfo}' --output json)
  STATUS=$(echo "$INFO" | python3 -c 'import sys,json; print(json.load(sys.stdin)["status"])')
  echo "  poll $i: $STATUS"
  if [[ "$STATUS" == "Stopped" || "$STATUS" == "Failed" || "$STATUS" == "Succeeded" ]]; then
    echo "$INFO"
    break
  fi
  sleep 5
done
