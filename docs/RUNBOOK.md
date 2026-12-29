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
| `clarity` | sea clarity measured in front of every cove: Copernicus Marine, then Sentinel-2 at 20 m → `data/raw/clarity/` (read by `sea`) | daily, beside the live loop |
| `static` | candidate places, horizon, wind shelter, sea attributes | monthly |
| `light` | city light: night-sky brightness from VIIRS night lights (64 MB download, once a year; all of Turkey in half a minute) | monthly |
| `travel` | OSRM travel tables (needs `osrm`) | monthly |
| `terrain` | terrain-RGB PMTiles for the 3D scene | monthly |
| `climate` | ERA5 monthly sun/calm-sea + flexibility (`CLEARSPOT_CLIMATE_YEARS`) | monthly |
| `verify` / `backtest --from --to` | yesterday's forecasts against the satellite pictures the live run keeps in `data/raw/seen/` (first hour not scored); if measured CM SAF sunlight for a day lies in `data/raw/sarah/` (`DNIin*.nc`), that is used instead → `v1/verify/metrics.json` | nightly |
| `serve-api`, `schedule` | services | — |

How sure a sun forecast is (88 days of 2026, forecasts a day ahead, each day left out of the training it is scored on): a place the app sends people to (`SUNNY` in `packages/engine/src/day.ts`, 85 %, best spot within 60 km) was sunny in 92 % of cases in January–February, 95 % in spring, 99 % in summer, 96 % in September–October and 94 % from 21 October to 26 December. Any place at any time is right 69–96 % depending on the month (about 78 % in autumn and winter; a perfect forecast for 25 km areas would reach 91 % in December). Limits: until 19 October 2026 ECMWF published no cloud layers, so earlier months were scored without them. The sun model is `scoring/sunmodel.npz`; to train it again see the top of `pipeline/tools/fit_sun.py`.

How right the sea forecasts are (36 runs from March to December 2026, up to three days ahead, `pipeline/tools/check_sea.py`): *clarity* 94 % clear-or-not right at 201 coves of Muğla and 96 % of the coves called clear were clear (satellite turbidity 400 m off the beach on cloudless days; always saying "clear" would be right 87 %). *Waves* come from Copernicus' finer models (4.2 km Mediterranean, 2.5 km Black Sea), and from ECMWF where those are missing. Against 32,541 satellite heights they are off by 12 cm on average (ECMWF alone 17 cm) and the word the app shows is right 93 % of the time, 92 % off Muğla (ECMWF alone 88 % and 90 %); a word counts as right when the measured height lies within it, give or take the 10 cm by which two satellites over the same water differ. Under or over 50 cm is right 88 %, where always saying "over" would be right 78 %. Three limits: the finer models could only be scored on their archive, which is corrected afterwards, partly with the same satellites, so real forecasts are somewhat worse, least on the first day; right beside sheltering land (66 points) the word is right 77 % of the time; waves inside a small cove cannot be measured from space.

Map tiles: `infra/planetiler/build.sh` (Turkey, ~20 min, 6 GB RAM).

The scheduler runs the monthly jobs (`light`, `static`, `travel`, `climate`, `terrain`) in a side thread so live updates keep their 10-minute rhythm, retries a failed `sea` run on the next loop, and prunes the ECMWF GRIB cache (48 h) and the forecast archive (365 days) every night. Nightly `verify` pools the last 7 verified days per tile (`data/verify/daily.json`) and adds the anonymous feedback counts to `metrics.json`.

Feedback API behind a reverse proxy: set `CLEARSPOT_TRUSTED_PROXIES` (comma-separated peer addresses) so the rate limit keys on `X-Forwarded-For`; the keys live in memory only.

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

## Map glyphs and the background runner

- Map label glyphs (`app/public/fonts/cs-regular|cs-semibold`, Latin/Cyrillic + Arabic) are generated from OFL fonts:
  `PYTHONPATH=pipeline python -c "from pathlib import Path; from clearspot.glyphs import build; build(Path('app/public/fonts'), 'cs-regular', Path('OpenSans-Regular.ttf'), Path('NotoSansArabic-Regular.ttf'))"` (same for `cs-semibold`). CJK is drawn by the device font. The Arabic RTL plugin ships as `vendor/mapbox-gl-rtl-text.js`.
- Saved-place notifications run in `@capacitor/background-runner` (`app/src/runner/background.ts`, bundled by `npm run prebuild` into `public/runners/background.js`). The app syncs saved places and texts to it and asks for a check on start/resume; Android also runs it about hourly. Force a run on a device: `adb shell cmd jobscheduler run -f app.clearspot <job id>` (find it with `adb shell dumpsys jobscheduler | grep app.clearspot`).
- Android builds: release `npx cap sync android` (https only); emulator/dev `CS_DEV=1 npx cap sync android` (allows the plain-http local data server).

## Data layout

`data/raw` (downloads, caches), `data/out` (published files, mirrors R2), `data/osrm`, `data/photon`, `data/archive` (forecast archive for verification), `data/feedback.sqlite`. The tile contract is `contracts/schema-v1.md`.
