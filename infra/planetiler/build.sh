#!/usr/bin/env bash
# Build tiles/turkey.pmtiles (OpenMapTiles schema) with the Planetiler Docker image (needs ~6 GB RAM, ~20 min).
set -euo pipefail
cd "$(dirname "$0")/../.."
export MSYS_NO_PATHCONV=1
docker run --rm -e JAVA_TOOL_OPTIONS="-Xmx5g" -v "$(pwd)/data:/data" ghcr.io/onthegomap/planetiler:latest \
  --osm-path=/data/raw/osm/turkey-latest.osm.pbf --download --download-dir=/data/planetiler/sources --tmpdir=/data/planetiler/tmp \
  --output=/data/out/tiles/turkey.pmtiles --maxzoom=14 --force
