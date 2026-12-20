#!/usr/bin/env bash
# Zero-downtime + 20% sticky canary traffic checker.
# Uses N distinct cookie jars so ALB stickiness routes ~80% of users to blue and ~20% to green.
# Usage: traffic.sh <ALB_URL> [ROUNDS=1] [USERS=30]
set -euo pipefail

ALB_URL="${1:?Usage: traffic.sh <ALB_URL> [ROUNDS=1] [USERS=30]}"
ALB_URL="${ALB_URL%/}"
ROUNDS="${2:-1}"
USERS="${3:-30}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

TOTAL=0
ERRORS=0
STICKY_FLIPS=0
declare -A VERSION_COUNTS=()
declare -A USER_FIRST_VER=()

echo "== MiroM01 Traffic Check: $ALB_URL ($USERS users x $ROUNDS rounds) =="
for r in $(seq 1 "$ROUNDS"); do
  for u in $(seq 1 "$USERS"); do
    jar="$TMP/u_${u}.jar"
    hdr="$TMP/u_${u}.hdr"
    code=$(curl -sS -c "$jar" -b "$jar" -D "$hdr" -o /dev/null -w "%{http_code}" --max-time 6 "$ALB_URL/api/health" 2>/dev/null || echo "000")
    ver=$(grep -i '^x-app-version:' "$hdr" 2>/dev/null | head -1 | awk '{print $2}' | tr -d '\r' || echo "none")
    TOTAL=$((TOTAL + 1))
    if [[ "$code" != "200" ]]; then
      ERRORS=$((ERRORS + 1))
    fi
    VERSION_COUNTS["$ver"]=$(( ${VERSION_COUNTS["$ver"]:-0} + 1 ))
    if [[ -z "${USER_FIRST_VER[$u]:-}" ]]; then
      USER_FIRST_VER["$u"]="$ver"
    elif [[ "${USER_FIRST_VER[$u]}" != "$ver" ]]; then
      STICKY_FLIPS=$((STICKY_FLIPS + 1))
    fi
  done
  sleep 0.5
done

echo "TOTAL=$TOTAL  ERRORS=$ERRORS  STICKY_FLIPS=$STICKY_FLIPS"
for v in "${!VERSION_COUNTS[@]}"; do
  cnt="${VERSION_COUNTS[$v]}"
  pct=$(python3 -c "print(f'{($cnt/$TOTAL)*100:.1f}%')")
  echo "  version=$v  count=$cnt ($pct)"
done
[[ "$ERRORS" -eq 0 ]]
