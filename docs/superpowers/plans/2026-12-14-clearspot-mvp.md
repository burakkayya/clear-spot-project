# ClearSpot MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build every module of the ClearSpot plan with a solid core: a Python pipeline that turns open satellite/model/OSM data into per-tile score files for all of Turkey, an on-device TypeScript recommendation engine, and an Angular + Capacitor app (web, Android, iOS project) with map-first UI, 9 languages, a real-geometry low-poly 3D scene, sea module, notifications and SEO site pages.

**Architecture:** The pipeline (Docker, Python 3.12) writes gzip JSON/binary files per 1°×1° tile into `data/out/` (later R2); a Caddy container serves them with CORS and HTTP ranges at `http://localhost:8787`. `packages/engine` (framework-free TS) reads those files and ranks places on the device. `app/` (Angular + Capacitor) renders map (MapLibre + PMTiles), detail, search (self-hosted Photon), 3D (three.js from the same vector/terrain tiles), and prerendered site pages.

**Tech Stack:** Python 3.12 (numpy, xarray, cfgrib/eccodes, pvlib, pysteps, rasterio, osmium, shapely, pyproj, fastapi, boto3, pyarrow, pytest), Docker Compose, Caddy, OSRM (MLD), Photon, Planetiler (Java 21), Node 22, TypeScript, vitest, Angular (latest stable), Capacitor (latest stable), MapLibre GL JS, pmtiles, three.js, @mapbox/vector-tile + pbf, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-clearspot-design.md` (§12 overrides earlier sections) and `PRODUCT.md`. Read both before any task.

## Global Constraints

- Coverage is all of Turkey: bbox lon 25.60–44.90, lat 35.75–42.15. Tiles are 1°×1°, id `t{lat}_{lon}` from the SW corner integers (Ankara city → `t39_32`). Pilot tiles (tuned, demoed, processed first): `t39_32`, `t40_32`, `t36_27`, `t36_28`, `t36_29`, `t37_27`, `t37_28`.
- Score grid step 0.02°; nowcast step 15 min over 0–5 h (21 steps incl. t0); travel origin grid 0.05°; model grid 0.1°.
- Sunny = DNI > 120 W/m² (WMO). Sun probability stored as uint8 0–100; 255 = sun below horizon/no data.
- Location never leaves the device; no endpoint receives coordinates finer than a 1 km cell (feedback only). Photon queries carry no location bias.
- No ads, no paid APIs (Open-Meteo, Google Maps API, MGM, Solcast, Turkish radar, ESA WorldCover, Ministry of Health data are forbidden).
- Copy rules: never "kesin/certain", "tedavi", "güvenli deniz/safe to swim", "temiz deniz/clean sea", bacteria/hygiene. "Bilgiler tahminidir / Information is a forecast" only in the footer and terms. Only one feedback question: "Dünkü öneri doğru muydu? 👍 👎".
- Max one notification per saved place per day, only on state change.
- Languages: `en, tr, ru, de, ar, fr, es, it, zh-Hans`; auto by device language (first `navigator.languages` entry whose primary subtag matches; any `zh*` → `zh-Hans`), else `en`; manual override persisted. Arabic sets `dir="rtl"`. Voice: cheerful, witty, informal "you".
- Brand name only from `app/src/app/core/brand.ts` (`BRAND_NAME = 'ClearSpot'`) and `pipeline/clearspot/brand.py`.
- Times shown to users are Europe/Istanbul local time (UTC+3, no DST) for places in Turkey; computation in UTC.
- Wave classes (m, at the cove): Çarşaf 0–0.1, Çok sakin 0.1–0.3, Hafif dalgalı 0.3–0.5, Dalgalı 0.5–1.25, Çok dalgalı >1.25 (excluded from recommendations). Keys: `glassy, calm, light, wavy, rough`.
- Credentials only via env vars (`EUMETSAT_KEY`, `EUMETSAT_SECRET`, `CMEMS_USER`, `CMEMS_PASS`, `CDSE_USER`, `CDSE_PASS`, `CMSAF_USER`, `CMSAF_PASS`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`); missing → layer `disabled`, never a crash. `.env.example` lists them empty.
- ECMWF via AWS mirror `https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com/{YYYYMMDD}/{HH}z/{model}/0p25/{stream}/...` using `.index` byte ranges; S3 answers `SlowDown` under load → exponential backoff (1, 2, 4, 8, 16 s), max 6 tries, ≤ 4 concurrent requests.
- Commits: conventional prefix, end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Branch `feature/mvp`. Never commit `data/`.
- UI tasks: load the `impeccable` skill (installed at `../.claude/skills/impeccable`), read its `reference/craft-floor.md` before UI edits, and follow the direction contract in `.impeccable/surfaces/` once Task 19 writes it.

## Review Focus

1. User standing near a tile edge or the coast: engine must sample neighbor tiles (bilinear across the edge, no seam) and treat points outside the Turkey bbox as `outside_coverage` with a friendly message, not a crash. → tests in Task 18.
2. Stale or missing data (offline, live tile > 60 min old, a layer `disabled`): app shows last data with its time, engine still ranks with available layers. → tests in Tasks 20 and 21.
3. Arrival after sunset or before sunrise: sun minutes clamp to 0, window absent, ranking falls back to night mode suggestion. → test in Task 19.
4. Tourist with a non-Turkish device time zone: windows always shown in Europe/Istanbul time with the place's clock. → test in Task 18.
5. Long German/Russian strings and RTL Arabic in the bottom card and buttons: no overflow, mirrored layout. → Playwright test in Task 23.

---

## File Structure

```
.gitattributes, .env.example, docker-compose.yml, infra/Caddyfile, infra/osrm/, infra/photon/, infra/planetiler/
contracts/schema-v1.md, contracts/fixtures/{index.json, live.t39_32.json, model.t39_32.json, sea.t36_27.json, spots.t39_32.json, travel.t39_32.json, travel.t39_32.bin, metrics.json, climate.t36_27.json}
pipeline/Dockerfile, pipeline/pyproject.toml, pipeline/clearspot/..., pipeline/tests/...
packages/engine/package.json, src/{schema,tiles,grid,solar,horizon,travel,sun,comfort,sea,night,rank,notify,index}.ts, test/*.test.ts
app/ (Angular workspace), app/src/app/{core,features,scene,site}/..., app/src/assets/i18n/*.json, app/e2e/*.spec.ts, app/android, app/ios
docs/legal/{terms,privacy,sources}.{tr,en}.md, docs/KALAN-ISLER.md
```

Each task lists its exact files; keep one responsibility per file.

---

## Phase 0 — Contract

### Task 1: Tile contract, fixtures and repo tooling

**Files:**
- Create: `contracts/schema-v1.md`, `contracts/fixtures/*` (list above), `.gitattributes` (`* text=auto eol=lf`, binaries `-text`), `.env.example`, `docker-compose.yml` (services: `pipeline`, `api`, `data` (Caddy :8787 → `data/out`, CORS `*`, ranges on), `osrm`, `photon` behind profiles `routing`/`search`), `infra/Caddyfile`.

**Interfaces — Produces (the contract every later task uses):**
- `index.json`: `{schema:1, generatedAt, layers:{ecmwf,fci,hsaf,cmems,s2,sarah,era5: "ok"|"disabled"|"stale"}, tiles:{[tileId]:{live?:iso, model?:iso, sea?:iso, static?:iso, travel?:iso, climate?:iso}}, attribution:string[]}`
- `live.{tile}.json` (served gzipped as `v1/live/{tile}.json.gz`): `{schema:1, tile, issuedAt, validFrom, stepMinutes:15, steps:21, grid:{lat0,lon0,dLat:0.02,dLon:0.02,nLat:50,nLon:50}, fields:{sunProb:b64u8[steps*nLat*nLon], precipRate:b64u8 (mm/h×10, cap 254), precipType:b64u8 (0 none,1 rain,2 snow,3 mixed), cloudTopM?:b64u16le, fogTopM:b64u16le (0=none)}, hourly:{hours:6, t2m:b64i8 (°C), wind10:b64u8 (m/s×4), windDir:b64u8 (deg/2), gridStep:0.1, nLat:10, nLon:10}, sources:string[]}` — row-major, south-to-north rows, west-to-east columns, time outermost.
- `model.{tile}.json`: `{schema:1, tile, run, issuedAt, grid:{lat0,lon0,dLat:0.1,dLon:0.1,nLat:10,nLon:10}, blocks:{dates:[d1,d2], parts:["morning","noon","afternoon"], sunProb:b64u8[2*3*n]}, daily:{dates:[15], sunProb:b64u8, precipProb:b64u8, tmax:b64i8, tmin:b64i8, ensembleSpread:b64u8}}`. Part windows (local): morning 08–11, noon 11–14, afternoon 14–17.
- `sea.{tile}.json`: `{schema:1, tile, issuedAt, hours:[iso×25] (3-hourly, 72 h), spots:{[spotId]:{hs:number[], cls:("glassy"|"calm"|"light"|"wavy"|"rough")[], swellH:number[], windSeaH:number[], periodS:number[], dirDeg:number[], clarity:number[] (0–100), foam:number[] (0–100), clarityMeasuredAt?:iso}}}`
- `spots.{tile}.json` (`v1/static/{tile}/spots.json.gz`): `{schema:1, tile, builtAt, spots:[{id:"osm-{n|w|r}{id}", kind:"park"|"viewpoint"|"picnic"|"peak"|"garden"|"beach"|"cove", name:{default:string,[lang]?:string}, lat, lon, ele, quality:0–100, horizon:number[72] (deg, 5° bins from north clockwise), shelter:number[12] (0–100, 30° sectors, wind FROM direction), access:"car"|"walk"|"boat", accessWalkMin?:number, sea?:{normalDeg, exposure:number[8] (0–100, 45° sectors of wave FROM dir), substrate:"sand"|"pebble"|"rock"|"unknown", riverMouthKm:number, depthM:number}}]}`
- `travel.{tile}.json` + `.bin`: header `{schema:1, tile, origins:{lat0,lon0,d:0.05,nLat:20,nLon:20}, dests:string[] (spot ids, any tile), unit:"min", unreachable:255}`; body uint8 `[nLat*nLon][dests.length]`.
- `metrics.json`: `{schema:1, status:"ok"|"pending", updatedAt, horizons:{"0-1":{hitRate,brier,falseAlarm,n},"1-3":{...},"3-5":{...}}, tiles:{[tile]:{week:{hitRate,n}}}, gate:{falseAlarm03Max:0.15, pass:boolean|null}}`
- `climate.{tile}.json`: `{schema:1, tile, source:"era5"|"sarah3", months:[12×{sunnyHoursFrac:number, waveCalmFrac?:number}], spots?:{[id]:{flex:number[12]}}}`
- Fixtures contain real-shaped data for Ankara (`t39_32`) with at least: 3 spots (Göksu Parkı-like park, a viewpoint at 1200 m, a peak above fog), sunProb with a cloud band moving east, one cell `255`; Muğla `t36_27` sea fixture with one `glassy` cove, one `rough` cove, one `boat` access cove.

- [ ] **Step 1:** Write `contracts/schema-v1.md` exactly as the Interfaces block above (field tables + encoding rules: base64 of raw little-endian arrays, gzip on the wire, `schema` integer bump on breaking change).
- [ ] **Step 2:** Generate fixtures with a small script `contracts/make_fixtures.py` (stdlib only) and commit both script and output.
- [ ] **Step 3:** `docker compose config` → exits 0. `docker compose up -d data` then `curl -s -H "Range: bytes=0-9" -o /dev/null -w "%{http_code}" http://localhost:8787/README` style check against a file in `data/out` → `206`.
- [ ] **Step 4:** Commit `chore: add tile contract, fixtures and compose skeleton`.

---

## Phase 1 — Pipeline core (Python, run everything via `docker compose run --rm pipeline ...`)

### Task 2: Pipeline package, config and tile math

**Files:** Create `pipeline/Dockerfile` (python:3.12-slim + libeccodes, gdal via rasterio wheels, osmium wheels), `pipeline/pyproject.toml` (package `clearspot`, extras `dev`), `pipeline/clearspot/{__init__,brand,config,tiles}.py`; Test `pipeline/tests/test_tiles.py`.

**Interfaces — Produces:**
- `config.TURKEY_BBOX = (25.60, 35.75, 44.90, 42.15)` (lon_min, lat_min, lon_max, lat_max); `PILOT_TILES`; `GRID_STEP=0.02`; `MODEL_STEP=0.1`; `TRAVEL_STEP=0.05`; `OUT_DIR` (env `CLEARSPOT_OUT`, default `/data/out`); `RAW_DIR` (`/data/raw`); `Settings` dataclass reading all credential env vars → `has_eumetsat`, `has_cmems`, `has_cdse`, `has_cmsaf`, `has_r2` booleans.
- `tiles.tile_id(lat: float, lon: float) -> str`; `tiles.tile_bounds(tid: str) -> tuple[float,float,float,float]`; `tiles.turkey_tiles() -> list[str]` (tiles intersecting bbox); `tiles.grid_coords(tid, step) -> tuple[np.ndarray, np.ndarray]` (cell centers, lat ascending, lon ascending; n = 1/step).

- [ ] **Step 1: failing tests**
```python
def test_tile_id_ankara(): assert tile_id(39.93, 32.85) == "t39_32"
def test_tile_id_negative_edge(): assert tile_id(37.0, 27.0) == "t37_27"
def test_bounds(): assert tile_bounds("t36_28") == (28.0, 36.0, 29.0, 37.0)
def test_turkey_tiles_contains_pilots(): assert set(PILOT_TILES) <= set(turkey_tiles())
def test_turkey_tile_count(): assert 100 <= len(turkey_tiles()) <= 140
def test_grid_centers(): la, lo = grid_coords("t39_32", 0.02); assert len(la) == 50 and abs(la[0]-39.01) < 1e-9 and abs(lo[-1]-32.99) < 1e-9
def test_settings_without_env(monkeypatch): assert Settings.from_env().has_eumetsat is False
```
- [ ] **Step 2:** `docker compose build pipeline && docker compose run --rm pipeline pytest tests/test_tiles.py -q` → fails (import error).
- [ ] **Step 3:** Implement. **Step 4:** same command → 7 passed. **Step 5:** commit `feat(pipeline): config and tile math`.

### Task 3: Sun geometry and clear-sky DNI

**Files:** `pipeline/clearspot/sun/{__init__,geometry,clearsky}.py`; test `pipeline/tests/test_sun.py`.

**Interfaces — Produces:** `geometry.solar_position(times: pd.DatetimeIndex, lat: float|ndarray, lon: float|ndarray) -> (elevation_deg, azimuth_deg)` (pvlib SPA); `clearsky.dni_clear(times, lat, lon, elevation_m) -> ndarray` (pvlib Ineichen, monthly Linke turbidity from pvlib); `clearsky.SUNNY_DNI = 120.0`; `clearsky.is_sunny(dni) -> ndarray[bool]`.

- [ ] **Step 1: tests:** Ankara (39.93, 32.85) on 2026-12-21 09:45 UTC: elevation 26.6 ± 0.5°, azimuth 180 ± 3°; DNI clear at that moment between 700 and 1000 W/m²; at 16:00 UTC elevation < 0 and `dni_clear == 0`; `is_sunny(np.array([119.9, 120.1]))` → `[False, True]`.
- [ ] **Step 2–4:** run `pytest tests/test_sun.py` fail → implement → pass. **Step 5:** commit `feat(pipeline): sun geometry and clear-sky DNI`.

### Task 4: ECMWF open-data source (AWS mirror)

**Files:** `pipeline/clearspot/sources/{__init__,http,ecmwf}.py`; tests `pipeline/tests/test_ecmwf.py`, fixture `pipeline/tests/data/ecmwf_sample.index` (5 real index lines).

**Interfaces — Produces:**
- `http.get_with_backoff(url, headers=None, *, max_tries=6) -> bytes` (retries on HTTP 503/`SlowDown` XML and connection errors with delays 1,2,4,8,16 s; injectable `sleep` for tests).
- `ecmwf.latest_run(now: datetime, model="ifs", stream="oper") -> datetime` (newest of 00/06/12/18 whose step-0 index exists; probes newest first).
- `ecmwf.fetch(run: datetime, steps: list[int], params: list[str], *, model="ifs", stream="oper", levels: dict[str,list[int]]|None=None, bbox=TURKEY_BBOX) -> xr.Dataset` with dims `(step, latitude, longitude)` (+`number` for enfo, `level` for pressure params), Turkey-subset, variables named by ECMWF short name, `valid_time` coordinate. Downloads only the byte ranges listed in the index for the requested params; caches GRIB pieces in `RAW_DIR/ecmwf/{run}/`.
- Params used: oper/aifs `tcc,lcc,mcc,hcc,ssrd,2t,10u,10v,tp,ptype` (ptype only IFS), pressure `t,r` at `1000,925,850,700`; wave stream `swh,mwd,mwp,pp1d`; enfo `tcc,tp,2t`.

- [ ] **Step 1: tests (offline, HTTP mocked with `responses`)**: index parsing returns `_offset/_length` for `tcc` step 6; `fetch` requests exactly one `Range: bytes=a-b` per param×step; SlowDown twice then 200 → succeeds with 2 sleeps `[1,2]`; 6 failures → raises `SourceUnavailable`.
- [ ] **Step 2:** one `@pytest.mark.network` test: `fetch(latest_run(now), [0,3], ["tcc","2t"])` → dataset with `tcc` in [0,1], latitude spanning 35.75–42.15.
- [ ] **Step 3–4:** implement; `pytest -m "not network"` pass; then `pytest -m network tests/test_ecmwf.py` pass (record runtime in commit body). **Step 5:** commit `feat(pipeline): ECMWF open data source via AWS mirror`.

### Task 5: Model-based sun probability, regridding, inversion fog top

**Files:** `pipeline/clearspot/scoring/{__init__,sunprob,regrid,inversion}.py`; tests `test_sunprob.py`, `test_inversion.py`.

**Interfaces:**
- Consumes: Task 3 `dni_clear`, Task 4 dataset.
- Produces: `regrid.to_grid(da: xr.DataArray, lat: ndarray, lon: ndarray) -> xr.DataArray` (bilinear; time dims kept); `regrid.to_times(da, times) -> xr.DataArray` (linear in time; for cloud fraction clamp 0–1); `sunprob.transmittance(tcc,lcc,mcc,hcc) -> ndarray` (`τ = (1-0.9·lcc)(1-0.7·mcc)(1-0.4·hcc)`, then blended 50/50 with `1-0.75·tcc^3.4` (Kasten–Czeplak)); `sunprob.sun_probability(dni_cs, tau, spread=0.15) -> ndarray[uint8]` (P(dni_cs·τ·N(1,spread) > 120)·100 via normal CDF; 255 where elevation ≤ 0); `inversion.fog_top_m(t_levels: dict[int,ndarray], z_levels_m: dict[int,ndarray], lcc, surface_ele_m) -> ndarray[uint16]` (0 when no inversion or lcc < 0.5; else height of the inversion top above sea level).
- [ ] **Step 1: tests:** clear sky (all cloud 0) at noon → prob ≥ 95; overcast low cloud 1.0 → prob ≤ 5; thin high cloud only (hcc 1, others 0) → prob ≥ 60 (thin cirrus passes); night cell → 255; regrid of a linear ramp reproduces the ramp at interior points within 1e-6; inversion: temps 1000:−2, 925:+4, 850:+1 °C with lcc 0.9 and ground 900 m → fog top ≈ height of 925 hPa level (±100 m); no inversion → 0.
- [ ] **Step 2–4:** fail → implement → pass. **Step 5:** commit `feat(pipeline): model sun probability and inversion fog top`.

### Task 6: Comfort, precipitation, icing

**Files:** `pipeline/clearspot/scoring/{comfort,precip,icing}.py`; test `test_comfort_precip.py`.

**Interfaces — Produces:** `comfort.feels_like(t2m_c, wind_ms, sun_wm2) -> ndarray` (simplified UTCI: `t + 0.0047·sun_eff − 0.7·(wind^0.75)` clamped to UTCI-like range; document the formula in the docstring) and `comfort.comfort_class(feels) -> ndarray[int]` (0 very cold <−13, 1 cold −13..0, 2 cool 0..9, 3 comfortable 9..26, 4 hot >26); `precip.rate_and_type(tp_mm_per_h, ptype) -> (uint8 rate×10, uint8 type)`; `icing.icy(t2m_c, precip_last12h_mm) -> bool ndarray` (t2m ≤ 1 and precip ≥ 0.5).
- [ ] Steps: tests for boundaries (feels at 15 °C, 0 wind, 500 W/m² > 15; class of 20 → 3; rate 12.34 mm/h → 123; icy(0.5, 1.0) → True; icy(2, 5) → False) → implement → pass → commit `feat(pipeline): comfort, precipitation and icing`.

### Task 7: Live/model tile export, index, publishing

**Files:** `pipeline/clearspot/export/{__init__,encode,live,model,index}.py`, `pipeline/clearspot/publish.py`; tests `test_export.py` (validate against `contracts/fixtures` shapes via `jsonschema` schemas generated from `contracts/schema-v1.md` into `contracts/json/*.schema.json`).

**Interfaces — Produces:** `encode.b64(arr: ndarray, dtype) -> str`; `live.build_live_tile(tid, issued_at, fields: dict[str, ndarray], hourly: dict[str, ndarray], sources: list[str]) -> dict`; `model.build_model_tile(...) -> dict`; `index.update_index(out_dir, tile_updates: dict[str, dict], layers: dict[str,str]) -> dict` (atomic write via temp file + rename); `publish.Publisher` protocol with `LocalPublisher(out_dir)` and `R2Publisher(settings)`; `publish.get_publisher(settings) -> Publisher` (R2 when `has_r2`); `Publisher.put_json_gz(key: str, obj: dict)`, `put_bytes_gz(key, data: bytes)`.
- [ ] Steps: tests (build_live_tile output validates against `live.schema.json`; decoding sunProb returns the input array; gz files written under `v1/live/{tid}.json.gz`; index keeps other tiles' entries on update; R2Publisher not constructed without credentials) → implement → pass → commit `feat(pipeline): tile export, index and publishers`.

### Task 8: Live and model runs, CLI, scheduler, feedback API

**Files:** `pipeline/clearspot/{runs,cli,scheduler}.py`, `pipeline/clearspot/api/{__init__,app,store}.py`; tests `test_runs.py`, `test_api.py`, `test_cli.py`.

**Interfaces — Produces:**
- `runs.run_live(now, tiles: list[str]) -> dict` (model-interpolated 0–5 h at 15 min until FCI exists, Task 15 plugs `nowcast.blend` in through `runs.LIVE_LAYERS`); `runs.run_model(now, tiles) -> dict` (blocks for next 2 days, daily 15 days from enfo + oper); both return `{tile: issuedAt}` and update index.
- CLI (`python -m clearspot` / console script `clearspot`): `live [--tiles pilot|all|t39_32,...]`, `model`, `sea`, `static`, `travel`, `climate`, `verify`, `backtest --from --to`, `serve-api`, `schedule` (loop: live every 10 min, model+sea on each new ECMWF run, verify 03:00 UTC, static/travel/climate monthly, site rebuild hook daily).
- API (FastAPI): `POST /v1/feedback` body `{cell:str (1 km cell id "c{lat*100:int}_{lon*100:int}"), spotId?:str, verdict:"up"|"down", date:"YYYY-MM-DD", lang:str}` → 204; rejects other fields' formats with 422; in-memory rate limit 30/min per client IP (IP never stored); `GET /health` → `{"ok":true}`; storage SQLite at `/data/feedback.sqlite`.
- [ ] Steps: tests (run_live with a stubbed source writes `v1/live/t39_32.json.gz` and index; feedback 204 and row stored without ip; 31st request in a minute → 429; cell with 4 decimals rejected 422; CLI `--tiles pilot` resolves to PILOT_TILES) → implement → pass → real run: `docker compose run --rm pipeline clearspot live --tiles pilot` writes 7 files; commit `feat(pipeline): live/model runs, CLI, scheduler and feedback API`.

---

## Phase 2 — Geodata and static tiles

### Task 9: OSM candidates

**Files:** `pipeline/clearspot/candidates/{__init__,osm_extract,rank,coast}.py`; tests `test_candidates.py` with `pipeline/tests/data/mini.osm` (hand-written XML: 2 named parks, 1 unnamed tiny park, 1 viewpoint, 1 beach polygon with coastline way, 1 beach with no road within 1.5 km).

**Interfaces — Produces:** `osm_extract.extract(pbf_path, tiles: list[str]) -> dict[str, list[Candidate]]` (osmium SimpleHandler with node locations; kinds from tags: `leisure=park|garden`, `tourism=viewpoint|picnic_site`, `natural=peak` with `ele`, `natural=beach`, `leisure=beach_resort`, coves = `natural=bay` within 300 m of beach or `natural=beach` under 2 ha); `Candidate` dataclass `(id, kind, name: dict[str,str], lat, lon, area_m2, tags)`; `rank.select(cands, cap=400) -> list[Candidate]` (score: named +40, area log-scaled up to +30, wikidata +15, kind bonus viewpoint/beach +10; drop unnamed parks < 5000 m²); `coast.orientation(beach, coastline_ways) -> float` (normal pointing to sea, degrees); `coast.exposure(normal_deg, land_mask_sampler) -> list[int]` (8 sectors, fetch up to 50 km, 0–100); `coast.access(beach_point, road_index) -> ("car"|"walk"|"boat", walk_min|None)` (car if drivable road within 200 m, walk if within 1.5 km, else boat).
- [ ] Steps: tests (named parks kept, tiny unnamed dropped; multilingual `name:en/ru/de/ar/fr/es/it/zh` copied; beach normal points away from land ±20°; boat access detected) → implement → pass → real run on Turkey PBF for pilot tiles prints counts per tile → commit `feat(pipeline): OSM candidate extraction`.

### Task 10: DEM, horizon and wind shelter

**Files:** `pipeline/clearspot/terrain/{__init__,dem,horizon,shelter}.py`; tests `test_terrain.py`.

**Interfaces — Produces:** `dem.ensure_tiles(tids) -> list[Path]` (Copernicus GLO-30 COGs from `https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N{lat}_00_E{lon:03d}_00_DEM/...tif`, cached in `RAW_DIR/dem`); `dem.Sampler(paths)` with `.height(lat, lon) -> ndarray` (bilinear, nodata→0 at sea); `horizon.profile(sampler, lat, lon, ele=None, radius_m=20000) -> list[float]` (72 bins, max elevation angle with earth curvature correction, step 30 m near → 200 m far); `shelter.sectors(sampler, buildings: STRtree, lat, lon) -> list[int]` (12 sectors; obstruction = max over 30–200 m upwind of `atan(h_obstacle_above_point / dist)`; shelter % = clamp(obstruction_deg × 2.2, 0, 80)).
- [ ] Steps: synthetic DEM (a 500 m cone 2 km east of the point): horizon bin at 90° ≈ atan(500/2000) ≈ 14° ± 1, other bins < 2°; building 20 m tall 40 m north → shelter[0] ≥ 40, shelter[6] == 0 → implement → pass → network test downloads `N39 E032` tile and samples Ankara Kale ≈ 980 m ± 40 → commit `feat(pipeline): DEM horizon and wind shelter`.

### Task 11: Static tiles and sea attributes (EMODnet)

**Files:** `pipeline/clearspot/export/static.py`, `pipeline/clearspot/sources/emodnet.py`; test `test_static.py`.

**Interfaces — Produces:** `emodnet.depth_at(lat, lon) -> float` (WCS GetCoverage small window, cached per tile); `static.build_spots_tile(tid, candidates, sampler, buildings, coast_ctx) -> dict` matching `spots.schema.json`; CLI `clearspot static --tiles` writes `v1/static/{tid}/spots.json.gz` and index `static`.
- [ ] Steps: test builds a tile from `mini.osm` + synthetic DEM and validates schema → implement → pass → real run for pilot tiles → commit `feat(pipeline): static spot tiles`.

### Task 12: OSRM, Photon and travel tables

**Files:** `infra/osrm/prepare.sh` (osrm-extract car.lua → partition → customize, MLD, Turkey PBF; fallback flag `--region pilot` uses osmium extract of pilot bbox+1° if extract OOMs), `infra/photon/prepare.sh` (unpack TR dump into volume), `pipeline/clearspot/routing/{__init__,osrm,travel}.py`; tests `test_travel.py`.

**Interfaces — Produces:** `osrm.table(sources: list[(lat,lon)], dests: list[(lat,lon)], base=os.environ.get("OSRM_URL","http://osrm:5000")) -> ndarray[float] minutes` (chunks of ≤ 100×100, `annotations=duration`); `travel.build_travel(tid, dest_spots: list[Spot]) -> (header: dict, body: bytes)` (origins 20×20 at 0.05° in tile, dests = spots in 3×3 neighborhood sorted by quality, ≤ 900; minutes rounded, ≥255 → 255; walk/boat access adds `accessWalkMin`); CLI `clearspot travel --tiles`.
- [ ] Steps: mocked OSRM returns fixed matrix → body bytes equal expected; unreachable null → 255; header validates → implement → pass → `docker compose --profile routing up -d osrm photon` after prepare scripts; `curl "http://localhost:5000/route/v1/driving/32.85,39.93;32.75,39.90"` → `"code":"Ok"`; `curl "http://localhost:2322/api?q=Kızılay&limit=1"` → feature in Ankara; real travel run for pilot tiles → commit `feat: OSRM/Photon infra and travel tables`.

### Task 13: Map and terrain tiles

**Files:** `infra/planetiler/build.sh` (planetiler-openmaptiles jar, `--area=turkey --osm-path=data/raw/osm/turkey-latest.osm.pbf --output=data/out/tiles/turkey.pmtiles --maxzoom=14`), `pipeline/clearspot/terrain/rgb_tiles.py`; test `test_rgb_tiles.py`.

**Interfaces — Produces:** `rgb_tiles.encode(h_m: ndarray) -> ndarray[uint8 (…,3)]` (Mapbox terrain-RGB: `h = -10000 + (R·65536 + G·256 + B)·0.1`); `rgb_tiles.decode(rgb) -> ndarray`; `rgb_tiles.build(tids, zmin=8, zmax=12, out="data/out/tiles/terrain.pmtiles")` (512 px WebP lossless tiles via `pmtiles` Python writer). Turkey-wide output path `tiles/terrain.pmtiles`.
- [ ] Steps: roundtrip encode/decode within 0.1 m for −400..5200 m; tile count for one 1° tile at z12 equals mercantile count → implement → pass → run Planetiler (Turkey) and terrain build (pilot tiles first, then all) → `curl -r 0-126 http://localhost:8787/tiles/turkey.pmtiles | head -c 7` → `PMTiles` → commit `feat: vector and terrain PMTiles`.

---

## Phase 3 — Sea, satellite nowcast, verification, climate

### Task 14: Sea module

**Files:** `pipeline/clearspot/scoring/sea.py`, `pipeline/clearspot/sources/{cmems,sentinel2}.py`, `pipeline/clearspot/export/sea.py`; test `test_sea.py`.

**Interfaces — Produces:** `sea.cove_wave(hs_off, dir_from_deg, exposure8) -> float` (hs × exposure[sector]/100, sector = round(dir/45)%8); `sea.split_swell(hs, mwp, pp1d, wind10) -> (swellH, windSeaH)` (wind sea from fetch-limited estimate `0.0248·U²/9.81·…` capped by hs, swell = sqrt(max(hs²−ws²,0))); `sea.wave_class(h) -> str` (constraints table); `sea.clarity(base, hs, substrate, rain72_mm, river_km, chl=None) -> int` (base: sand 70, pebble 85, rock 90, unknown 75 when no measurement; resuspension penalty: thresholds sand 0.25 m, pebble 0.6 m, rock 0.9 m, penalty 60·(hs−thr)/thr clamp 0–60; runoff penalty min(30, rain72·0.6·max(0,1−river_km/5)); chl penalty min(20, chl·8)); `sea.foam(hs, onshore_wind_ms, chl=None) -> int`; `cmems.available(settings)`, `sentinel2.available(settings)` gated adapters with `fetch_turbidity(tile)` raising `LayerDisabled`; CLI `clearspot sea --tiles` writes `v1/sea/{tid}.json.gz`.
- [ ] Steps: tests from constraints (`wave_class(0.05)=="glassy"`, `(0.3)=="light"` boundary goes up, `(1.3)=="rough"`; sheltered cove exposure 10 → 2.0 m offshore gives 0.2 m; pebble clarity at hs 0.2 no rain ≥ 80; sand at hs 0.6 with 40 mm rain near river ≤ 40; foam 0 for hs 0.2) → implement → pass → real sea run for Muğla tiles → commit `feat(pipeline): sea module`.

### Task 15: Satellite layers, nowcast, parallax, cirrus (gated)

**Files:** `pipeline/clearspot/sources/{eumetsat_fci,hsaf}.py`, `pipeline/clearspot/nowcast/{__init__,parallax,cirrus,advect,blend}.py`; tests `test_nowcast.py`, `test_fci_reader.py` with synthetic NetCDF written in-test (variables `cloud_state` CLM, `cloud_top_height` CTTH, `cloud_optical_thickness`/`cloud_phase` OCA; reader maps names via a table and fails loudly on unknown structure).

**Interfaces — Produces:** `eumetsat_fci.latest(settings, products=("CLM","CTTH","OCA"), bbox=TURKEY_BBOX) -> xr.Dataset` (eumdac + Data Tailor ROI; `LayerDisabled` without keys); `parallax.correct(cloud_mask, cth_m, lat, lon, sat_lon=0.0) -> ndarray` (shift each cloudy pixel toward nadir by `cth·tan(viewing zenith)`; project shadow with solar zenith/azimuth); `cirrus.is_thin(phase, cot, threshold=3.6) -> bool ndarray`; `advect.forecast(prob_now: ndarray[t=2+], steps=20, members=20, seed=0) -> ndarray[member, step, y, x]` (pysteps Lucas–Kanade motion + semi-Lagrangian extrapolation, members by perturbing motion field ±10%); `blend.weights(lead_min) -> float` (1.0 at 0 → 0.5 at 90 min → 0.0 at 300 min, piecewise linear, region-overridable); `blend.combine(nowcast_prob, model_prob, lead_min) -> ndarray`. `runs.LIVE_LAYERS` uses these when `has_eumetsat`.
- [ ] Steps: synthetic cloud blob moving 2 px/step east → advected blob centroid after 5 steps within 1 px of truth; parallax shift for 10 km cloud at Ankara viewing zenith ~47° ≈ 10.7 km toward south-west; cirrus thin; blend weights at 0/90/300; reader maps synthetic file; `latest()` without keys raises `LayerDisabled` → implement → pass → commit `feat(pipeline): satellite nowcast layers (gated)`.

### Task 16: Verification and backtest

**Files:** `pipeline/clearspot/verify/{__init__,archive,sarah,metrics,feedback}.py`; test `test_verify.py`.

**Interfaces — Produces:** `archive.record(issued_at, tile, lead_min, sun_prob_u8)` → Parquet partitioned by date under `/data/archive`; `sarah.load_sdu(date, bbox) -> xr.DataArray` (minutes of sunshine per hour; `LayerDisabled` without CM SAF credentials); `metrics.score(forecast_prob: ndarray, observed_sunny: ndarray[bool]) -> dict(hitRate, brier, falseAlarm, n)` (forecast sunny = prob ≥ 50; falseAlarm = predicted sunny but observed not / predicted sunny); `metrics.write_metrics(out_dir, by_horizon, by_tile)` (status `pending` when no observations); `feedback.aggregate(db_path, days=7) -> dict[tile, upRatio]`; CLI `verify` and `backtest --from --to` (uses archived ECMWF runs from AWS for model layer).
- [ ] Steps: perfect forecast → hitRate 1, brier 0, falseAlarm 0; always-sunny on all-cloudy → falseAlarm 1; no observations → metrics status `pending` and `gate.pass` null → implement → pass → commit `feat(pipeline): verification metrics and backtest`.

### Task 17: Climate statistics and flexibility

**Files:** `pipeline/clearspot/climate/{__init__,era5,stats,flex}.py`, `pipeline/clearspot/export/climate.py`; test `test_climate.py`.

**Interfaces — Produces:** `era5.monthly_cloud(tile, years=range(2014, 2024)) -> xr.DataArray` (AWS ERA5 open data, hourly `total_cloud_cover`; cached aggregates); `stats.sunny_hours_frac(cloud_hourly, lat, lon) -> list[float]` (12 months, hours with P(sunny) ≥ 50 among daylight hours); `flex.flexibility(spot_daily_ok: ndarray[days, spots], spot_xy, radius_km=25) -> ndarray[spots]` (fraction of days with ≥ 1 OK spot within radius); export `v1/climate/{tid}.json.gz`.
- [ ] Steps: synthetic always-clear → frac 1.0 each month; flexibility with two complementary coves (one OK on odd days, other on even) → 1.0, single cove → 0.5 → implement → pass → real run for pilot tiles (network) → commit `feat(pipeline): climate stats and flexibility`.

---

## Phase 4 — Engine (TypeScript, `packages/engine`, vitest)

### Task 18: Engine core math and data access

**Files:** `packages/engine/{package.json,tsconfig.json,vitest.config.ts}`, `src/{schema,tiles,grid,solar,horizon,travel,time,index}.ts`, tests `test/{tiles,grid,solar,horizon,travel,time,contract}.test.ts`.

**Interfaces — Produces:**
- `schema.ts`: TS types mirroring every contract file (`IndexFile, LiveTile, ModelTile, SeaTile, SpotsTile, Spot, TravelHeader, Metrics, ClimateTile`).
- `tiles.ts`: `tileId(lat, lon): string`, `tileBounds(id): [w,s,e,n]`, `inTurkey(lat, lon): boolean`, `neighborTiles(id): string[]`.
- `grid.ts`: `decodeU8(b64): Uint8Array`, `decodeI8`, `decodeU16`; `class GridField { constructor(grid, data, steps) ; sample(lat, lon, step): number /* bilinear, ignores 255 neighbors */ }`; `class TiledField { constructor(fields: Map<string, GridField>); sample(lat, lon, step) }` (crosses tile edges seamlessly).
- `solar.ts`: `sunPosition(date: Date, lat, lon): {elevation, azimuth}` (NOAA algorithm), `sunTimes(date, lat, lon): {sunrise: Date|null, sunset: Date|null}`.
- `horizon.ts`: `sunVisible(horizon: number[72], elevation, azimuth): boolean`; `horizonFromSampler(heightAt: (lat,lon)=>number, lat, lon): number[]` (for arbitrary points, 72 bins, 10 km).
- `travel.ts`: `class TravelTable { constructor(header, body: Uint8Array); minutes(lat, lon, spotId): number|null }`; `fallbackMinutes(fromLat, fromLon, toLat, toLon): number` (haversine × 1.4 / 45 km/h × 60); `timeOfDayFactor(date): number` (Istanbul local: 07:30–09:30 and 17:00–19:30 → 1.3, 22:00–06:00 → 0.9, else 1.0); `range(min): [lo, hi]` (±20%).
- `time.ts`: `formatLocal(date, locale): string` (HH:mm in `Europe/Istanbul`), `roundTo15(date, dir: 'down'|'up')`.
- [ ] **Step 1: tests:** tileId parity with Python cases (Task 2); `TiledField.sample` at lon 32.999 vs 33.001 differs < 2 (no seam) using two fixture tiles; `inTurkey(48.85, 2.35)` false; `sunPosition` Ankara 2026-12-21T09:45Z elevation 26.6±0.5; Istanbul format with process TZ set to `America/New_York` still prints `12:45` for 09:45Z; travel fixture lookup equals byte; contract test parses every fixture with the TS types (runtime guard functions `isLiveTile` etc.).
- [ ] **Step 2–4:** `npm test -w packages/engine` fail → implement → pass. **Step 5:** commit `feat(engine): core math and tile access`.

### Task 19: Engine ranking, sea, night, notifications rules

**Files:** `src/{sun,comfort,sea,night,rank,notify}.ts`, tests `test/{rank,sea,night,notify}.test.ts`.

**Interfaces — Produces:**
- `sun.sunWindow(spot|point, live: TiledField, arrival: Date, stayMin: number, horizon?: number[]): {sunnyMinutes: number, window: [Date, Date]|null, probAtLeast: (min:number)=>number}` (15-min steps; per step P = grid prob/100 if sunVisible & before sunset else 0; expected minutes = Σ P·15; window = longest run with P ≥ 0.5 rounded to 15 min; `probAtLeast` via Poisson-binomial over steps).
- `comfort.feelsLike(t, wind, sun)`, `comfort.localWind(wind10, dirDeg, shelter[12])` (× (1 − shelter[sector]/100) × 0.7 for 1.5 m height).
- `sea.seaSummary(spotSea, at: Date): {cls, hs, clarity, foam, lineKeys: string[]}` (lineKeys e.g. `["sea.clear","sea.wave","sea.noFoam"]` + params).
- `night.nightScore(cloudProb, moonIllum, urbanFrac)`; `night.moonIllumination(date)`.
- `rank.recommend(input: {mode:'sun'|'sea'|'night', user:{lat,lon}, now: Date, stayMin?: number, spots: Spot[], live, model, sea?, travel?: TravelTable, icy?: (spot)=>boolean}): Recommendation[]` where `Recommendation = {spot, travelMin:[lo,hi], arrival: Date, score, sunnyMinutes, window, prob, comfortClass, aboveFog: boolean, sea?: SeaSummary, reasons: string[] /* i18n keys */}`; score per spec §12.3 (`goodMinutes − 0.35·travelMin`); `rough` coves and icy routes excluded; `nearestSunnyMinutes(recs): number|null`.
- `notify.shouldNotify(placeId, prevState, nextState, lastSentAt: Date|null, now): boolean` (state change AND not same Istanbul calendar day).
- [ ] **Step 1: tests:** spot 10 min away with sun beats spot 5 min away in cloud; arrival after sunset → sunnyMinutes 0, window null (Review Focus 3); `rough` cove never returned; boat cove ranked equally with car cove when same quality (spec §12.2); aboveFog true when spot ele > fogTop + 50; shouldNotify false second time same day, true next day on change, false without change.
- [ ] **Step 2–4:** fail → implement → pass. **Step 5:** commit `feat(engine): ranking, sea, night and notification rules`.

---

## Phase 5 — App (Angular + Capacitor)

### Task 20: App scaffold, data layer, i18n, direction contract

**Files:** `app/` via `npx @angular/cli@latest new app --routing --style=scss --ssr --skip-git` (standalone, zoneless if default), `app/capacitor.config.ts` (`appId: "app.clearspot"`, `appName` from brand), `npx cap add android`, `npx cap add ios`; `app/src/app/core/{brand,config,data.service,location.service,i18n.service,storage.service}.ts`, `app/src/assets/i18n/{en,tr,ru,de,ar,fr,es,it,zh-Hans}.json` (keys complete in `en` and `tr`; others filled in Task 23), `app/src/environments/*` (`dataBaseUrl`: web `http://localhost:8787`, Android `http://10.0.2.2:8787`; `photonUrl` `http://localhost:2322` / `http://10.0.2.2:2322`), `.impeccable/surfaces/...` direction contract; tests `*.spec.ts` with the CLI default runner.

**Interfaces — Produces:**
- `I18nService`: `lang: Signal<Lang>`, `t(key: string, params?: Record<string, string|number>): string`, `setLang(l)`, `detect(navigatorLanguages: readonly string[]): Lang`, `dir: Signal<'ltr'|'rtl'>`.
- `DataService`: `index(): Promise<IndexFile>`, `live(tile)`, `model(tile)`, `sea(tile)`, `spots(tile)`, `travel(tile)`, `metrics()`, `climate(tile)`; gzip handled via `DecompressionStream`; in-memory + Cache Storage cache with `issuedAt`; `staleness(tile): 'fresh'|'stale'|'missing'` (stale > 60 min).
- `LocationService`: `current(): Promise<{lat,lon}|null>` (Capacitor Geolocation; never sent anywhere).
- Impeccable: run `impeccable context` (cwd `app`'s repo root), then `reference/new-work.md` with the pinned direction (no roll: user pinned world "Sıcak ve sakin — krem zemin, güneş sarısı + deniz turkuazı vurgu, serif başlıklar" and first surface "Harita + çevredeki yerler", record `seed: none (pinned)` with these quotes) and write the six-block direction contract via `impeccable surface-brief write`. Global tokens in `app/src/styles/tokens.scss` (light theme driven by the physical scene: outdoors daylight), fonts fetched with `impeccable font-fetch`.
- [ ] Steps: tests (`detect(['de-AT','en'])` → `de`; `['zh-TW']` → `zh-Hans`; `['pt-BR','ja']` → `en`; `['ar-EG']` → dir rtl; missing key in `de` falls back to `en` value; DataService marks a 2-hour-old live tile `stale`) → implement → `npm test` pass; `npx ng build` succeeds; `npx cap sync android` succeeds → commit `feat(app): scaffold, data layer, i18n and design tokens`.

### Task 21: Map home screen

**Files:** `app/src/app/features/home/{home.page.ts,home.page.html,home.page.scss}`, `app/src/app/features/map/{map.component.ts, map-style.ts, pmtiles-protocol.ts}`, `app/src/app/features/home/best-card.component.ts`, `mode-switch.component.ts`, `app/src/app/core/{reco.service,deeplink}.ts`, footer component; e2e `app/e2e/home.spec.ts`.

**Interfaces:** Consumes engine `recommend`, DataService. Produces `RecoService.recs: Signal<Recommendation[]>`, `RecoService.mode: WritableSignal<Mode>` (auto: Nov–Mar `sun`, Jun–Sep coastal tile `sea`, after sunset `night` suggestion), `deeplink.navigate(lat, lon, platform)` (Android `google.navigation:q=` / `geo:`; iOS `maps://?daddr=`; web `https://www.google.com/maps/dir/?api=1&destination=`).
- Map style from `turkey.pmtiles` (OpenMapTiles layers) in the committed palette; spots as circles colored by score; user dot; P(sunny) raster overlay generated client-side from the live grid (canvas source).
- Bottom card: headline "Güneş {min} dk uzakta" / sea one-liner, place, window, %, comfort; 2 alternatives; "Git". Footer: "Bilgiler tahminidir".
- [ ] Steps: Playwright with fixtures served by a test server (route `**/v1/**` to `contracts/fixtures`): page shows map canvas, the best card names the fixture's best spot, "Git" link has destination coords, stale banner appears when fixture `issuedAt` is 2 h old (Review Focus 2) → implement with impeccable craft floor → `npx playwright test e2e/home.spec.ts` pass → `impeccable detect --json` on changed files, fix → commit `feat(app): map-first home screen`.

### Task 22: Spot detail, search, saved places, feedback, legal

**Files:** `features/spot/{spot.page.*, timeline.component.ts, days.component.ts}`, `features/search/{search.component.ts, photon.service.ts}`, `features/saved/{saved.page.*, saved.store.ts, plans.ts}`, `features/feedback/feedback-prompt.component.ts`, `features/settings/{settings.page.*, sources.page.*, legal.page.*}`, `docs/legal/{terms,privacy,sources}.{tr,en}.md` (rendered via a tiny markdown pipe), Android share intent filter in `AndroidManifest.xml` + `features/share/share-intent.ts`; e2e `app/e2e/{spot,search,saved,feedback}.spec.ts`.

**Interfaces:** `PhotonService.search(q: string, lang: Lang): Promise<Place[]>` (no lat/lon params; 250 ms debounce); `SavedStore` (Capacitor Preferences) `places: Signal<SavedPlace[]>`, `add`, `remove`, `plans: Signal<Plan[]>` (`{region tile or point, date}`); feedback prompt shows once per day only if a recommendation was opened yesterday; POST to `${apiBaseUrl}/v1/feedback` with 1 km cell; transparency badge visible only if `metrics.status==='ok'`.
- [ ] Steps: e2e (detail shows 0–5 h timeline and tomorrow blocks from fixtures; search "Kızılay" with mocked Photon returns list and request URL has no `lat=`; save → reload → still saved; feedback posts `{verdict:"up"}` with cell format `c3993_3285`; sources page contains all attribution strings from the spec; no screen text contains "kesin" or "güvenli") → implement → pass → commit `feat(app): detail, search, saved places, feedback and legal screens`.

### Task 23: Translations, RTL, long strings

**Files:** all `assets/i18n/*.json` complete; `app/e2e/i18n.spec.ts`; `app/scripts/check-i18n.mjs` (fails if any language misses a key present in `en`, or a value equals the English value for >20% of keys except brand/units).
- [ ] Steps: write translations (cheerful informal voice; Arabic gender-neutral); `node scripts/check-i18n.mjs` → exit 0; Playwright per locale (`locale` context option) → `<html lang>` and `dir` correct, bottom card and buttons have no horizontal overflow (`scrollWidth <= clientWidth`) in `de`, `ru`, `ar` (Review Focus 5) → commit `feat(app): nine languages with RTL`.

---

## Phase 6 — 3D scene

### Task 24: Real-geometry low-poly scene

**Files:** `app/src/app/scene/{scene.component.ts, tile-fetch.ts, mvt.ts, terrain-mesh.ts, buildings.ts, roads.ts, water.ts, landcover.ts, trees.ts, sun-light.ts, palette.ts, quality.ts, fallback2d.component.ts}`; tests `scene/*.spec.ts`; e2e `app/e2e/scene.spec.ts`.

**Interfaces — Produces:** `buildScene(center: {lat,lon}, radiusM=250, opts:{quality:'low'|'mid'|'high', now: Date}): Promise<THREE.Group>`; local ENU projection `toLocal(lat, lon, center): [x,z]` (meters, x east, z south), heights from terrain-RGB z12 (decode per Task 13 formula); `terrainMesh(samples, gridN)` (gridN 48/64/96 by quality; flat shading); `extrudeBuildings(features, heightAt)` (height = `render_height` or 3.2·levels or by type: house 6, apartments 15, default 8; base at terrain min under footprint); roads as ribbons by class width (motorway 12, primary 9, secondary 7, residential 5, path 2 m); water polygons at sea level 0 m (or terrain min for lakes); trees: real points if present, else deterministic Poisson-disk inside wood/park polygons seeded by `hash(round(lat*1e5), round(lon*1e5))`, density by class; palette ≤ 10 colors from DESIGN tokens; `sunLight(date, center)` from engine `sunPosition` (shadow map 1024/2048 by quality); `pickQuality(navigator)` (deviceMemory ≤ 3 or no WebGL2 → low; no WebGL → 2D fallback).
- [ ] Steps: unit (toLocal of center → [0,0]; 100 m north → z ≈ −100 ±0.5; building with levels 5 → 16 m; same seed → identical tree positions; terrain mesh vertex count = gridN²) → implement → e2e renders canvas for Ankara Kale fixture tiles and a screenshot is non-uniform (pixel variance > threshold) → commit `feat(scene): real-geometry low-poly 3D scene`.

### Task 25: Live effects (waves, clarity, weather particles, cloud shadows)

**Files:** `app/src/app/scene/{waves.ts, water-shader.ts, seabed.ts, precip-particles.ts, wind-particles.ts, cloud-shadows.ts}`; tests.

**Interfaces — Produces:** `waveLayers(sea: SeaSummary + swellH/windSeaH/periodS/dirDeg): GerstnerLayer[]` (swell: λ from period `g·T²/2π`, amplitude swellH/2, steepness 0.15; wind sea: shorter λ = 0.5× , steepness 0.35; glassy → amplitude ≤ 0.03 m); `seabedVisibility(clarity, depthM): number` (Beer–Lambert `exp(-k·depth)`, k from clarity: 100 → 0.05, 0 → 1.2 /m); particle systems sized by precipRate and wind; cloud shadows from live sunProb neighborhood drifting with wind.
- [ ] Steps: unit (glassy amplitude ≤ 0.03; rough adds foam > 0.5; visibility(90, 5) > visibility(30, 5); zero precip → zero particles) → implement → e2e Muğla cove fixture screenshot → commit `feat(scene): live sea, weather and cloud effects`.

---

## Phase 7 — Notifications, site, night mode, widget

### Task 26: Notifications and plan tracking

**Files:** `app/src/app/core/notify.service.ts`, Capacitor Local Notifications + Background Runner config (`app/src/runners/check.js`), FCM code behind `environment.fcm=false`; tests.
- Interfaces: `NotifyService.evaluate(now)` uses engine `shouldNotify`; plan stages: 7 days → trend, 3 days → probability, 1 day → blocks, same morning → best cove/spot. Texts from i18n.
- [ ] Steps: unit (stage selection by days left; second evaluation same day schedules nothing) → implement → Android emulator manual check logged in commit body → commit `feat(app): local notifications and plan tracking`.

### Task 27: Prerendered website pages

**Files:** `app/src/app/site/{landing.page.*, city.page.*, coves.page.*, climate.page.*}`, `app/src/app/site/site-data.ts` (build-time loader of `data/out` via `CLEARSPOT_DATA_DIR`), `app/scripts/routes.mjs` (generates prerender route list: 9 langs × cities from `site/cities.json` (Ankara, İstanbul, İzmir, Bursa, Antalya, Muğla, Eskişehir, Konya + all tile capitals list) × page kinds), `sitemap.xml` + `hreflang` generator; test `app/e2e/site.spec.ts`.
- [ ] Steps: build with fixtures dir → `dist/app/browser/tr/ankara/index.html` contains "Ankara'da bugün güneş nerede"; `en/ankara` contains English heading; sitemap lists `hreflang` alternates for all 9 languages; canonical uses `CLEARSPOT_SITE_URL` → commit `feat(site): prerendered city, cove and climate pages`.

### Task 28: Night mode UI and Android widget

**Files:** `app/src/app/features/home/night.*` (mode UI uses engine night score), `app/android/app/src/main/java/app/clearspot/widget/{SunWidget.kt, SunWidgetProvider.kt}`, `res/layout/sun_widget.xml`, `res/xml/sun_widget_info.xml`; app writes `widget.json` (nearest sun minutes, place name, updatedAt) via Capacitor Preferences group `clearspot.widget`.
- [ ] Steps: engine night test already in Task 19; Android `./gradlew :app:assembleDebug` succeeds; emulator shows widget with value after app run (screenshot saved to `artifacts/`) → commit `feat: night mode and Android widget`.

---

## Phase 8 — Integration and delivery

### Task 29: End-to-end local run, captures, PR, remaining tasks

**Files:** `app/e2e/tour.spec.ts` (full walkthrough, `video: 'on'`, 1280×800 and 390×844), `scripts/capture-android.sh` (adb screenrecord + screencap), `docs/KALAN-ISLER.md`, `docs/RUNBOOK.md`.
- [ ] **Step 1:** `docker compose up -d data api osrm photon`; pipeline `live`, `model`, `sea`, `static`, `travel`, `climate`, `verify` for pilot tiles with real data → index lists all 7 pilot tiles fresh.
- [ ] **Step 2:** `npx playwright test e2e/tour.spec.ts` → video in `artifacts/web-tour.webm`; screenshots for tr, en, de, ar, zh-Hans at both sizes in `artifacts/screens/`.
- [ ] **Step 3:** Android: `npx cap sync android && cd android && ./gradlew assembleDebug`, install on emulator, run tour script → `artifacts/android-tour.mp4` + screenshots.
- [ ] **Step 4:** Whole-branch review (superpowers:requesting-code-review), fix findings.
- [ ] **Step 5:** Write `docs/KALAN-ISLER.md` (ordered list of everything only the user can do: accounts/keys, VPS + R2 + domain, Firebase, Apple/Google developer accounts, iOS build on a Mac, store listings, legal review, translations review, company/tax, sky cameras, CFD/SWAN runs, ads decision) and `docs/RUNBOOK.md`.
- [ ] **Step 6:** Push `feature/mvp`, open PR to `main` with summary and captures list.
