/** The interface's sky: three gradient stops from the sun's real elevation and the cloud cover, with text inks that stay readable on all of them. */
import { faintestStar, skyLight, sunPosition } from '@clearspot/engine';

export interface Sky { stops: [string, string, string]; dark: boolean; stars: number; glow: number }
type Rgb = [number, number, number];

/** The sun's centre 0.833° below the horizon: apparent sunrise and sunset. */
export const HORIZON = -0.833;
/** Text inks per theme, primary to quiet. Every one passes AA on every sky (sky.spec.ts). */
export const INK = { light: ['#0b1a35', '#22314d', '#2a3954'], dark: ['#f6f8ff', '#dbe3f5', '#d2dbf0'] } as const;

const DAY: [number, string, string, string][] = [
  [-0.833, '#96aee2', '#f0bdb2', '#ffae7e'],
  [3, '#8fb6ea', '#f6cfae', '#ffbd7c'],
  [10, '#84b9f1', '#d6dde4', '#ffd79c'],
  [25, '#74b3f7', '#abd6fd', '#f6ecd6'],
  [50, '#6db1f7', '#a6d5fe', '#e2f2fb'],
  [90, '#66aef7', '#9fd2ff', '#dcf1ff'],
];
const NIGHT: [number, string, string, string][] = [
  [-30, '#060a1e', '#0b1433', '#142149'],
  [-14, '#080e26', '#0f1a40', '#1b2856'],
  [-6, '#111b46', '#2b2c66', '#573a6c'],
  [-0.833, '#1f2a5e', '#573463', '#87414f'],
];
const GREY = { day: ['#a9bacd', '#cbd6e0', '#e3e6e7'], night: ['#121929', '#1c2537', '#293346'] };

const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const hex = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t) as Rgb); };
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export function luminance(h: string): number {
  const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Share of a natural sky's stars (0–1) that city light and the moon leave visible. */
export function starShare(at: Date, p: { lat: number; lon: number }, cityMag: number | null | undefined): number {
  if (cityMag == null || Number.isNaN(cityMag)) return 1;
  return clamp((faintestStar(cityMag, { sun: 0, moon: skyLight(at, p.lat, p.lon).moon }) - 2.5) / 4.1);
}

export function skyFor(elevation: number, cloud = 0, share = 1): Sky {
  const dark = elevation <= HORIZON;
  const keys = dark ? NIGHT : DAY;
  const e = clamp(elevation, keys[0][0], keys[keys.length - 1][0]);
  const i = Math.max(1, keys.findIndex((k) => k[0] >= e));
  const a = keys[i - 1], b = keys[i], t = (e - a[0]) / (b[0] - a[0]);
  const grey = GREY[dark ? 'night' : 'day'], c = clamp(cloud) * 0.85;
  const stops = [1, 2, 3].map((k) => mix(mix(a[k] as string, b[k] as string, t), grey[k - 1], c)) as Sky['stops'];
  return { stops, dark, stars: clamp((-elevation - 3) / 9) * clamp(1 - cloud * 1.4) * share, glow: dark ? 0 : 1 - clamp(cloud) * 0.8 };
}

const DAY_MS = 86_400_000, TRT = 3 * 3_600_000; // Turkey keeps UTC+3 all year
/** Sunrise and sunset of the Istanbul calendar day that holds `at`, and the next sunrise. */
export function sunDay(at: Date, lat: number, lon: number): { rise: Date; set: Date; next: Date } {
  const start = Math.floor((at.getTime() + TRT) / DAY_MS) * DAY_MS - TRT;
  const up = (ms: number) => sunPosition(new Date(ms), lat, lon).elevation > HORIZON;
  const edge = (from: number, to: boolean) => { let ms = from; while (up(ms) !== to && ms < from + DAY_MS) ms += 120_000; return new Date(ms); };
  const rise = edge(start, true), set = edge(rise.getTime(), false);
  return { rise, set, next: edge(set.getTime(), true) };
}

/** Where the sun stands on a south-facing screen, in percent of its width and height. */
export function sunOnScreen(at: Date, p: { lat: number; lon: number }): { x: number; y: number } {
  const { azimuth, elevation } = sunPosition(at, p.lat, p.lon);
  return { x: clamp((azimuth - 60) / 240) * 100, y: 78 - clamp(elevation / 74, -0.2, 1) * 66 };
}
