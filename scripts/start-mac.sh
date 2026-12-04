#!/usr/bin/env bash
# Builds and starts Prelegal in Docker, at http://localhost:8000.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose up --build --detach --wait
echo "Prelegal is running at http://localhost:8000"
