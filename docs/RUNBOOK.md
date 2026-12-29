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

How right the sea forecasts are (36 runs from March to December 2026, up to three days ahead, `pipeline/tools/check_sea.py`): *clarity* 94 % clear-or-not right at 201 coves of Muğla and 96 % of the coves called clear were clear (satellite turbidity 400 m off the beach on cloudless days; always saying "clear" would be right 87 %). *Waves* come from Copernicus' finer models (4.2 km Mediterranean, 2.5 km Black Sea), and from ECMWF where those are missing, levelled on what buoys measure. A word counts as right when the measured height lies within it, give or take the 10 cm by which two satellites over the same water differ.
- Five Aegean buoys, 59,993 looks between 2008 and 2022 (`buoys`): word right 89 %, under or over 50 cm right 89 %, off by 16 cm, no lean either way; on seas below 50 cm the word is right 87 %. Learnt from four buoys and tried on the fifth it is 88.6 %. This is the number to quote.
- Satellites, 32,541 heights brought to the buoys' level (`score`): 93 % (ECMWF alone 88 %), 90 % off Muğla (87 %), 11 cm off. Kinder than the buoys, because the model's archive was corrected afterwards, partly with the same satellites.
- Beside the coast (Aegean, March to December 2026, all days, one-off analysis): 86 % within 5 km of land (1,211 heights), 81 % where land lies less than 10 km upwave (353 heights, give or take 4). These heights are smoothed along the track, which hides narrow lees; against the unsmoothed ones, which carry more noise, it is 82 % and 77 %.
- Do not level the forecast on satellites: they show 30-40 cm on a sea that buoys call calm. Until 29 December 2026 it was, and forecasts on calm days came out 14 cm too high.
- Not measured: the Black Sea against buoys (none of the five lies there; its level is carried over by way of the satellites), real forecasts instead of the archive, and waves inside a small cove, which no satellite or buoy sees. There the forecast rests on the SWAN tables below and on the local wind.

Waves inside coves (`pipeline/tools/swan_coves.py`, tables in `clearspot/scoring/coves.json`): SWAN 41.51 (TU Delft, GPL, built by `pipeline/swan/Dockerfile`, used only to make the tables, never shipped) carries a wave from 16 directions over the EMODnet depths and the DEM's shores on a 50 m grid, 13 km across. A table holds, per direction, the share of the wave model's height that reaches the swimmers and the open water over which local wind can raise waves. Coves without a table keep the old shelter rule. Work out new ones with `tables <tile>` (about 35 s a box), then `collect`.
- SWAN gives the published answers of its own refraction and shoaling examples.
- Against 158 satellite passes close beside land (unsmoothed): off by 22.4 cm, the old rule 24.9 cm (2.5 less, surely between 0.5 and 4.6), the wave model alone 23.3 cm (no sure difference); word right 73, 72 and 76 %. Against the smoothed heights the tables and the old rule are level (19 and 20 cm) and the wave model alone is ahead (17 cm). So the gain on open water is small; what the tables are for, the inside of a cove, has no measurement.
- One wave length (5 s) stands for all: 3.5 to 7 s moves the share by up to 0.15. At Muğla's 278 coves the tables made forecasts calmer: 11 cm on average instead of 15 over 36 runs, another word in 29 % of them. If people report more waves than said, look here first.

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
