/** The best sunny hour and a half of a day near a place: "today 12:45–14:15, the park is 4 minutes away". */
import { feelsLike, localWind } from './comfort';
import { decodeI8, decodeU8, GridField, TiledField } from './grid';
import { sunVisible } from './horizon';
import type { LiveData } from './live';
import { iceOnTheWay, TERRACE_COST, TERRACES, TRAVEL_WEIGHT, travelMinutes } from './rank';
import type { ModelTile, Spot, SpotKind } from './schema';
import { sunPosition } from './solar';
import { istanbulMidnight, istanbulMinutes, roundTo15 } from './time';
import { timeOfDayFactor, type TravelTable } from './travel';

/** The next two days hour by hour (0.1°), from the model tiles. */
export interface DayField { start: Date; hours: number; sun: TiledField; t2m: TiledField; wind10: TiledField; windDir: TiledField; rain: TiledField }

/** Null when no tile carries hours (older data). */
export function dayData(tiles: ModelTile[]): DayField | null {
  const have = tiles.filter((t) => t.hours);
  if (!have.length) return null;
  const start = Math.max(...have.map((t) => Date.parse(t.hours!.start)));
  const off = (t: ModelTile) => Math.round((Date.parse(t.hours!.start) - start) / HOUR);
  const field = (decode: (s: string) => ArrayLike<number>, k: 'sunProb' | 't2m' | 'wind10' | 'windDir' | 'rain', missing: number | null) =>
    new TiledField(new Map(have.map((t) => [t.tile, new GridField(t.grid, decode(t.hours![k]), t.hours!.n, missing, off(t))])));
  return {
    start: new Date(start), hours: Math.max(...have.map((t) => t.hours!.n + off(t))),
    sun: field(decodeU8, 'sunProb', 255), t2m: field(decodeI8, 't2m', null), wind10: field(decodeU8, 'wind10', null),
    windDir: field(decodeU8, 'windDir', null), rain: field(decodeU8, 'rain', null),
  };
}

const HOUR = 3_600_000, Q = 15 * 60_000;
/** An outing is between half an hour and an hour and a half of sun. */
const MIN_STEPS = 2, MAX_STEPS = 6;
/** Nobody is sent out for a coin toss: over 88 measured days of 2026, "85 % or more" a day ahead was right over 9 times in 10 in every month. */
const SUNNY = 0.85, WET_MM_H = 0.3;
const EARLIEST = 7 * 60; // nobody is sent out before 07:00
const CAR_MAX_MIN = 45, CAR_LOOK_AT = 150;
/** A mountain top is a day trip, not a break. */
const NOT_A_BREAK: SpotKind[] = ['peak'];

export interface Outing { spot: Spot; from: Date; to: Date; reach: 'walk' | 'car'; minutes: number; prob: number; tempC: number }
export interface OutingInput {
  at: { lat: number; lon: number }; now: Date; spots: Spot[]; day: DayField; live?: LiveData | null; travel?: TravelTable[];
  date?: 'today' | 'tomorrow'; reach?: 'walk' | 'car';
  /** Minutes since midnight that suit this place best (a lunch break at work). */
  prefer?: [number, number];
}

/** How pleasant it feels, 0.3–1; best around 20 °C, so winter picks noon and summer the ends of the day. */
const pleasant = (feels: number) => 0.3 + 0.7 * Math.exp(-(((feels - 20) / 13) ** 2));

interface Weather { sun: number; rain: number; temp: number; wind: number; dir: number }
function weatherAt(input: OutingInput, s: Spot, t: number): Weather | null {
  const { live, day } = input;
  const k = live ? Math.floor((t - live.validFrom.getTime()) / (live.stepMinutes * 60_000)) : -1;
  if (live && k >= 0 && k < live.steps) { // the first hours come from the finer forecast
    const fog = live.fogTop.nearest(s.lat, s.lon, 0), above = fog > 0 && s.ele > fog + 50 && live.sunAboveFog;
    const h = Math.min(5, Math.floor((t - live.validFrom.getTime()) / HOUR)), sun = (above || live.sun).sample(s.lat, s.lon, k);
    if (!Number.isNaN(sun)) return { sun: sun / 100, rain: live.precipRate.sample(s.lat, s.lon, k) / 10, temp: live.t2m.sample(s.lat, s.lon, h), wind: live.wind10.sample(s.lat, s.lon, h) / 4, dir: live.windDir.nearest(s.lat, s.lon, h) * 2 };
  }
  const h = Math.floor((t - day.start.getTime()) / HOUR), sun = day.sun.sample(s.lat, s.lon, h);
  if (Number.isNaN(sun)) return null; // night, or past the end of the forecast
  return { sun: sun / 100, rain: day.rain.sample(s.lat, s.lon, h) / 10, temp: day.t2m.sample(s.lat, s.lon, h), wind: day.wind10.sample(s.lat, s.lon, h) / 4, dir: day.windDir.nearest(s.lat, s.lon, h) * 2 };
}

/** The best place and time for some sun near `at`; null when no half hour of the day deserves the trip. */
export function bestOuting(input: OutingInput): Outing | null {
  const { at, now, date = 'today', reach = 'walk' } = input;
  const midnight = istanbulMidnight(now) + (date === 'tomorrow' ? 24 * HOUR : 0);
  const first = date === 'tomorrow' ? midnight + EARLIEST * 60_000 : Math.max(roundTo15(now, 'up').getTime(), midnight + EARLIEST * 60_000);
  // the sun stands almost alike over the whole reach: worked out once
  const steps: { t: number; el: number; az: number }[] = [];
  for (let t = first; t < midnight + 24 * HOUR; t += Q) {
    const { elevation, azimuth } = sunPosition(new Date(t + Q / 2), at.lat, at.lon);
    if (elevation > 0) steps.push({ t, el: elevation, az: azimuth });
  }
  if (!steps.length) return null;
  const icy = reach === 'car' && date === 'today' && input.live?.ice ? iceOnTheWay(input.live, at) : null;
  const near = input.spots
    .filter((s) => s.access !== 'boat' && !NOT_A_BREAK.includes(s.kind))
    .map((s) => ({ s, trip: travelMinutes(at, s, input.travel) }))
    .filter(({ s, trip }) => trip.reach === reach && (reach === 'walk' || (trip.min <= CAR_MAX_MIN && !icy?.(s))))
    .sort((a, b) => a.trip.min - b.trip.min).slice(0, CAR_LOOK_AT);
  let best: Outing | null = null, bestScore = -Infinity;
  for (const { s, trip } of near) {
    const at15 = steps.map(({ t, el, az }) => {
      const minutes = trip.min * (reach === 'car' ? timeOfDayFactor(new Date(t)) : 1);
      if (date === 'today' && t < now.getTime() + minutes * 60_000) return null; // cannot be there yet
      if (!sunVisible(s.horizon, el, az)) return null;
      const w = weatherAt(input, s, t + Q / 2);
      if (!w || w.sun < SUNNY || w.rain >= WET_MM_H) return null;
      const feels = feelsLike(w.temp, localWind(w.wind || 0, w.dir || 0, s.shelter), 900 * Math.sin((el * Math.PI) / 180) * w.sun);
      const m = istanbulMinutes(new Date(t)), suits = !input.prefer || (m >= input.prefer[0] && m < input.prefer[1]);
      return { p: w.sun, temp: w.temp, worth: 15 * w.sun * pleasant(feels) * (suits ? 1 : 0.5) };
    });
    for (let a = 0; a < at15.length; a++) {
      let worth = 0, p = 0;
      for (let n = 1; n <= MAX_STEPS; n++) {
        const step = at15[a + n - 1];
        if (!step) break;
        worth += step.worth; p += step.p;
        if (n < MIN_STEPS) continue;
        const score = worth - TRAVEL_WEIGHT * trip.min + s.quality / 20 - (TERRACES.includes(s.kind) ? TERRACE_COST : 0);
        if (score > bestScore + 1e-9) {
          bestScore = score;
          const from = steps[a].t, minutes = Math.round(trip.min * (reach === 'car' ? timeOfDayFactor(new Date(from)) : 1));
          best = { spot: s, from: new Date(from), to: new Date(from + n * Q), reach, minutes, prob: p / n, tempC: Math.round(at15[a + (n >> 1)]!.temp) };
        }
      }
    }
  }
  return best;
}
