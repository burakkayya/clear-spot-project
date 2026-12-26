/** Types for the v1 tile contract (contracts/schema-v1.md) and runtime guards. */
export type Lang = 'en' | 'tr' | 'ru' | 'de' | 'ar' | 'fr' | 'es' | 'it' | 'zh-Hans';
export type LayerStatus = 'ok' | 'disabled' | 'stale';
export type WaveClass = 'glassy' | 'calm' | 'light' | 'wavy' | 'rough';
export type SpotKind = 'park' | 'viewpoint' | 'picnic' | 'peak' | 'garden' | 'beach' | 'cove' | 'cafe' | 'restaurant' | 'bar';
export type Access = 'car' | 'walk' | 'boat';

export interface Grid { lat0: number; lon0: number; dLat: number; dLon: number; nLat: number; nLon: number }

export interface IndexFile {
  schema: 1; generatedAt: string;
  layers: Record<'ecmwf' | 'fci' | 'hsaf' | 'cmems' | 's2' | 'sarah' | 'era5', LayerStatus>;
  tiles: Record<string, Partial<Record<'live' | 'model' | 'sea' | 'static' | 'light' | 'travel' | 'climate', string>>>;
  attribution: string[];
}

export interface LiveTile {
  schema: 1; tile: string; issuedAt: string; validFrom: string; stepMinutes: 15; steps: number; grid: Grid;
  fields: { sunProb: string; precipRate: string; precipType: string; fogTopM: string; cloudTopM?: string; clearProb?: string; sunProbAboveFog?: string; roadIce?: string };
  hourly: { hours: number; gridStep: number; nLat: number; nLon: number; t2m: string; wind10: string; windDir: string };
  sources: string[];
}

export interface ModelTile {
  schema: 1; tile: string; run: string; issuedAt: string; grid: Grid;
  blocks: { dates: string[]; parts: ['morning', 'noon', 'afternoon']; sunProb: string };
  daily: { dates: string[]; sunProb: string; precipProb: string; tmax: string; tmin: string; ensembleSpread: string };
  /** The next two days hour by hour; hour k covers start + k h … + 1 h. Missing in older files. */
  hours?: { start: string; n: number; sunProb: string; t2m: string; wind10: string; windDir: string; rain: string };
}

export interface SpotSea {
  hs: number[]; cls: WaveClass[]; swellH: number[]; windSeaH: number[]; periodS: number[]; dirDeg: number[];
  clarity: number[]; foam: number[]; clarityMeasuredAt?: string;
}
export interface SeaTile { schema: 1; tile: string; issuedAt: string; hours: string[]; spots: Record<string, SpotSea> }

export interface Spot {
  id: string; kind: SpotKind; name: { default: string } & Partial<Record<string, string>>;
  lat: number; lon: number; ele: number; quality: number; horizon: number[]; shelter: number[];
  access: Access; accessWalkMin?: number;
  /** 0–100 tree and building cover within 40 m (shade mode). */
  shade?: number;
  sea?: { normalDeg: number; exposure: number[]; substrate: 'sand' | 'pebble' | 'rock' | 'unknown'; riverMouthKm: number; depthM: number };
}
export interface SpotsTile { schema: 1; tile: string; builtAt: string; spots: Spot[] }

/** City light: brightness of the clear, moonless sky overhead, byte = (mag/arcsec² − 16) × 40. */
export interface LightTile { schema: 1; tile: string; source: string; grid: Grid; skyMag: string }

export interface TravelHeader {
  schema: 1; tile: string; origins: { lat0: number; lon0: number; d: number; nLat: number; nLon: number };
  dests: string[]; unit: 'min'; unreachable: 255;
}

export interface HorizonScore { hitRate: number; brier: number; falseAlarm: number; n: number }
export interface Metrics {
  schema: 1; status: 'ok' | 'pending'; updatedAt: string; horizons: Partial<Record<'0-1' | '1-3' | '3-5', HorizonScore>>;
  tiles: Record<string, { week?: { hitRate: number; n: number }; feedback?: { up: number; down: number } }>; gate: { falseAlarm03Max: number; pass: boolean | null };
}

export interface ClimateTile {
  schema: 1; tile: string; source: 'era5' | 'sarah3';
  /** null = no data for that month. */
  months: { sunnyHoursFrac: number | null; waveCalmFrac?: number }[]; spots?: Record<string, { flex: (number | null)[] }>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const obj = (v: unknown): v is any => typeof v === 'object' && v !== null;
const has = (v: object, ...keys: string[]) => keys.every((k) => k in v);
const isGrid = (g: unknown) => obj(g) && has(g, 'lat0', 'lon0', 'dLat', 'dLon', 'nLat', 'nLon');

export const isIndexFile = (v: unknown): v is IndexFile => obj(v) && v.schema === 1 && has(v, 'layers', 'tiles', 'attribution');
export const isLiveTile = (v: unknown): v is LiveTile =>
  obj(v) && v.schema === 1 && isGrid(v.grid) && obj(v.fields) && has(v.fields, 'sunProb', 'fogTopM') && obj(v.hourly) && v.stepMinutes === 15;
export const isModelTile = (v: unknown): v is ModelTile => obj(v) && v.schema === 1 && isGrid(v.grid) && obj(v.blocks) && obj(v.daily);
export const isSeaTile = (v: unknown): v is SeaTile => obj(v) && v.schema === 1 && Array.isArray(v.hours) && obj(v.spots);
export const isSpotsTile = (v: unknown): v is SpotsTile => obj(v) && v.schema === 1 && Array.isArray(v.spots);
export const isLightTile = (v: unknown): v is LightTile => obj(v) && v.schema === 1 && isGrid(v.grid) && has(v, 'skyMag');
export const isTravelHeader = (v: unknown): v is TravelHeader => obj(v) && v.schema === 1 && obj(v.origins) && Array.isArray(v.dests);
export const isMetrics = (v: unknown): v is Metrics => obj(v) && v.schema === 1 && (v.status === 'ok' || v.status === 'pending');
export const isClimateTile = (v: unknown): v is ClimateTile => obj(v) && v.schema === 1 && Array.isArray(v.months) && v.months.length === 12;
