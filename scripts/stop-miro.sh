#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/media/Drive-E/Miro"
RUN_DIR="$APP_DIR/data/run"

stop_pid_file() {
  local pid_file="$1"
  if [ -f "$pid_file" ]; then
    local pid
    pid="$(cat "$pid_file" || true)"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill -TERM "$pid" 2>/dev/null || true
      for _ in $(seq 1 20); do
        if ! kill -0 "$pid" 2>/dev/null; then
          break
        fi
        sleep 0.2
      done
    fi
    rm -f "$pid_file"
  fi
}

stop_pid_file "$RUN_DIR/frontend.pid"
stop_pid_file "$RUN_DIR/backend.pid"
stop_pid_file "$RUN_DIR/mcp.pid"

# Clean up any child next-server or workspace processes if wrapper PID differed
pkill -TERM -f "^next-server" 2>/dev/null || true
pkill -TERM -f "$APP_DIR/server/local-backend.mjs" 2>/dev/null || true
pkill -TERM -f "$APP_DIR/mcp/miro-mcp.mjs" 2>/dev/null || true
