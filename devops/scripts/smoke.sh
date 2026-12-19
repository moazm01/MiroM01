#!/usr/bin/env bash
# Smoke tests for MiroM01 (web, api, mcp).
# Usage: smoke.sh [WEB_URL] [API_URL] [MCP_URL]
set -euo pipefail

WEB_URL="${1:-http://localhost:3100}"
API_URL="${2:-http://localhost:3101}"
MCP_URL="${3:-http://localhost:3102}"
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
echo "   WEB=$WEB_URL  API=$API_URL  MCP=$MCP_URL"

check_http "web /api/health" "$WEB_URL/api/health" 200
check_http "web /"           "$WEB_URL/"           200
check_http "api /healthz"    "$API_URL/healthz"    200
check_http "api /readyz"     "$API_URL/readyz"     200
check_http "api /metrics"    "$API_URL/metrics"    200
check_http "mcp /healthz"    "$MCP_URL/healthz"    200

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
