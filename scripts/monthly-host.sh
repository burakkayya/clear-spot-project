#!/usr/bin/env bash
# Host cron, 1st of the month 02:00 (before the scheduler's monthly jobs): fresh OSM extract, map tiles, routing, search.
#   0 2 1 * *  cd /srv/clearspot && scripts/monthly-host.sh >> logs/monthly.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/raw/osm
curl -fsSL -o data/raw/osm/turkey-latest.osm.pbf.part https://download.geofabrik.de/europe/turkey-latest.osm.pbf
mv data/raw/osm/turkey-latest.osm.pbf.part data/raw/osm/turkey-latest.osm.pbf
rm -rf data/raw/osm/layers   # prefilter cache for the static job
infra/planetiler/build.sh
infra/osrm/prepare.sh && docker compose --profile routing restart osrm
infra/photon/prepare.sh && docker compose --profile search restart photon
