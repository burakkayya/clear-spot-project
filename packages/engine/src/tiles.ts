/** 1°×1° tile ids (same rules as pipeline/clearspot/tiles.py). */
export const TURKEY_BBOX: [number, number, number, number] = [25.6, 35.75, 44.9, 42.15];
// Coarse outline (lon, lat), identical to pipeline/clearspot/config.py TURKEY_OUTLINE.
const OUTLINE: [number, number][] = [
  [26.05, 40.73], [26.35, 41.25], [26.6, 41.6], [26.9, 42.0], [27.5, 41.95], [28.0, 41.95], [28.9, 41.3], [29.9, 41.15],
  [31.3, 41.1], [32.3, 41.7], [33.5, 42.0], [34.7, 41.95], [35.2, 42.0], [36.0, 41.7], [37.0, 41.2], [38.3, 40.95],
  [39.5, 41.05], [40.4, 41.0], [41.5, 41.5], [42.5, 41.5], [43.4, 41.15], [43.6, 40.6], [44.0, 40.0], [44.6, 39.75],
  [44.8, 39.6], [44.4, 38.9], [44.3, 38.3], [44.8, 37.8], [44.6, 37.2], [43.0, 37.3], [42.3, 37.1], [41.2, 37.1],
  [40.2, 36.9], [39.0, 36.7], [38.2, 36.9], [37.0, 36.65], [36.7, 36.9], [36.5, 36.2], [36.1, 35.8], [35.8, 36.3],
  [36.2, 36.6], [35.5, 36.6], [34.6, 36.8], [34.0, 36.3], [33.0, 36.1], [32.3, 36.2], [31.5, 36.7], [30.6, 36.85],
  [30.4, 36.2], [29.7, 36.15], [29.1, 36.55], [28.2, 36.7], [27.4, 36.65], [27.3, 37.0], [27.2, 37.6], [26.3, 38.3],
  [26.7, 38.9], [26.1, 39.5], [26.2, 40.1], [25.95, 40.17], [26.25, 40.4],
];
const BUFFER = 0.3;

export const tileId = (lat: number, lon: number): string => `t${Math.floor(lat)}_${Math.floor(lon)}`;

export function parseTile(id: string): [number, number] {
  const [lat, lon] = id.slice(1).split('_').map(Number);
  return [lat, lon];
}

/** [west, south, east, north] */
export function tileBounds(id: string): [number, number, number, number] {
  const [lat, lon] = parseTile(id);
  return [lon, lat, lon + 1, lat + 1];
}

export function neighborTiles(id: string): string[] {
  const [lat, lon] = parseTile(id);
  const out: string[] = [];
  for (const dl of [-1, 0, 1]) for (const dn of [-1, 0, 1]) if (dl || dn) out.push(`t${lat + dl}_${lon + dn}`);
  return out;
}

function inside(x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [xi, yi] = OUTLINE[i], [xj, yj] = OUTLINE[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function distToOutline(x: number, y: number): number {
  let best = Infinity;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [x1, y1] = OUTLINE[j], [x2, y2] = OUTLINE[i];
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)));
  }
  return best;
}

export function inTurkey(lat: number, lon: number): boolean {
  const [w, s, e, n] = TURKEY_BBOX;
  if (lon < w || lon > e || lat < s || lat > n) return false;
  return inside(lon, lat) || distToOutline(lon, lat) <= BUFFER;
}
