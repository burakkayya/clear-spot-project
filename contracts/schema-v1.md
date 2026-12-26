# ClearSpot tile contract — schema v1

Every file the pipeline publishes and the app reads. The pipeline (`pipeline/clearspot/export`) and the engine (`packages/engine/src/schema.ts`) both test against `contracts/fixtures/` and `contracts/json/*.schema.json`.

## Encoding rules

- Wire format: JSON gzipped (`*.json.gz`) or raw binary gzipped (`*.bin.gz`). Fixtures are stored uncompressed.
- Arrays of numbers marked `b64u8`, `b64i8`, `b64u16le` are base64 of raw little-endian typed arrays.
- Grid arrays are row-major: time (outermost) → latitude rows south-to-north → longitude columns west-to-east. Cell `(i, j)` center = `(lat0 + (i + 0.5)·dLat, lon0 + (j + 0.5)·dLon)`.
- `schema` is an integer; a breaking change bumps it and changes the path prefix (`v1/` → `v2/`).
- Times are ISO-8601 UTC with `Z`.
- Tile id `t{lat}_{lon}` = integer SW corner of a 1°×1° tile (`t39_32` covers 39–40 N, 32–33 E).
- `uint8` probability 0–100; `255` = sun below horizon / no data.

## Paths

| Path | Producer cadence |
|---|---|
| `v1/index.json` | every write |
| `v1/live/{tile}.json.gz` | 10 min |
| `v1/model/{tile}.json.gz` | each ECMWF run |
| `v1/sea/{tile}.json.gz` | each ECMWF run (wave) |
| `v1/static/{tile}/spots.json.gz` | monthly |
| `v1/light/{tile}.json.gz` | monthly (yearly source) |
| `v1/travel/{tile}.json` + `v1/travel/{tile}.bin.gz` | monthly |
| `v1/climate/{tile}.json.gz` | monthly |
| `v1/verify/metrics.json` | nightly |
| `tiles/turkey.pmtiles`, `tiles/terrain.pmtiles` | monthly |

## index.json

| Field | Type | Notes |
|---|---|---|
| schema | 1 | |
| generatedAt | iso | |
| layers | `{ecmwf, fci, hsaf, cmems, s2, sarah, era5}` each `"ok"\|"disabled"\|"stale"` | |
| tiles | `{[tile]: {live?, model?, sea?, static?, light?, travel?, climate?: iso}}` | issue time of each file |
| attribution | string[] | attribution lines for the sources screen |

## live tile

| Field | Type | Notes |
|---|---|---|
| schema, tile, issuedAt, validFrom | | `validFrom` = time of step 0 |
| stepMinutes | 15 | |
| steps | 21 | 0–5 h inclusive |
| grid | `{lat0, lon0, dLat:0.02, dLon:0.02, nLat:50, nLon:50}` | |
| fields.sunProb | b64u8 `[steps][nLat][nLon]` | 0–100, 255 night/no data |
| fields.precipRate | b64u8 `[steps][nLat][nLon]` | mm/h × 10, cap 254 |
| fields.precipType | b64u8 `[steps][nLat][nLon]` | 0 none, 1 rain, 2 snow, 3 mixed |
| fields.fogTopM | b64u16le `[nLat][nLon]` | inversion fog/low-cloud top above sea level, 0 = none |
| fields.cloudTopM | b64u16le `[nLat][nLon]` optional | from FCI CTTH when available |
| fields.clearProb | b64u8 `[steps][nLat][nLon]` optional | 0–100 chance of a mostly clear sky (day and night; drives night mode) |
| fields.sunProbAboveFog | b64u8 `[steps][nLat][nLon]` optional | sunProb with low cloud removed: what a place above the fog/stratus top sees |
| fields.roadIce | b64u8 `[nLat][nLon]` optional | 1 = roads likely icy (2 m temperature ≤ 1 °C in the window after ≥ 0.5 mm in 12 h); the engine drops places at or halfway to such cells |
| hourly | `{hours:6, gridStep:0.1, nLat:10, nLon:10, t2m: b64i8, wind10: b64u8, windDir: b64u8}` | t2m °C; wind10 m/s × 4; windDir degrees / 2 (FROM direction); arrays `[hours][nLat][nLon]`, hour 0 = validFrom |
| sources | string[] | e.g. `["ecmwf-ifs"]`, `["fci","ecmwf-ifs"]` |

## model tile

| Field | Type | Notes |
|---|---|---|
| schema, tile, run, issuedAt | | |
| grid | `{lat0, lon0, dLat:0.1, dLon:0.1, nLat:10, nLon:10}` | |
| blocks | `{dates:[d1,d2], parts:["morning","noon","afternoon"], sunProb: b64u8 [2][3][nLat][nLon]}` | local windows 08–11, 11–14, 14–17 |
| daily | `{dates:[15 dates], sunProb, precipProb: b64u8, tmax: b64i8, tmin: b64i8, ensembleSpread: b64u8}` | arrays `[15][nLat][nLon]`; spread 0–100 |

| hours | `{start: iso, n: 48, sunProb: b64u8, t2m: b64i8, wind10: b64u8, windDir: b64u8, rain: b64u8}` optional | hour k covers `start + k h … + 1 h`, values at half past; arrays `[n][nLat][nLon]`; units as in the live tile's `hourly`, `sunProb` 255 = night, `rain` mm/h × 10 |

## sea tile

`{schema, tile, issuedAt, hours: iso[25] (3-hourly, 72 h), spots: {[spotId]: {hs[], cls[], swellH[], windSeaH[], periodS[], dirDeg[], clarity[], foam[], clarityMeasuredAt?}}}` — every array has 25 entries aligned with `hours`. `cls` ∈ `glassy|calm|light|wavy|rough` (0–0.1, 0.1–0.3, 0.3–0.5, 0.5–1.25, >1.25 m; a boundary value belongs to the higher class). `clarity`, `foam` 0–100. `dirDeg` = wave FROM direction.

## spots tile

`{schema, tile, builtAt, spots: Spot[]}`

| Spot field | Type | Notes |
|---|---|---|
| id | `osm-{n\|w\|r}{id}` | |
| kind | `park\|viewpoint\|picnic\|peak\|garden\|beach\|cove\|cafe\|restaurant\|bar` | the last three only when OSM maps outdoor seating; their point stands on the street side of the building |
| name | `{default, en?, tr?, ru?, de?, ar?, fr?, es?, it?, zh?}` | from OSM `name`, `name:xx` |
| lat, lon, ele | number | ele metres |
| quality | 0–100 | |
| horizon | number[72] | degrees above horizontal, hills and buildings within 250 m, bins of 5° clockwise from north (bin k covers azimuth 5k..5k+5) |
| shelter | number[12] | 0–100 % wind reduction, sector s covers wind FROM 30s−15..30s+15 |
| access | `car\|walk\|boat` | |
| accessWalkMin | number? | walk minutes from the car access point |
| shade | number? | 0–100 share of a 40 m circle under mapped trees, woods or buildings (shade mode) |
| sea | `{normalDeg, exposure: number[8], substrate: sand\|pebble\|rock\|unknown, riverMouthKm, depthM}`? | exposure sector s = wave FROM 45s−22.5..45s+22.5, 0–100 % |

## light tile

`{schema, tile, source: "viirs-YYYY", grid (as live), skyMag: b64u8 [nLat][nLon]}` — brightness of the clear, moonless sky overhead as `(mag/arcsec² − 16) × 40`; higher is darker (natural dark sky ≈ 22). From satellite night lights within 300 km (`pipeline/clearspot/scoring/skyglow.py`). The engine adds the moon and twilight on top.

## travel

Header `v1/travel/{tile}.json`: `{schema, tile, origins: {lat0, lon0, d:0.05, nLat:20, nLon:20}, dests: string[], unit:"min", unreachable:255}`. Body `v1/travel/{tile}.bin.gz`: uint8 `[nLat·nLon][dests.length]`, origin index = `i·nLon + j` (row i south-to-north). Minutes include `accessWalkMin` for walk/boat spots.

## metrics.json

`{schema, status: "ok"|"pending", updatedAt, horizons: {"0-1"|"1-3"|"3-5": {hitRate, brier, falseAlarm, n}}, tiles: {[tile]: {week?: {hitRate, n}, feedback?: {up, down}}}, gate: {falseAlarm03Max: 0.15, pass: boolean|null}}`

`week` pools the last 7 verified days; `feedback` counts the anonymous 👍/👎 answers of the last 7 days.

## climate tile

`{schema, tile, source: "era5"|"sarah3", months: [12 × {sunnyHoursFrac: number|null, waveCalmFrac?}], spots?: {[id]: {flex: (number|null)[12]}}}` — `null` = no data for that month (shown as "—", never as 0 %).
