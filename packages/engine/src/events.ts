/** Nights and days worth marking: meteor showers, moonless weekends, the solar eclipse of 2027. Computed on the phone. */
import { eclipse2027 } from './eclipse';
import { altitude, daysJ2000, faintestStar, moonAt, skyLight } from './night';
import { sunPosition } from './solar';
import { istanbulMidnight } from './time';

/** International Meteor Organization, 2027 calendar: solar longitude of the maximum (J2000), radiant, hourly rate, population index; `fade` = decades lost per degree. */
const SHOWERS = {
  quadrantids: { max: 283.15, ra: 230, dec: 49, zhr: 80, r: 2.1, fade: 1.8 },
  perseids: { max: 140.05, ra: 48, dec: 58, zhr: 110, r: 2.2, fade: 0.25 },
  geminids: { max: 262.2, ra: 112, dec: 33, zhr: 150, r: 2.6, fade: 0.3 },
} as const;
export type ShowerId = keyof typeof SHOWERS;
const DAY = 86_400_000, STEP = 15 * 60_000;
/** A natural sky far from towns (mag/arcsec²). */
const DARK_PLACE = 21.6;
const DARK_SUN = -12;

export interface Shower {
  id: ShowerId; from: Date; peak: Date; to: Date;
  /** Meteors an hour someone sees at the peak: out of town, and at the given city brightness. */
  perHour: number; perHourHere?: number;
  /** How full the moon is and whether it is up at the peak. */
  moonLit: number; moonUp: boolean;
}

/** Ecliptic longitude of the Sun (equinox J2000), degrees. */
function sunLongitude(t: number): number {
  const d = daysJ2000(new Date(t)), g = (357.528 + 0.9856003 * d) * (Math.PI / 180);
  return 280.46 + 0.9856474 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g) - 0.01397 * (d / 365.25);
}
const turn = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
/** The moment nearest to `t` when the Sun reaches a longitude. */
function whenSunAt(longitude: number, t: number): number {
  for (let k = 0; k < 6; k++) t += (turn(longitude - sunLongitude(t)) / 0.9856) * DAY;
  return t;
}

const round = (n: number) => (n < 10 ? Math.round(n) : Math.round(n / 5) * 5);

/** The next best night for a shower at a place. */
export function showerNight(id: ShowerId, after: Date, lat: number, lon: number, cityMag?: number, days = 400): Shower | null {
  const s = SHOWERS[id];
  const max0 = whenSunAt(s.max, after.getTime());
  for (const max of [max0, whenSunAt(s.max, max0 + 365.25 * DAY)]) {
    if (max < after.getTime() - 2 * DAY || max > after.getTime() + (days + 2) * DAY) continue;
    const night = (evening: number) => {
      const steps: { t: number; rate: number }[] = [];
      for (let t = evening + 18 * 3_600_000; t < evening + 32 * 3_600_000; t += STEP) {
        const at = new Date(t), up = altitude(daysJ2000(at), s.ra, s.dec, lat, lon);
        if (sunPosition(at, lat, lon).elevation > DARK_SUN || up < 10) { steps.push({ t, rate: 0 }); continue; }
        const lm = faintestStar(DARK_PLACE, skyLight(at, lat, lon));
        steps.push({ t, rate: s.zhr * 10 ** (-s.fade * Math.abs(turn(sunLongitude(t) - s.max))) * Math.sin((up * Math.PI) / 180) * s.r ** (lm - 6.5) });
      }
      const top = steps.reduce((a, b) => (b.rate > a.rate ? b : a));
      return { steps, top };
    };
    const day0 = istanbulMidnight(new Date(max));
    const best = [-1, 0, 1].map((k) => night(day0 + k * DAY)).reduce((a, b) => (b.top.rate > a.top.rate ? b : a));
    if (best.top.rate <= 0) continue;
    let a = best.steps.indexOf(best.top), b = a;
    while (a > 0 && best.steps[a - 1].rate >= best.top.rate / 2) a--;
    while (b < best.steps.length - 1 && best.steps[b + 1].rate >= best.top.rate / 2) b++;
    const to = new Date(best.steps[b].t + STEP), peak = new Date(best.top.t);
    if (to <= after) continue; // this year's is over
    const moon = moonAt(peak, lat, lon), sky = skyLight(peak, lat, lon);
    const here = cityMag === undefined ? undefined : round(best.top.rate * s.r ** (faintestStar(cityMag, sky) - faintestStar(DARK_PLACE, sky)));
    return { id, from: new Date(best.steps[a].t), peak, to, perHour: round(best.top.rate), perHourHere: here, moonLit: moon.lit, moonUp: moon.elevation > 0 };
  }
  return null;
}

export type SkyEvent =
  | { id: string; kind: 'shower'; from: Date; peak: Date; to: Date; shower: Shower }
  | { id: string; kind: 'moonless'; from: Date; peak: Date; to: Date }
  | { id: string; kind: 'eclipse'; from: Date; peak: Date; to: Date; covered: number; magnitude: number };

/** Friday or Saturday evenings without the moon until 01:00, the darkest weekend of each lunar month. */
function moonlessWeekends(now: Date, days: number, lat: number, lon: number): SkyEvent[] {
  const found: { from: number; to: number; lit: number }[] = [];
  const today = istanbulMidnight(now);
  for (let k = 0; k < days; k++) {
    const day = today + k * DAY, weekday = new Date(day + 12 * 3_600_000).getUTCDay();
    if (weekday !== 5 && weekday !== 6) continue;
    const to = day + 25 * 3_600_000;
    let from = day + 18 * 3_600_000;
    while (from < to && sunPosition(new Date(from), lat, lon).elevation > -14) from += STEP;
    let free = to > now.getTime() && to - from >= 2 * 3_600_000;
    for (let t = from; free && t <= to; t += 2 * STEP) free = moonAt(new Date(t), lat, lon).elevation <= 0;
    if (!free) continue;
    const night = { from, to, lit: moonAt(new Date((from + to) / 2), lat, lon).lit }, last = found[found.length - 1];
    if (last && from - last.from < 15 * DAY) { if (night.lit < last.lit) found[found.length - 1] = night; } else found.push(night);
  }
  return found.map((n) => ({ id: `moonless-${new Date(n.from).toISOString().slice(0, 10)}`, kind: 'moonless', from: new Date(n.from), peak: new Date((n.from + n.to) / 2), to: new Date(n.to) }));
}

/** Everything worth marking in the coming `days`, soonest first. `cityMag` adds what a shower gives without leaving town. */
export function skyEvents(now: Date, lat: number, lon: number, o: { days?: number; cityMag?: number } = {}): SkyEvent[] {
  const days = o.days ?? 365, out: SkyEvent[] = moonlessWeekends(now, days, lat, lon);
  for (const id of Object.keys(SHOWERS) as ShowerId[]) {
    const shower = showerNight(id, now, lat, lon, o.cityMag, days);
    if (shower) out.push({ id: `${id}-${new Date(shower.peak.getTime() + 3 * 3_600_000).getUTCFullYear()}`, kind: 'shower', from: shower.from, peak: shower.peak, to: shower.to, shower });
  }
  const e = eclipse2027(lat, lon);
  if (e && e.to > now) out.push({ id: 'eclipse-2027-08-02', kind: 'eclipse', from: e.from, peak: e.peak, to: e.to, covered: e.covered, magnitude: e.magnitude });
  return out.filter((ev) => ev.from.getTime() < now.getTime() + days * DAY).sort((a, b) => a.from.getTime() - b.from.getTime());
}
