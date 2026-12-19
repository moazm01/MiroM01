#!/usr/bin/env bash
# Smoke tests for MiroM01 (web, api, mcp).
# Usage: smoke.sh [WEB_URL] [API_URL] [MCP_URL]
# Supports single-URL mode (e.g. smoke.sh http://<alb> or smoke.sh http://127.0.0.1:3200)
# and optional METRICS_TOKEN / ALLOW_AUTH_METRICS=1 for bearer-protected /metrics.
set -euo pipefail

WEB_URL="${1:-http://localhost:3100}"
WEB_URL="${WEB_URL%/}"

if [[ -n "${2:-}" ]]; then
  API_URL="${2%/}"
elif [[ "$WEB_URL" =~ ^https?://(localhost|127\.0\.0\.1):3100$ ]]; then
  API_URL="http://localhost:3101"
else
  API_URL="$WEB_URL"
fi

if [[ -n "${3:-}" ]]; then
  MCP_URL="${3%/}"
elif [[ -z "${2:-}" && "$WEB_URL" =~ ^https?://(localhost|127\.0\.0\.1):3100$ ]]; then
  MCP_URL="http://localhost:3102"
else
  MCP_URL=""
fi

METRICS_TOKEN="${METRICS_TOKEN:-}"
ALLOW_AUTH_METRICS="${ALLOW_AUTH_METRICS:-0}"

PASS=0
FAIL=0

ok()   { echo "  PASS  $1"; PASS=$((PASS+1)); }
fail() { echo "  FAIL  $1"; FAIL=$((FAIL+1)); }

check_http() {
  local name="$1" url="$2" expect="${3:-200}"
  local code
  code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 8 "$url" || echo "000")
  if [[ "$code" == "$expect" ]]; then
    ok "$name ($code)"
  else
    fail "$name (expected $expect, got $code) -> $url"
  fi
}

echo "== MiroM01 smoke tests =="
echo "   WEB=$WEB_URL  API=$API_URL  MCP=${MCP_URL:-skipped}"

check_http "web /api/health" "$WEB_URL/api/health" 200
check_http "web /"           "$WEB_URL/"           200
check_http "api /healthz"    "$API_URL/healthz"    200
check_http "api /readyz"     "$API_URL/readyz"     200

# /metrics check (with optional Bearer token)
if [[ -n "$METRICS_TOKEN" ]]; then
  METRICS_CODE=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 8 \
    -H "Authorization: Bearer $METRICS_TOKEN" "$API_URL/metrics" || echo "000")
  if [[ "$METRICS_CODE" == "200" ]]; then
    ok "api /metrics (200 with bearer token)"
  else
    fail "api /metrics (expected 200 with bearer token, got $METRICS_CODE) -> $API_URL/metrics"
  fi
else
  METRICS_CODE=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 8 "$API_URL/metrics" || echo "000")
  if [[ "$METRICS_CODE" == "200" ]]; then
    ok "api /metrics (200)"
  elif [[ "$METRICS_CODE" == "401" && "$ALLOW_AUTH_METRICS" == "1" ]]; then
    ok "api /metrics (401 auth-protected)"
  else
    fail "api /metrics (expected 200, got $METRICS_CODE) -> $API_URL/metrics"
  fi
fi

if [[ -n "$MCP_URL" ]]; then
  check_http "mcp /healthz" "$MCP_URL/healthz" 200
fi

# Verify web /api/health JSON version matches x-app-version header
WEB_HEALTH_HEADERS=$(mktemp)
WEB_HEALTH_BODY=$(curl -sS -D "$WEB_HEALTH_HEADERS" --max-time 8 "$WEB_URL/api/health" || true)
WEB_HDR_VER=$(grep -i '^x-app-version:' "$WEB_HEALTH_HEADERS" | head -n1 | cut -d: -f2- | tr -d '[:space:]\r' || true)
rm -f "$WEB_HEALTH_HEADERS"
WEB_JSON_VER=$(python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("version",""))' <<<"$WEB_HEALTH_BODY" 2>/dev/null || true)
if [[ -n "$WEB_JSON_VER" && -n "$WEB_HDR_VER" && "$WEB_JSON_VER" == "$WEB_HDR_VER" ]]; then
  ok "web /api/health version matches x-app-version ($WEB_JSON_VER)"
else
  fail "web /api/health version mismatch (json='${WEB_JSON_VER:-empty}', header='${WEB_HDR_VER:-empty}')"
fi

# Verify x-app-version header is present on API healthz
VER_HDR=$(curl -sSI --max-time 8 "$API_URL/healthz" | grep -i '^x-app-version:' | tr -d '\r' || true)
if [[ -n "$VER_HDR" ]]; then
  ok "api x-app-version header ($VER_HDR)"
else
  fail "api missing x-app-version header"
fi

# CRUD round trip on API
BOARD_ID=""
if CREATE_JSON=$(curl -sfS --max-time 8 -X POST -H "Content-Type: application/json" \
  -d '{"title":"smoke-test-board"}' "$API_URL/api/boards" 2>/dev/null); then
  BOARD_ID=$(python3 -c 'import sys,json; d=json.load(sys.stdin); b=d.get("board",d); print(b.get("_id") or b.get("id") or "")' <<<"$CREATE_JSON" 2>/dev/null || true)
fi

if [[ -n "$BOARD_ID" ]]; then
  ok "api create board ($BOARD_ID)"
  check_http "api read board" "$API_URL/api/boards/$BOARD_ID" 200

  # WebSocket handshake check against the real board (curl holds upgraded socket until timeout)
  WS_KEY=$(node -e 'console.log(require("node:crypto").randomBytes(16).toString("base64"))')
  WS_CODE=$(curl --http1.1 -sS -o /dev/null -w "%{http_code}" --max-time 2 \
    -H "Connection: Upgrade" \
    -H "Upgrade: websocket" \
    -H "Sec-WebSocket-Version: 13" \
    -H "Sec-WebSocket-Key: $WS_KEY" \
    "$API_URL/ws?boardId=$BOARD_ID" 2>/dev/null || true)
  if [[ "$WS_CODE" == "101" ]]; then
    ok "api WebSocket upgrade (101)"
  else
    fail "api WebSocket upgrade (expected 101, got $WS_CODE)"
  fi

  DEL_CODE=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 8 -X DELETE "$API_URL/api/boards/$BOARD_ID" || echo "000")
  if [[ "$DEL_CODE" == "200" || "$DEL_CODE" == "204" ]]; then
    ok "api DELETE board ($DEL_CODE)"
  else
    fail "api DELETE board (got $DEL_CODE)"
  fi
else
  fail "api create board (no board id returned)"
fi

echo "== Summary: $PASS passed, $FAIL failed =="
[[ "$FAIL" -eq 0 ]]
