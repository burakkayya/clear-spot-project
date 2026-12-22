#!/usr/bin/env bash
# Run pipeline tests inside the pipeline container. Usage: scripts/pytest.sh [pytest args]
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
exec docker compose run --rm -T pipeline pytest "$@" 2>&1 | grep -v -E "Container clearspot-pipeline-run|Creating|Created"
