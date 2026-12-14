#!/usr/bin/env bash
# Download and unpack the Turkey Photon (Elasticsearch, photon 0.7.x) database. ~375 MB download, ~750 MB on disk.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p data/photon data/raw/photon
curl -sSL -C - -o data/raw/photon/photon-db-tr.tar.bz2 https://download1.graphhopper.com/public/extracts/by-country-code/tr/photon-db-tr-250720.tar.bz2
tar -xjf data/raw/photon/photon-db-tr.tar.bz2 -C data/photon
rm -f data/raw/photon/photon-db-tr.tar.bz2
echo "Photon ready: docker compose --profile search up -d photon"
