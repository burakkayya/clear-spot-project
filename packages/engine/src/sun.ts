/** Sunny minutes during a stay, the best window, and P(at least X sunny minutes). */
import { sunVisible } from './horizon';
import type { LiveData } from './live';
import { sunPosition } from './solar';
import { roundTo15 } from './time';

const Q = 15 * 60_000;

export interface SunWindow {
  sunnyMinutes: number;
  window: [Date, Date] | null;
  stepProbs: number[];
  probAtLeast: (minutes: number) => number;
}

export function stepProbability(live: LiveData, lat: number, lon: number, t: Date, horizon?: number[], aboveFog = false): number {
  const { elevation, azimuth } = sunPosition(t, lat, lon);
  if (elevation <= 0 || (horizon && !sunVisible(horizon, elevation, azimuth))) return 0;
  const idx = Math.max(0, Math.min(live.steps - 1, Math.round((t.getTime() - live.validFrom.getTime()) / (live.stepMinutes * 60_000))));
  const v = (aboveFog && live.sunAboveFog ? live.sunAboveFog : live.sun).sample(lat, lon, idx);
  return Number.isNaN(v) ? 0 : Math.max(0, Math.min(1, v / 100));
}

export function sunWindow(p: { lat: number; lon: number; horizon?: number[] }, live: LiveData, arrival: Date, stayMin: number, aboveFog = false): SunWindow {
  const n = Math.max(1, Math.round(stayMin / 15));
  const probs: number[] = [];
  for (let k = 0; k < n; k++) probs.push(stepProbability(live, p.lat, p.lon, new Date(arrival.getTime() + k * Q + Q / 2), p.horizon, aboveFog));
  let best: [number, number] | null = null, start = -1;
  probs.forEach((v, k) => {
    if (v >= 0.5 && start < 0) start = k;
    if ((v < 0.5 || k === n - 1) && start >= 0) {
      const end = v >= 0.5 ? k : k - 1;
      if (!best || end - start > best[1] - best[0]) best = [start, end];
      start = -1;
    }
  });
  const win = best as [number, number] | null;
  const window: [Date, Date] | null = win
    ? [roundTo15(new Date(arrival.getTime() + win[0] * Q), 'down'), roundTo15(new Date(arrival.getTime() + (win[1] + 1) * Q), 'up')]
    : null;
  // Poisson-binomial distribution of the number of sunny 15-minute steps
  const dist = [1];
  for (const pr of probs) {
    const next = new Array(dist.length + 1).fill(0);
    dist.forEach((d, c) => { next[c] += d * (1 - pr); next[c + 1] += d * pr; });
    dist.splice(0, dist.length, ...next);
  }
  return {
    sunnyMinutes: probs.reduce((a, b) => a + b, 0) * 15,
    window,
    stepProbs: probs,
    probAtLeast: (minutes: number) => {
      const need = Math.ceil(minutes / 15);
      if (need <= 0) return 1;
      return dist.slice(need).reduce((a, b) => a + b, 0);
    },
  };
}
