import { sunPosition } from '@clearspot/engine';
import { sunDay } from '../core/sky';

type Place = { lat: number; lon: number };
export interface ArcRange { from: Date; to: Date; night: boolean }

/** The daylight that holds a moment, or the night around it. */
export function arcRange(d: Date, p: Place): ArcRange {
  const s = sunDay(d, p.lat, p.lon);
  if (d < s.rise) { const y = sunDay(new Date(d.getTime() - 86_400_000), p.lat, p.lon); return { from: y.set, to: y.next, night: true }; }
  return d <= s.set ? { from: s.rise, to: s.set, night: false } : { from: s.set, to: s.next, night: true };
}

/** Where a moment stands on the arc: `f` along it (0–1), `rise` above its feet (0–1). As tall as the season: a low winter sun draws a low arc. */
export function arcPoint(r: ArcRange, p: Place): (ms: number) => { f: number; rise: number } {
  const a = r.from.getTime(), b = r.to.getTime();
  const peak = Math.max(8, sunPosition(new Date((a + b) / 2), p.lat, p.lon).elevation);
  return (ms) => {
    const f = Math.max(0, Math.min(1, (ms - a) / (b - a)));
    return { f, rise: r.night ? Math.sin(f * Math.PI) * 0.62 : Math.max(0, sunPosition(new Date(a + f * (b - a)), p.lat, p.lon).elevation / peak) * (0.6 + 0.4 * Math.min(1, peak / 72)) };
  };
}
