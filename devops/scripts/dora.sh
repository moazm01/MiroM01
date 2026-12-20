#!/usr/bin/env bash
# Computes DORA 4 metrics from GitHub Actions release.yml history (+ CodeDeploy if available).
# Usage: dora.sh [LIMIT=30]
set -euo pipefail

LIMIT="${1:-30}"
RUNS_JSON=$(gh run list --workflow release.yml --limit "$LIMIT" --json status,conclusion,createdAt,updatedAt,headSha)

python3 - "$RUNS_JSON" <<'PY'
import datetime, json, sys

runs = [r for r in json.loads(sys.argv[1]) if r["status"] == "completed"]
if not runs:
    print("No completed release.yml runs found.")
    sys.exit(0)

def parse_ts(s):
    return datetime.datetime.fromisoformat(s.replace("Z", "+00:00"))

total = len(runs)
successes = [r for r in runs if r["conclusion"] == "success"]
failures = [r for r in runs if r["conclusion"] != "success"]

# Window span in days (minimum 1.0 day)
times = [parse_ts(r["createdAt"]) for r in runs]
span_days = max((max(times) - min(times)).total_seconds() / 86400.0, 1.0)
freq_per_day = len(successes) / span_days

# Lead time proxy: workflow trigger -> completion
lead_mins = [(parse_ts(r["updatedAt"]) - parse_ts(r["createdAt"])).total_seconds() / 60.0 for r in successes]
avg_lead = sum(lead_mins) / len(lead_mins) if lead_mins else 0.0

# Change failure rate
cfr = (len(failures) / total) * 100.0

# MTTR: average time from a failed run start until the next succeeding run finishes
runs_asc = sorted(runs, key=lambda r: r["createdAt"])
recover_mins = []
fail_start = None
for r in runs_asc:
    if r["conclusion"] != "success" and fail_start is None:
        fail_start = parse_ts(r["createdAt"])
    elif r["conclusion"] == "success" and fail_start is not None:
        recover_mins.append((parse_ts(r["updatedAt"]) - fail_start).total_seconds() / 60.0)
        fail_start = None
avg_mttr = sum(recover_mins) / len(recover_mins) if recover_mins else 0.0

print("=== MiroM01 DORA Metrics (from release.yml) ===")
print(f"Sample: {total} completed runs ({len(successes)} ok, {len(failures)} failed) over {span_days:.2f} day(s)")
print(f"| Metric                    | Value                  |")
print(f"|---------------------------|------------------------|")
print(f"| Deployment Frequency      | {freq_per_day:.2f} deploys/day       |")
print(f"| Lead Time for Changes     | {avg_lead:.1f} min (avg pipeline) |")
print(f"| Change Failure Rate       | {cfr:.1f}% ({len(failures)}/{total})             |")
print(f"| Mean Time to Recovery     | {avg_mttr:.1f} min ({len(recover_mins)} incidents)  |")
PY
