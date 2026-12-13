#!/usr/bin/env bash
# Run the clearspot CLI inside the pipeline container. Usage: scripts/cs.sh live --tiles pilot
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
exec docker compose run --rm -T pipeline clearspot "$@"
