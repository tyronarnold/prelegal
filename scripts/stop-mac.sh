#!/usr/bin/env bash
# Stops Prelegal and removes its container (the database is discarded with it).
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose down
echo "Prelegal has stopped."
