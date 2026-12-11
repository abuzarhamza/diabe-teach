#!/usr/bin/env bash
# Launch the diabe-teach MCP server (Netlify Functions v2 + in-memory MongoDB)
# for verification: runs `npm run dev:local` in the background on [port] (default 8888),
# waits for `DEV READY`, and records PID, port & logs under `.verification/<run-id>/`.
#
# Usage (from anywhere in the repo):
#   .agents/skills/verify-diabe-teach-mcp/scripts/launch.sh [run-id] [port]
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
VMCP=(node --import tsx .agents/skills/verify-diabe-teach-mcp/scripts/vmcp.ts)
PORT="${2:-${DEV_LOCAL_PORT:-8888}}"

if lsof -ti "tcp:${PORT}" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "REFUSE: port ${PORT} is already in use (pid $(lsof -ti "tcp:${PORT}" -sTCP:LISTEN | tr '\n' ' '))."
  echo "Another dev server is running on port ${PORT}. Do not drive it; pick a free port or stop yours with cleanup.sh."
  exit 2
fi

RUN_DIR="$("${VMCP[@]}" init "${1:-}" "$PORT")"
OUT="$RUN_DIR/dev-local.stdout.log"
nohup env DEV_LOCAL_PORT="$PORT" npm run dev:local >"$OUT" 2>&1 </dev/null &
PID=$!
echo "$PID" >"$RUN_DIR/dev-local.pid"
echo "RUN_DIR $RUN_DIR"
echo "dev:local pid $PID on port $PORT (stdout: $OUT)"

for _ in $(seq 1 400); do
  if grep -q "DEV READY" "$OUT"; then
    grep "DEV READY" "$OUT"
    exit 0
  fi
  if grep -q "DEV NOT READY\|Failed to start" "$OUT" || ! kill -0 "$PID" 2>/dev/null; then
    echo "LAUNCH FAILED; last lines of $OUT:"
    tail -n 30 "$OUT"
    exit 1
  fi
  sleep 0.5
done
echo "LAUNCH TIMED OUT after 200 s; last lines of $OUT:"
tail -n 30 "$OUT"
exit 1
