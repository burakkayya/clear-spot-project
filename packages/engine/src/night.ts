/** The night sky as the naked eye sees it: city light, the moon and twilight add up to one brightness that hides the faint stars. */
import { decodeU8, GridField, TiledField } from './grid';
import type { LightTile } from './schema';
import { sunPosition } from './solar';

const rad = Math.PI / 180;
const sin = (d: number) => Math.sin(d * rad), cos = (d: number) => Math.cos(d * rad), asin = (v: number) => Math.asin(Math.max(-1, Math.min(1, v))) / rad;

/** Altitude of a point on the sky (right ascension and declination in degrees). */
export function altitude(days: number, ra: number, dec: number, lat: number, lon: number): number {
  const hourAngle = 280.46062 + 360.98564737 * days + lon - ra;
  return asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(hourAngle));
}
export const daysJ2000 = (t: Date) => t.getTime() / 86_400_000 - 10_957.5;

/** Moon altitude (°) and lit share (0–1); Astronomical Almanac low-precision series, about 0.3° off. */
export function moonAt(t: Date, lat: number, lon: number): { elevation: number; lit: number } {
  const d = daysJ2000(t), T = d / 36_525;
  const l = 218.32 + 481_267.881 * T + 6.29 * sin(134.9 + 477_198.85 * T) - 1.27 * sin(259.2 - 413_335.38 * T) + 0.66 * sin(235.7 + 890_534.23 * T)
    + 0.21 * sin(269.9 + 954_397.7 * T) - 0.19 * sin(357.5 + 35_999.05 * T) - 0.11 * sin(186.6 + 966_404.05 * T);
  const b = 5.13 * sin(93.3 + 483_202.03 * T) + 0.28 * sin(228.2 + 960_400.87 * T) - 0.28 * sin(318.3 + 6003.18 * T) - 0.17 * sin(217.6 - 407_332.2 * T);
  const e = 23.439;
  const ra = Math.atan2(cos(e) * cos(b) * sin(l) - sin(e) * sin(b), cos(b) * cos(l)) / rad;
  const geo = altitude(d, ra, asin(sin(e) * cos(b) * sin(l) + cos(e) * sin(b)), lat, lon);
  const sun = 280.46 + 36_000.77 * T + 1.915 * sin(357.53 + 35_999.05 * T);
  return { elevation: geo - 0.95 * cos(geo), lit: (1 - cos(b) * cos(l - sun)) / 2 }; // the moon is near enough for parallax to matter
}

/** Brightness in nanolamberts ↔ mag/arcsec²: only the former adds up. */
const toNl = (mag: number) => 34.08 * Math.exp(20.7233 - 0.92104 * mag);
const toMag = (nl: number) => (20.7233 - Math.log(nl / 34.08)) / 0.92104;

/** Moonlight on the sky (Krisciunas & Schaefer 1991, PASP 103, 1033), nanolamberts. */
function moonGlow(m: { elevation: number; lit: number }): number {
  if (m.elevation <= 0) return 0;
  const phase = Math.acos(Math.max(-1, Math.min(1, 2 * m.lit - 1))) / rad, z = 90 - m.elevation, k = 0.172;
  const light = 10 ** (-0.4 * (3.84 + 0.026 * phase + 4e-9 * phase ** 4));
  const away = Math.max(z, 45); // the sky as a whole, not the glare right beside a high moon
  const scatter = 10 ** 5.36 * (1.06 + cos(away) ** 2) + 10 ** (6.15 - away / 40);
  return scatter * light * 10 ** (-0.4 * k * (1 - 0.96 * sin(z) ** 2) ** -0.5) * (1 - 10 ** (-0.4 * k));
}
/** Leftover daylight overhead, nanolamberts: about 20 mag/arcsec² when nautical twilight ends, gone near −16°. */
const sunGlow = (elevation: number) => toNl(20.1 + 0.93 * (-12 - elevation));

/** Light that is the same for a whole region at one moment: the sun's and the moon's. */
export interface SkyLight { sun: number; moon: number }
export const skyLight = (t: Date, lat: number, lon: number): SkyLight =>
  ({ sun: sunGlow(sunPosition(t, lat, lon).elevation), moon: moonGlow(moonAt(t, lat, lon)) });

/** Faintest star (magnitude) the naked eye still sees overhead: about 6.6 under a natural sky, 3.5 in a city centre. */
export function faintestStar(cityMag: number, more: SkyLight = { sun: 0, moon: 0 }): number {
  const mag = toMag(toNl(cityMag) + more.sun + more.moon);
  return Math.max(0, 7.93 - 5 * Math.log10(10 ** (4.316 - mag / 5) + 1));
}

/** Stars brighter than each magnitude over the whole sky. */
const COUNT: [number, number][] = [[0, 4], [1, 15], [2, 50], [3, 171], [4, 513], [5, 1602], [6, 4800], [7, 14_000]];
/** Half the sky is below the horizon, and the thick air low down hides more. */
const IN_VIEW = 0.35;
/** About how many stars are in view at once, as a round number. */
export function starsInView(faintest: number): number {
  const i = Math.max(1, COUNT.findIndex(([m]) => m >= faintest)), [m0, n0] = COUNT[i - 1], [m1, n1] = COUNT[i];
  const n = IN_VIEW * n0 * (n1 / n0) ** ((faintest - m0) / (m1 - m0));
  const step = n < 100 ? 10 : n < 1000 ? 50 : 500;
  return Math.round(n / step) * step;
}

/** The Milky Way: needs a sky at least this dark (Falchi et al. 2016: even its faint winter part shows) and its band well up. */
const MILKY_WAY_FAINTEST = 6.1;
export function milkyWayUp(t: Date, lat: number, lon: number, faintest: number): boolean {
  return faintest >= MILKY_WAY_FAINTEST && Math.abs(altitude(daysJ2000(t), 192.86, 27.13, lat, lon)) <= 50; // the band's pole
}

/** City light as a seamless field; read it with `cityMagAt`. */
export const lightData = (tiles: LightTile[]): TiledField => new TiledField(new Map(tiles.map((t) => [t.tile, new GridField(t.grid, decodeU8(t.skyMag))])));
/** Brightness of the clear, moonless sky at a place (mag/arcsec²; higher is darker), NaN without data. */
export const cityMagAt = (light: TiledField, lat: number, lon: number): number => 16 + light.sample(lat, lon) / 40;

/** What keeps the stars away: daylight, clouds, the moon or the city's light. */
export type StarBlocker = 'daylight' | 'cloud' | 'moon' | 'city';
export interface NightView {
  /** When the good part starts: on arrival, or later once it is dark or the moon has set. */
  from: Date;
  clear: number; faintest: number; stars: number; milkyWay: boolean;
  /** Moon above the horizon during the stay, and how full it is (0–1). */
  moonUp: boolean; moonLit: number;
  /** Null when the place keeps the promise of a starry sky. */
  blocker: StarBlocker | null;
}
/** A starry sky: more likely clear than not, and stars down to magnitude 5 (some 500 of them in view). */
export const STARRY = { clear: 0.6, faintest: 5 } as const;

/** The first stay in the forecast that shows a starry sky, else the best there is. `sky` is the region's light per step, `clear` the clear-sky chance (0–1). */
export function nightView(o: { lat: number; lon: number; cityMag: number; clear: (step: number) => number; sky: SkyLight[]; first: number; stay: number; at: (step: number) => Date }): NightView {
  const none: SkyLight = { sun: 0, moon: 0 };
  const mean = (v: (k: number) => number, s: number) => { const e = Math.min(o.sky.length, s + o.stay); let sum = 0; for (let k = s; k < e; k++) sum += v(k); return sum / (e - s); };
  const once = (f: (k: number) => number) => { const v: number[] = []; return (k: number) => (v[k] ??= f(k)); };
  const clearAt = once(o.clear), faintAt = once((k) => faintestStar(o.cityMag, o.sky[k])); // only the steps that get looked at
  // where the city alone hides the stars, waiting does not help
  const last = faintestStar(o.cityMag) < STARRY.faintest ? o.first : Math.max(o.first, o.sky.length - o.stay);
  let pick = o.first, best = -1;
  for (let s = o.first; s <= last; s++) {
    const f = mean(faintAt, s), c = mean(clearAt, s);
    if (f >= STARRY.faintest && c >= STARRY.clear) { pick = s; break; }
    const worth = f * (0.05 + c);
    if (worth > best + 1e-9) { best = worth; pick = s; }
  }
  const faintest = mean(faintAt, pick), clear = mean(clearAt, pick), from = o.at(pick);
  const mid = new Date((from.getTime() + o.at(Math.min(o.sky.length, pick + o.stay)).getTime()) / 2), moon = moonAt(mid, o.lat, o.lon);
  const without = (city: number, f: (s: SkyLight) => SkyLight) => mean((k) => faintestStar(city, f(o.sky[k])), pick);
  const blocker: StarBlocker | null = faintest >= STARRY.faintest && clear >= STARRY.clear ? null
    : without(22, (s) => ({ ...none, sun: s.sun })) < STARRY.faintest ? 'daylight'
    : clear < STARRY.clear ? 'cloud'
    : without(o.cityMag, (s) => ({ ...none, sun: s.sun })) >= STARRY.faintest ? 'moon' : 'city';
  return { from, clear, faintest, stars: starsInView(faintest), milkyWay: milkyWayUp(mid, o.lat, o.lon, faintest), moonUp: moon.elevation > 0, moonLit: moon.lit, blocker };
}

/** Worth of a night sky from 0 to 1: nothing in a bright city, 1 under a natural sky. */
export const starWorth = (v: NightView): number => v.clear * Math.max(0, Math.min(1, (v.faintest - 4) / 2.6));

/** Why nobody around gets a starry sky, told by the places that come closest to one. */
export function nightBlocker(views: (NightView | undefined)[]): StarBlocker {
  const has = (b: StarBlocker) => views.some((v) => v?.blocker === b);
  return has('moon') ? 'moon' : has('cloud') ? 'cloud' : has('city') ? 'city' : 'daylight';
}
