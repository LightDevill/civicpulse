#!/usr/bin/env bash
# CivicPulse launcher (macOS / Linux / Git Bash)
#
#   ./run.sh            start backend + frontend
#   ./run.sh install    install deps first, then start
#
# Backend  -> http://127.0.0.1:5001
# Frontend -> http://localhost:3000   (open this one)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

if [ "${1:-}" = "install" ]; then
  echo "==> installing backend deps"
  python -m pip install -r "$BACKEND/requirements.txt"
  echo "==> installing frontend deps"
  (cd "$FRONTEND" && npm install)
fi

[ -d "$FRONTEND/node_modules" ] || (echo "==> installing frontend deps"; cd "$FRONTEND" && npm install)

echo "==> starting backend on http://127.0.0.1:5001"
(cd "$BACKEND" && python app.py) &
BACK_PID=$!

echo "==> starting frontend on http://localhost:3000"
(cd "$FRONTEND" && npm run dev) &
FRONT_PID=$!

echo ""
echo "CivicPulse is running."
echo "  Frontend: http://localhost:3000   <- open this"
echo "  Backend:  http://127.0.0.1:5001"
echo "  Demo admin: admin@civicpulse.gov / admin1234"
echo ""
echo "Press Ctrl+C to stop both."

trap 'kill $BACK_PID $FRONT_PID 2>/dev/null || true' INT TERM
wait
