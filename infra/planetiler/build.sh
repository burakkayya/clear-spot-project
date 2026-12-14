#!/usr/bin/env bash
# Build tiles/turkey.pmtiles (OpenMapTiles schema) with the Planetiler Docker image (needs ~6 GB RAM, ~20 min).
set -euo pipefail
cd "$(dirname "$0")/../.."
export MSYS_NO_PATHCONV=1
docker run --rm -e JAVA_TOOL_OPTIONS="-Xmx5g" -v "$(pwd)/data:/data" ghcr.io/onthegomap/planetiler@sha256:6f2c2209d673c50844704673c77126043c4dcfde7cd6561dd9327493ad08abdc \
  --osm-path=/data/raw/osm/turkey-latest.osm.pbf --download --download-dir=/data/planetiler/sources --tmpdir=/data/planetiler/tmp \
  --output=/data/out/tiles/turkey.pmtiles --maxzoom=14 --force
