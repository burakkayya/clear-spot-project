/** Local east/north metres around a centre (x = east, z = south) and slippy-map tile maths. */
export interface LatLon { lat: number; lon: number }
const M_PER_DEG_LAT = 111_132;

export function toLocal(lat: number, lon: number, c: LatLon): [number, number] {
  const x = (lon - c.lon) * M_PER_DEG_LAT * Math.cos((c.lat * Math.PI) / 180);
  const z = -(lat - c.lat) * M_PER_DEG_LAT;
  return [x + 0, z + 0];
}

export function fromLocal(x: number, z: number, c: LatLon): [number, number] {
  return [c.lat - z / M_PER_DEG_LAT, c.lon + x / (M_PER_DEG_LAT * Math.cos((c.lat * Math.PI) / 180))];
}

export function lonLatToTile(lon: number, lat: number, z: number): { x: number; y: number; fx: number; fy: number } {
  const n = 2 ** z;
  const fx = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  return { x: Math.floor(fx), y: Math.floor(fy), fx, fy };
}

/** Fractional tile coordinates → [lon, lat]. */
export function tileToLonLat(fx: number, fy: number, z: number): [number, number] {
  const n = 2 ** z;
  const lon = (fx / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * fy) / n))) * 180) / Math.PI;
  return [lon, lat];
}

/** Tiles of zoom z covering a radius (m) around the centre. */
export function tilesAround(c: LatLon, radiusM: number, z: number): { x: number; y: number }[] {
  const dLat = radiusM / M_PER_DEG_LAT, dLon = radiusM / (M_PER_DEG_LAT * Math.cos((c.lat * Math.PI) / 180));
  const a = lonLatToTile(c.lon - dLon, c.lat + dLat, z), b = lonLatToTile(c.lon + dLon, c.lat - dLat, z);
  const out: { x: number; y: number }[] = [];
  for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) out.push({ x, y });
  return out;
}
