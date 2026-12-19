#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/media/Drive-E/Miro"
NODE_BIN="$APP_DIR/.runtime/node/bin/node"
NEXT_BIN="$APP_DIR/node_modules/.bin/next"
LOG_DIR="$APP_DIR/data/logs"
RUN_DIR="$APP_DIR/data/run"

BACKEND_URL="http://127.0.0.1:3101"
FRONTEND_URL="http://127.0.0.1:3100"

TARGET_PATH="/"
WITH_MCP=0
OPEN_BROWSER=1
for arg in "$@"; do
  if [ "$arg" = "--dashboard" ]; then
    TARGET_PATH="/?view=dashboard"
  elif [ "$arg" = "--with-mcp" ]; then
    WITH_MCP=1
  elif [ "$arg" = "--no-browser" ]; then
    OPEN_BROWSER=0
  fi
done

mkdir -p "$LOG_DIR" "$RUN_DIR"

export PATH="$APP_DIR/.runtime/node/bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1
export NODE_OPTIONS="--max-old-space-size=512"
export MIRO_BACKEND_PORT=3101
export MIRO_DATA_DIR="$APP_DIR/data"

cd "$APP_DIR"

is_http_up() {
  curl -fsS --max-time 1 "$1" >/dev/null 2>&1
}

wait_for_http() {
  local url="$1"
  local label="$2"
  local tries=60
  while [ "$tries" -gt 0 ]; do
    if is_http_up "$url"; then
      return 0
    fi
    sleep 0.25
    tries=$((tries - 1))
  done
  echo "[miro] Timed out waiting for $label ($url)" >&2
  return 1
}

# 1. Start local SQLite + WebSocket backend if not running
if ! is_http_up "$BACKEND_URL/healthz"; then
  setsid -f "$NODE_BIN" --no-warnings "$APP_DIR/server/local-backend.mjs" \
    </dev/null >>"$LOG_DIR/backend.log" 2>&1
  wait_for_http "$BACKEND_URL/healthz" "Miro SQLite/WebSocket backend"
  pgrep -f "$APP_DIR/server/local-backend.mjs" | head -n 1 >"$RUN_DIR/backend.pid" || true
fi

# 2. Ensure session endpoint is ready
wait_for_http "$BACKEND_URL/api/session" "Miro session state"

# 3. Ensure production build exists
if [ ! -f "$APP_DIR/.next/BUILD_ID" ]; then
  "$NODE_BIN" "$NEXT_BIN" build >>"$LOG_DIR/build.log" 2>&1
fi

# 4. Start Next.js production server if not running
if ! is_http_up "$FRONTEND_URL"; then
  setsid -f "$NODE_BIN" "$NEXT_BIN" start -H 127.0.0.1 -p 3100 \
    </dev/null >>"$LOG_DIR/frontend.log" 2>&1
  wait_for_http "$FRONTEND_URL" "Miro Next.js frontend"
  (pgrep -f "^next-server" || pgrep -f "next start -H 127.0.0.1 -p 3100" || true) | tail -n 1 >"$RUN_DIR/frontend.pid" || true
fi

# 4.5. Optionally start Streamable HTTP MCP bridge on 127.0.0.1:3102
if [ "$WITH_MCP" -eq 1 ]; then
  if ! is_http_up "http://127.0.0.1:3102/healthz"; then
    setsid -f "$NODE_BIN" --no-warnings "$APP_DIR/mcp/miro-mcp.mjs" --http \
      </dev/null >>"$LOG_DIR/mcp.log" 2>&1
    wait_for_http "http://127.0.0.1:3102/healthz" "Miro HTTP MCP server"
    pgrep -f "$APP_DIR/mcp/miro-mcp.mjs --http" | head -n 1 >"$RUN_DIR/mcp.pid" || true
  fi
fi

# 5. Open a running browser tab (resuming last session at / by default)
if [ "$OPEN_BROWSER" -eq 1 ]; then
  OPEN_URL="${FRONTEND_URL}${TARGET_PATH}"
  if command -v google-chrome >/dev/null 2>&1; then
    setsid -f google-chrome "$OPEN_URL" </dev/null >/dev/null 2>&1
  elif command -v xdg-open >/dev/null 2>&1; then
    setsid -f xdg-open "$OPEN_URL" </dev/null >/dev/null 2>&1
  fi
fi
