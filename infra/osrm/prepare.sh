#!/usr/bin/env bash
# Prepare OSRM (car, MLD) for Turkey from data/raw/osm/turkey-latest.osm.pbf. Needs ~6 GB RAM, ~15 min.
set -euo pipefail
cd "$(dirname "$0")/../.."
export MSYS_NO_PATHCONV=1
mkdir -p data/osrm
cp -f data/raw/osm/turkey-latest.osm.pbf data/osrm/turkey.osm.pbf
for step in "osrm-extract -p /opt/car.lua /data/turkey.osm.pbf" "osrm-partition /data/turkey.osrm" "osrm-customize /data/turkey.osrm"; do
  docker run --rm -m 7g -v "$(pwd)/data/osrm:/data" osrm/osrm-backend@sha256:af5d4a83fb90086a43b1ae2ca22872e6768766ad5fcbb07a29ff90ec644ee409 $step
done
rm -f data/osrm/turkey.osm.pbf
echo "OSRM ready: docker compose --profile routing up -d osrm"
