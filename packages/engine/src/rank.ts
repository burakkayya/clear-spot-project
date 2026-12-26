/** On-device ranking: "best time", spec §12.3 — good minutes − 0.35 × travel minutes. */
import { comfortClass, feelsLike, localWind } from './comfort';
import type { LiveData } from './live';
import type { TiledField } from './grid';
import { cityMagAt, nightView, skyLight, STARRY, starWorth, type NightView } from './night';
import type { SeaTile, Spot, SpotKind } from './schema';
import { seaSummary, type SeaSummary } from './sea';
import { sunWindow } from './sun';
import { fallbackMinutes, timeOfDayFactor, TravelTable, travelRange, WALK_MAX_MIN, walkMinutes } from './travel';

/** In the app's order: Güneş · Gölge · Deniz · Rüzgar · Gece. */
export type Mode = 'sun' | 'shade' | 'sea' | 'wind' | 'night';
export type Reach = 'car' | 'walk' | 'boat';
export type WindRegime = 'shelter' | 'breeze';
export const TRAVEL_WEIGHT = 0.35;
/** Tables outside: a place for the sun, not for the stars or a breeze. They may be closed or cost something, hence the small handicap. */
export const TERRACES: SpotKind[] = ['cafe', 'restaurant', 'bar'];
export const TERRACE_COST = 3;
const COMFORT_W = [0.3, 0.6, 0.85, 1.0, 0.8];
const WAVE_W: Record<string, number> = { glassy: 1, calm: 0.95, light: 0.75, wavy: 0.45 };
/** A pick must clear this bar before the app promises it (spec §12.3: nearest place that passes the threshold). */
export const PASS = { sunMinutes: 60, seaClarity: 60, nightClear: STARRY.clear, shadeCover: 50, shelterMaxMs: 2, breeze: [2, 7] } as const;
/** Feels-like in full sun (°C) from which shade is worth a trip. */
export const HOT_FEELS = 27;
/** Air temperature (°C) from which the wind mode looks for a breeze instead of shelter. */
export const BREEZE_FROM_C = 24;
/** Steady rain at arrival (mm/h) drops a place in every mode. */
const RAIN_DROP_MM_H = 1;

export interface RecommendInput {
  mode: Mode; user: { lat: number; lon: number }; now: Date; stayMin?: number; spots: Spot[]; live: LiveData;
  sea?: SeaTile[]; travel?: TravelTable[];
  /** City light (`lightData`); the night mode needs it. */
  light?: TiledField; icy?: (spot: Spot) => boolean;
}

export interface Recommendation {
  spot: Spot; travelMin: [number, number]; arrival: Date; score: number; sunnyMinutes: number;
  window: [Date, Date] | null; prob: number; comfortClass: number; aboveFog: boolean; sea?: SeaSummary; reasons: string[];
  /** How the trip is made: on foot when it is close (or no road leads there), by car, or only by boat. */
  reach: Reach;
  /** Feels-like in full sun at arrival is hot enough for shade to matter. */
  hot: boolean;
  /** Wind at 1.5 m on the spot (m/s) and what the wind mode is looking for. */
  windLocal: number; windRegime: WindRegime;
  /** The stars over the place (night mode only). */
  night?: NightView;
}

export function travelMinutes(from: { lat: number; lon: number }, spot: Spot, tables: TravelTable[] = []): { min: number; reach: Reach } {
  const reach: Reach = spot.access === 'boat' ? 'boat' : 'car', onFoot = walkMinutes(from.lat, from.lon, spot.lat, spot.lon);
  if (reach === 'car' && onFoot <= WALK_MAX_MIN) return { min: onFoot, reach: 'walk' };
  for (const t of tables) {
    const m = t.minutes(from.lat, from.lon, spot.id);
    if (m === Infinity) return { min: onFoot, reach: reach === 'boat' ? 'boat' : 'walk' }; // no road route: kept, timed on foot
    if (m !== null) return { min: m, reach };
  }
  return { min: fallbackMinutes(from.lat, from.lon, spot.lat, spot.lon) + (spot.accessWalkMin ?? 0), reach };
}

export function recommend(input: RecommendInput): Recommendation[] {
  const stay = input.stayMin ?? 90;
  const live = input.live;
  const seaBySpot = new Map<string, { s: SeaTile['spots'][string]; hours: string[] }>();
  for (const tile of input.sea ?? []) for (const [id, s] of Object.entries(tile.spots)) seaBySpot.set(id, { s, hours: tile.hours });
  const factor = timeOfDayFactor(input.now);
  const out: Recommendation[] = [];
  const stepTime = (k: number) => new Date(live.validFrom.getTime() + k * live.stepMinutes * 60_000);
  // sun and moon stand almost alike over the whole reach: worked out once, at the user
  const sky = input.mode === 'night' ? Array.from({ length: live.steps }, (_, k) => skyLight(stepTime(k), input.user.lat, input.user.lon)) : [];
  const icy = input.icy ?? (live.ice ? iceOnTheWay(live, input.user) : undefined);
  for (const spot of input.spots) {
    const terrace = TERRACES.includes(spot.kind);
    if (icy?.(spot) || (terrace && input.mode !== 'sun')) continue;
    const trip = travelMinutes(input.user, spot, input.travel);
    const minutes = Math.round(trip.min * (trip.reach === 'car' ? factor : 1));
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
    const air = Number.isNaN(t) ? 15 : t;
    const windHere = localWind(Number.isNaN(wind) ? 0 : wind, Number.isNaN(dir) ? 0 : dir, spot.shelter);
    const feels = feelsLike(air, windHere, (700 * sw.sunnyMinutes) / stay);
    const hot = feelsLike(air, windHere, 700) >= HOT_FEELS;
    const windRegime: WindRegime = air >= BREEZE_FROM_C ? 'breeze' : 'shelter';
    const cls = comfortClass(feels);
    let good: number;
    let night: NightView | undefined;
    let sea: SeaSummary | undefined;
    const reasons: string[] = [];
    if (input.mode === 'sea') {
      const sd = seaBySpot.get(spot.id);
      if (!sd) continue;
      sea = seaSummary(sd.s, sd.hours, arrival);
      if (sea.cls === 'rough') continue;
      good = stay * (sea.clarity / 100) * WAVE_W[sea.cls] * (1 - sea.foam / 200) + 0.2 * sw.sunnyMinutes;
      reasons.push(...sea.lineKeys);
    } else if (input.mode === 'shade') {
      const cover = (spot.shade ?? 0) / 100;
      good = stay * cover * (hot ? 1 : 0.3);
      reasons.push('reason.shade');
    } else if (input.mode === 'wind') {
      good = windRegime === 'shelter'
        ? stay * (1 - Math.min(1, windHere / 6))
        : stay * Math.max(0, 1 - Math.abs(windHere - 4) / 4);
      reasons.push(windRegime === 'shelter' ? 'reason.sheltered' : 'reason.breeze');
    } else if (input.mode === 'night') {
      const cityMag = input.light ? cityMagAt(input.light, spot.lat, spot.lon) : NaN;
      if (!live.clear || Number.isNaN(cityMag)) continue;
      const clear = (k: number) => (live.clear!.sample(spot.lat, spot.lon, k) || 0) / 100;
      night = nightView({ lat: spot.lat, lon: spot.lon, cityMag, clear, sky, first: step, stay: Math.round(stay / live.stepMinutes), at: stepTime });
      if (night.from < arrival) night.from = arrival;
      good = stay * starWorth(night);
    } else {
      good = sw.sunnyMinutes * COMFORT_W[cls] + (aboveFog ? 10 : 0) - (terrace ? TERRACE_COST : 0);
      if (aboveFog) reasons.push('reason.aboveFog');
      reasons.push(sw.sunnyMinutes >= stay * 0.66 ? 'reason.sunny' : sw.sunnyMinutes > 0 ? 'reason.partly' : 'reason.cloudy');
    }
    out.push({
      spot, travelMin: travelRange(minutes), arrival, score: good - TRAVEL_WEIGHT * minutes, sunnyMinutes: sw.sunnyMinutes,
      window: sw.window, prob: night?.clear ?? sw.probAtLeast(stay / 2), comfortClass: cls, aboveFog, sea, reasons,
      reach: trip.reach, hot, windLocal: windHere, windRegime, night,
    });
  }
  return out.sort((a, b) => b.score - a.score || a.travelMin[0] - b.travelMin[0]);
}

/** Does this recommendation keep the mode's promise (sun / clear water / a starry sky)? */
export function worthIt(r: Recommendation, mode: Mode): boolean {
  if (mode === 'sea') return !!r.sea && r.sea.clarity >= PASS.seaClarity;
  if (mode === 'night') return !!r.night && !r.night.blocker;
  if (mode === 'shade') return r.hot && (r.spot.shade ?? 0) >= PASS.shadeCover;
  if (mode === 'wind') return r.windRegime === 'shelter' ? r.windLocal <= PASS.shelterMaxMs : r.windLocal >= PASS.breeze[0] && r.windLocal <= PASS.breeze[1];
  return r.sunnyMinutes >= PASS.sunMinutes;
}

/** Ranked recommendations that pass the mode's bar; empty means "nothing worth the trip right now". */
export function pickBest(recs: Recommendation[], mode: Mode): Recommendation[] {
  const ok = recs.filter((r) => worthIt(r, mode)), terraces = ok.filter((r) => TERRACES.includes(r.spot.kind));
  if (terraces.length < 2) return ok;
  // three cafés in a row are no choice: keep the best terrace, then other places first
  const rest = ok.filter((r) => r === terraces[0] || !TERRACES.includes(r.spot.kind));
  const top = rest.slice(0, 3);
  return [...top, ...ok.filter((r) => !top.includes(r))];
}

/** Road-ice check at the place and at four points along the straight line there (no routes on the device). */
const ICE_POINTS = [0.2, 0.4, 0.6, 0.8, 1];
export function iceOnTheWay(live: LiveData, user: { lat: number; lon: number }): (spot: Spot) => boolean {
  const at = (lat: number, lon: number) => live.ice!.nearest(lat, lon, 0) >= 1;
  return (s) => ICE_POINTS.some((f) => at(user.lat + (s.lat - user.lat) * f, user.lon + (s.lon - user.lon) * f));
}

/** "Sun is N minutes away": the closest recommendation that clears the sun bar. */
export function nearestSunnyMinutes(recs: Recommendation[]): number | null {
  const ok = recs.filter((r) => worthIt(r, 'sun')).map((r) => r.travelMin[0] + Math.round((r.travelMin[1] - r.travelMin[0]) / 2));
  return ok.length ? Math.min(...ok) : null;
}
