# Runbook

## Services (Docker)

```bash
docker compose up -d data api                 # Caddy serves data/out on :8787, feedback API on :8788
docker compose --profile routing up -d osrm   # OSRM Turkey on :5000 (after infra/osrm/prepare.sh)
docker compose --profile search up -d photon  # Photon Turkey on :2322 (after infra/photon/prepare.sh)
docker compose --profile pipeline up -d pipeline   # long-running scheduler (live every 10 min, model per ECMWF run, nightly verify, monthly static)
```

## Pipeline commands

`scripts/cs.sh <command> --tiles pilot|all|t39_32,...` runs the CLI inside the container.

| Command | What | Cadence |
|---|---|---|
| `live` | 0–5 h sun/precip/fog/clear-sky tiles (+ FCI nowcast with keys) | 10 min |
| `model` | tomorrow blocks + 15-day ensemble | each ECMWF run |
| `sea` | 72 h cove waves, clarity, foam | each ECMWF run |
| `static` | candidate places, horizon, wind shelter, sea attributes | monthly |
| `travel` | OSRM travel tables (needs `osrm`) | monthly |
| `terrain` | terrain-RGB PMTiles for the 3D scene | monthly |
| `climate` | ERA5 monthly sun/calm-sea + flexibility (`CLEARSPOT_CLIMATE_YEARS`) | monthly |
| `verify` / `backtest --from --to` | SARAH-3 comparison → `v1/verify/metrics.json` | nightly |
| `serve-api`, `schedule` | services | — |

Map tiles: `infra/planetiler/build.sh` (Turkey, ~20 min, 6 GB RAM).

The scheduler runs the monthly jobs (`static`, `travel`, `climate`, `terrain`) in a side thread so live updates keep their 10-minute rhythm, and prunes the ECMWF GRIB cache (48 h) and the forecast archive (120 days) every night.

Host cron (outside the pipeline container):

| When | Script | What |
|---|---|---|
| daily 01:30 UTC | `scripts/rebuild-site.sh` | re-prerender city/cove/climate pages, then upload `app/dist/app/browser` |
| 1st of month 02:00 UTC | `scripts/monthly-host.sh` | fresh Geofabrik Turkey extract → map tiles, OSRM, Photon (before the monthly pipeline jobs) |

## Tests

```bash
scripts/pytest.sh -q                 # pipeline (add -m network for live-data tests)
cd packages/engine && npx vitest run # engine
cd app && npx ng test --watch=false  # app unit tests
cd app && npm run build:site && npx playwright test --workers=2   # e2e (scene specs run serially)
cd app && node scripts/check-i18n.mjs
```

## App

```bash
cd app && npx ng serve                       # dev, expects data on http://localhost:8787
cd app && npm run build:site                 # static app + 153 prerendered site pages + sitemap
cd app && npx cap sync android && cd android && JAVA_HOME="C:\Program Files\Java\jdk-21" ./gradlew assembleDebug
```

The Android emulator reaches the host as `10.0.2.2` (see `app/src/app/core/config.ts`). Override endpoints in production with `window.__CLEARSPOT_CONFIG__` or by editing `config.ts`.

## Data layout

`data/raw` (downloads, caches), `data/out` (published files, mirrors R2), `data/osrm`, `data/photon`, `data/archive` (forecast archive for verification), `data/feedback.sqlite`. The tile contract is `contracts/schema-v1.md`.
