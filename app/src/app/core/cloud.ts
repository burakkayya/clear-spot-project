import { decodeU8, GridField, liveExpired, skyFrom, weatherAt, type LiveData, type ModelTile, type Weather } from '@clearspot/engine';

const COVER = { clear: 0, partly: 0.4, cloudy: 1 } as const;

/** Cloud cover 0–1 that the interface's sky wears in this weather. */
export const cloudCover = (w: Pick<Weather, 'sky' | 'precip'>): number => (w.precip !== 'none' ? 1 : COVER[w.sky]);

/** Cloud cover over a point at a moment: the live forecast while it lasts, then the hourly one; null when neither knows (night, days ahead). */
export function cloudAt(d: { live: LiveData | null; model: ModelTile | null }, lat: number, lon: number, t: Date): number | null {
  if (d.live && !liveExpired(d.live, t)) return cloudCover(weatherAt(d.live, lat, lon, t));
  const h = d.model?.hours;
  if (!d.model || !h) return null;
  const chance = new GridField(d.model.grid, decodeU8(h.sunProb), h.n, 255).sample(lat, lon, Math.floor((t.getTime() - Date.parse(h.start)) / 3_600_000));
  return Number.isFinite(chance) ? COVER[skyFrom(chance)] : null;
}
