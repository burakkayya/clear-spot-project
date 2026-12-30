#!/usr/bin/env bash
# Build tiles/turkey.pmtiles (OpenMapTiles schema) with the Planetiler Docker image (needs ~6 GB RAM, ~20 min; on a busy machine: PLANETILER_HEAP=2g infra/planetiler/build.sh --threads=3 --storage=mmap).
set -euo pipefail
cd "$(dirname "$0")/../.."
export MSYS_NO_PATHCONV=1
docker run --rm --name clearspot-planetiler -e JAVA_TOOL_OPTIONS="-Xmx${PLANETILER_HEAP:-5g}" -v "$(pwd)/data:/data" ghcr.io/onthegomap/planetiler@sha256:6f2c2209d673c50844704673c77126043c4dcfde7cd6561dd9327493ad08abdc \
  --osm-path=/data/raw/osm/turkey-latest.osm.pbf --download --download-dir=/data/planetiler/sources --tmpdir=/data/planetiler/tmp \
  --output=/data/out/tiles/turkey.pmtiles --maxzoom=14 --force "$@"
