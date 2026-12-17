#!/usr/bin/env bash
# Host cron, daily 04:30 Istanbul: re-prerender the city/cove/climate pages from the latest tiles (spec §6.9),
# then upload app/dist/app/browser to Cloudflare Pages. Pages also refresh their rows in the browser.
#   30 1 * * *  cd /srv/clearspot && scripts/rebuild-site.sh >> logs/site.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/../app"
CLEARSPOT_DATA_DIR="${CLEARSPOT_DATA_DIR:-$(pwd)/../data/out}" npm run build:site
