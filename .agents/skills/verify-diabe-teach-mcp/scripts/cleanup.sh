#!/usr/bin/env bash
# Tear down ONLY what launch.sh started and keep all proof evidence in `.verification/<run-id>/`.
#
# Usage:
#   .agents/skills/verify-diabe-teach-mcp/scripts/cleanup.sh
set -uo pipefail
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
RUN_ID="$(cat .verification/CURRENT 2>/dev/null || true)"
RUN_DIR=".verification/${RUN_ID}"
PORT="8888"
if [[ -n "$RUN_ID" && -f "$RUN_DIR/port" ]]; then
  PORT="$(cat "$RUN_DIR/port")"
fi

if [[ "$PORT" == "8888" ]]; then
  DEV_LOG=".netlify/dev-local.log"
else
  DEV_LOG=".netlify/dev-local-${PORT}.log"
fi

if [[ -n "$RUN_ID" && -d "$RUN_DIR" ]]; then
  [[ -f "$DEV_LOG" ]] && cp "$DEV_LOG" "$RUN_DIR/dev-local.log"
  if [[ -f "$RUN_DIR/dev-local.pid" ]]; then
    PID="$(cat "$RUN_DIR/dev-local.pid")"
    if kill -0 "$PID" 2>/dev/null; then
      kill -TERM "$PID" 2>/dev/null || true
      for _ in $(seq 1 30); do kill -0 "$PID" 2>/dev/null || break; sleep 0.5; done
    fi
  fi
fi

STOP=0
if [[ "$PORT" == "8888" ]]; then
  npm run --silent dev:local:stop || STOP=$?
fi

if lsof -ti "tcp:${PORT}" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "CLEANUP FAILED: port ${PORT} still in use by $(lsof -ti "tcp:${PORT}" -sTCP:LISTEN | tr '\n' ' ')"
  exit 1
fi
echo "PORT ${PORT} FREE"

if [[ -n "$RUN_ID" && -d "$RUN_DIR" ]]; then
  rm -f "$RUN_DIR/vars.json"
  echo "EVIDENCE KEPT in $RUN_DIR:"
  find "$RUN_DIR" -type f | sort
fi
exit "$STOP"
