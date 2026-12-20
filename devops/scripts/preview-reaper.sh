#!/usr/bin/env bash
# Reaps ephemeral on-prem PR preview stacks (compose project pr-*) older than MAX_AGE_HOURS.
# Usage: preview-reaper.sh [--dry-run] [MAX_AGE_HOURS=48]
set -euo pipefail

DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
  shift
fi
MAX_AGE_HOURS="${1:-48}"
NOW=$(date +%s)
MAX_AGE_SEC=$((MAX_AGE_HOURS * 3600))
FOUND=0

echo "== Preview Reaper (dry_run=$DRY_RUN, max_age=${MAX_AGE_HOURS}h) =="
mapfile -t PROJECTS < <(docker ps -a --filter "label=com.docker.compose.project" --format '{{.Label "com.docker.compose.project"}}' | grep -E '^pr-[0-9]+$' | sort -u || true)

for proj in "${PROJECTS[@]}"; do
  [[ -z "$proj" ]] && continue
  created_iso=$(docker ps -a --filter "label=com.docker.compose.project=$proj" --format '{{.CreatedAt}}' | head -1)
  # Parse YYYY-MM-DD HH:MM:SS portion
  ts=$(date -d "$(echo "$created_iso" | cut -d' ' -f1,2)" +%s 2>/dev/null || echo "$NOW")
  age_sec=$((NOW - ts))
  age_h=$((age_sec / 3600))
  if (( age_sec >= MAX_AGE_SEC )); then
    FOUND=$((FOUND + 1))
    echo "  STALE  $proj (age=${age_h}h >= ${MAX_AGE_HOURS}h)"
    if [[ "$DRY_RUN" -eq 0 ]]; then
      docker compose -p "$proj" down -v --remove-orphans || true
    fi
  else
    echo "  KEEP   $proj (age=${age_h}h < ${MAX_AGE_HOURS}h)"
  fi
done

echo "== Summary: $FOUND stale preview(s) matched (${#PROJECTS[@]} total) =="
