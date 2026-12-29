#!/usr/bin/env bash
# Download and unpack the Turkey Photon (Elasticsearch, photon 0.7.x) database. ~375 MB download, ~750 MB on disk.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p data/photon data/raw/photon
curl -sSL -C - -o data/raw/photon/photon-db-tr.tar.bz2 https://download1.graphhopper.com/public/extracts/by-country-code/tr/photon-db-tr-250720.tar.bz2
tar -xjf data/raw/photon/photon-db-tr.tar.bz2 -C data/photon
# Elasticsearch refuses to open its own data on a disk more than 90 % full ("No shard available"); this copy is only read, so the rule is off.
# JSON because the Photon jar carries no YAML reader.
mkdir -p data/photon/photon_data/elasticsearch/config
echo '{"cluster.routing.allocation.disk.threshold_enabled": false}' > data/photon/photon_data/elasticsearch/config/elasticsearch.json
rm -f data/raw/photon/photon-db-tr.tar.bz2
echo "Photon ready: docker compose --profile search up -d photon"
