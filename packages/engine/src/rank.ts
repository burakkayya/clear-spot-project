/** On-device ranking: "best time", spec §12.3 — good minutes − 0.35 × travel minutes. */
import { comfortClass, feelsLike, localWind } from './comfort';
import type { LiveData } from './live';
import { moonIllumination, nightScore } from './night';
import type { SeaTile, Spot } from './schema';
import { seaSummary, type SeaSummary } from './sea';
import { sunWindow } from './sun';
import { fallbackMinutes, timeOfDayFactor, TravelTable, travelRange } from './travel';

export type Mode = 'sun' | 'sea' | 'night';
export const TRAVEL_WEIGHT = 0.35;
const COMFORT_W = [0.3, 0.6, 0.85, 1.0, 0.8];
const WAVE_W: Record<string, number> = { glassy: 1, calm: 0.95, light: 0.75, wavy: 0.45 };
/** A pick must clear this bar before the app promises it (spec §12.3: nearest place that passes the threshold). */
export const PASS = { sunMinutes: 60, seaClarity: 60, nightClear: 0.6 } as const;
/** Steady rain at arrival (mm/h) drops a place in every mode. */
const RAIN_DROP_MM_H = 1;

export interface RecommendInput {
  mode: Mode; user: { lat: number; lon: number }; now: Date; stayMin?: number; spots: Spot[]; live: LiveData;
  sea?: SeaTile[]; travel?: TravelTable[]; icy?: (spot: Spot) => boolean;
}

export interface Recommendation {
  spot: Spot; travelMin: [number, number]; arrival: Date; score: number; sunnyMinutes: number;
  window: [Date, Date] | null; prob: number; comfortClass: number; aboveFog: boolean; sea?: SeaSummary; reasons: string[];
}

function travelMinutes(input: RecommendInput, spot: Spot): number {
  for (const t of input.travel ?? []) {
    const m = t.minutes(input.user.lat, input.user.lon, spot.id);
    if (m !== null) return m;
  }
  return fallbackMinutes(input.user.lat, input.user.lon, spot.lat, spot.lon) + (spot.accessWalkMin ?? 0);
}

export function recommend(input: RecommendInput): Recommendation[] {
  const stay = input.stayMin ?? 90;
  const live = input.live;
  const seaBySpot = new Map<string, { s: SeaTile['spots'][string]; hours: string[] }>();
  for (const tile of input.sea ?? []) for (const [id, s] of Object.entries(tile.spots)) seaBySpot.set(id, { s, hours: tile.hours });
  const factor = timeOfDayFactor(input.now);
  const out: Recommendation[] = [];
  const icy = input.icy ?? (live.ice ? iceOnTheWay(live, input.user) : undefined);
  for (const spot of input.spots) {
    if (icy?.(spot)) continue;
    const raw = travelMinutes(input, spot);
    if (!Number.isFinite(raw)) continue; // the road network cannot get there
    const minutes = Math.round(raw * factor);
    const arrival = new Date(input.now.getTime() + minutes * 60_000);
    const step = Math.max(0, Math.min(live.steps - 1, Math.round((arrival.getTime() - live.validFrom.getTime()) / (live.stepMinutes * 60_000))));
    const rain = live.precipRate.sample(spot.lat, spot.lon, step) / 10;
    if (rain >= RAIN_DROP_MM_H) continue;
    const fogTop = live.fogTop.nearest(spot.lat, spot.lon, 0);
    const aboveFog = fogTop > 0 && spot.ele > fogTop + 50;
    const sw = sunWindow(spot, live, arrival, stay, aboveFog);
    const hourIdx = Math.max(0, Math.min(5, Math.floor((arrival.getTime() - live.validFrom.getTime()) / 3_600_000)));
    const t = live.t2m.sample(spot.lat, spot.lon, hourIdx);
    const wind = live.wind10.sample(spot.lat, spot.lon, hourIdx) / 4;
    const dir = live.windDir.nearest(spot.lat, spot.lon, hourIdx) * 2;
    const feels = feelsLike(Number.isNaN(t) ? 15 : t, localWind(Number.isNaN(wind) ? 0 : wind, Number.isNaN(dir) ? 0 : dir, spot.shelter),
      (700 * sw.sunnyMinutes) / stay);
    const cls = comfortClass(feels);
    let good: number;
    let nightClear: number | null = null;
    let sea: SeaSummary | undefined;
    const reasons: string[] = [];
    if (input.mode === 'sea') {
      const sd = seaBySpot.get(spot.id);
      if (!sd) continue;
      sea = seaSummary(sd.s, sd.hours, arrival);
      if (sea.cls === 'rough') continue;
      good = stay * (sea.clarity / 100) * WAVE_W[sea.cls] * (1 - sea.foam / 200) + 0.2 * sw.sunnyMinutes;
      reasons.push(...sea.lineKeys);
    } else if (input.mode === 'night') {
      if (!live.clear) continue;
      const clear = live.clear.sample(spot.lat, spot.lon, step) / 100;
      nightClear = Number.isNaN(clear) ? 0 : clear;
      good = (stay * nightScore(nightClear, moonIllumination(arrival), (spot.urban ?? 0) / 100)) / 100;
      reasons.push('night.clear');
    } else {
      good = sw.sunnyMinutes * COMFORT_W[cls] + (aboveFog ? 10 : 0);
      if (aboveFog) reasons.push('reason.aboveFog');
      reasons.push(sw.sunnyMinutes >= stay * 0.66 ? 'reason.sunny' : sw.sunnyMinutes > 0 ? 'reason.partly' : 'reason.cloudy');
    }
    out.push({
      spot, travelMin: travelRange(minutes), arrival, score: good - TRAVEL_WEIGHT * minutes, sunnyMinutes: sw.sunnyMinutes,
      window: sw.window, prob: nightClear ?? sw.probAtLeast(stay / 2), comfortClass: cls, aboveFog, sea, reasons,
    });
  }
  return out.sort((a, b) => b.score - a.score || a.travelMin[0] - b.travelMin[0]);
}

/** Does this recommendation keep the mode's promise (sun / clear water / a clear night sky)? */
export function worthIt(r: Recommendation, mode: Mode): boolean {
  if (mode === 'sea') return !!r.sea && r.sea.clarity >= PASS.seaClarity;
  if (mode === 'night') return r.prob >= PASS.nightClear;
  return r.sunnyMinutes >= PASS.sunMinutes;
}

/** Ranked recommendations that pass the mode's bar; empty means "nothing worth the trip right now". */
export function pickBest(recs: Recommendation[], mode: Mode): Recommendation[] {
  return recs.filter((r) => worthIt(r, mode));
}

/** Road-ice check at the place and at four points along the straight line there (no routes on the device). */
const ICE_POINTS = [0.2, 0.4, 0.6, 0.8, 1];
function iceOnTheWay(live: LiveData, user: { lat: number; lon: number }): (spot: Spot) => boolean {
  const at = (lat: number, lon: number) => live.ice!.nearest(lat, lon, 0) >= 1;
  return (s) => ICE_POINTS.some((f) => at(user.lat + (s.lat - user.lat) * f, user.lon + (s.lon - user.lon) * f));
}

/** "Sun is N minutes away": the closest recommendation that clears the sun bar. */
export function nearestSunnyMinutes(recs: Recommendation[]): number | null {
  const ok = recs.filter((r) => worthIt(r, 'sun')).map((r) => r.travelMin[0] + Math.round((r.travelMin[1] - r.travelMin[0]) / 2));
  return ok.length ? Math.min(...ok) : null;
}
