/** A short weather reading at a point (not a forecast table): sky, precipitation, temperature, wind. */
import type { LiveData } from './live';

export type Sky = 'clear' | 'partly' | 'cloudy';
export type Precip = 'none' | 'rain' | 'snow' | 'mixed';
export interface Weather { tempC: number | null; sky: Sky; precip: Precip; windMs: number; windFromDeg: number }

const PRECIP_MIN_MM_H = 0.2;

export const skyFrom = (chance: number): Sky => (chance >= 70 ? 'clear' : chance >= 30 ? 'partly' : 'cloudy');
/** Beaufort-like wording buckets for 10 m wind (m/s). */
export const windClass = (ms: number) => (ms < 2 ? 'calm' : ms < 5 ? 'light' : ms < 8 ? 'moderate' : ms < 12 ? 'strong' : 'gale');

export function weatherAt(live: LiveData, lat: number, lon: number, t: Date): Weather {
  const step = Math.max(0, Math.min(live.steps - 1, Math.round((t.getTime() - live.validFrom.getTime()) / (live.stepMinutes * 60_000))));
  const hour = Math.max(0, Math.min(5, Math.floor((t.getTime() - live.validFrom.getTime()) / 3_600_000)));
  const sun = live.sun.sample(lat, lon, step);
  const clear = live.clear?.sample(lat, lon, step);
  const chance = !Number.isNaN(sun) ? sun : clear !== undefined && !Number.isNaN(clear) ? clear : 50;
  const rate = live.precipRate.sample(lat, lon, step) / 10;
  const type = live.precipType.nearest(lat, lon, step);
  const precip: Precip = !(rate >= PRECIP_MIN_MM_H) ? 'none' : type === 2 ? 'snow' : type === 3 ? 'mixed' : 'rain';
  const temp = live.t2m.sample(lat, lon, hour);
  const wind = live.wind10.sample(lat, lon, hour) / 4;
  const dir = live.windDir.nearest(lat, lon, hour) * 2;
  return { tempC: Number.isNaN(temp) ? null : Math.round(temp) + 0, sky: precip !== 'none' ? 'cloudy' : skyFrom(chance), precip,
    windMs: Number.isNaN(wind) ? 0 : wind, windFromDeg: Number.isNaN(dir) ? 0 : dir };
}
