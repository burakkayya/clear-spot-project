/** The partial solar eclipse of 2 August 2027 for any place, from NASA's Besselian elements (eclipse.gsfc.nasa.gov, SE2027Aug02T). */
import { sunPosition } from './solar';

const DELTA_T = 71.7, T0 = Date.UTC(2027, 7, 2, 10) - DELTA_T * 1000; // t = 0 at 10:00 TDT
const X = [-0.019645, 0.5447105, -0.0000444, -0.0000091], Y = [0.160063, -0.2111569, -0.0001217, 0.0000037];
const D = [17.76247, -0.010181, -0.000004], L1 = [0.530596, 0.0000138, -0.0000128], L2 = [-0.015464, 0.0000137, -0.0000128];
const MU = [328.42249, 15.002093], TAN_F1 = 0.0046064, TAN_F2 = 0.0045834;
const at = (c: number[], t: number) => c.reduceRight((sum, k) => sum * t + k, 0);
const rad = Math.PI / 180;

export interface Eclipse { from: Date; peak: Date; to: Date; /** Share of the Sun's diameter hidden at the peak. */ magnitude: number; /** Share of its disc hidden (0–1). */ covered: number }

/** Distance from the shadow's axis and the radii of penumbra and umbra at the place, `t` hours after T0 (Earth radii). */
function shadow(t: number, lat: number, lon: number): { m: number; l1: number; l2: number } {
  const u = Math.atan(0.99664719 * Math.tan(lat * rad)), rs = 0.99664719 * Math.sin(u), rc = Math.cos(u);
  const h = (at(MU, t) + lon - 0.00417807 * DELTA_T) * rad, d = at(D, t) * rad;
  const xi = rc * Math.sin(h), eta = rs * Math.cos(d) - rc * Math.cos(h) * Math.sin(d), zeta = rs * Math.sin(d) + rc * Math.cos(h) * Math.cos(d);
  return { m: Math.hypot(at(X, t) - xi, at(Y, t) - eta), l1: at(L1, t) - zeta * TAN_F1, l2: at(L2, t) - zeta * TAN_F2 };
}

/** Area of the Sun's disc (radius 1) hidden by the Moon (radius `r`) at centre distance `s`. */
function overlap(r: number, s: number): number {
  if (s >= 1 + r) return 0;
  if (s <= Math.abs(1 - r)) return Math.min(1, r * r);
  const a = Math.acos((s * s + 1 - r * r) / (2 * s)), b = Math.acos((s * s + r * r - 1) / (2 * s * r));
  return (a - Math.sin(a) * Math.cos(a) + r * r * (b - Math.sin(b) * Math.cos(b))) / Math.PI;
}

/** Null where the eclipse is not visible. */
export function eclipse2027(lat: number, lon: number): Eclipse | null {
  const inside = (t: number) => { const s = shadow(t, lat, lon); return s.l1 - s.m; };
  const STEP = 1 / 60;
  let best = -3;
  for (let t = -3; t <= 3; t += STEP) if (inside(t) > inside(best)) best = t;
  if (inside(best) <= 0) return null;
  const edge = (a: number, b: number) => { for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (inside(m) > 0 === inside(a) > 0) a = m; else b = m; } return (a + b) / 2; };
  let a = best, b = best;
  while (a > -3 && inside(a) > 0) a -= STEP;
  while (b < 3 && inside(b) > 0) b += STEP;
  const date = (t: number) => new Date(T0 + t * 3_600_000), s = shadow(best, lat, lon), sum = s.l1 + s.l2;
  if (sunPosition(date(best), lat, lon).elevation <= 0) return null;
  return { from: date(edge(a, a + STEP)), peak: date(best), to: date(edge(b - STEP, b)), magnitude: (s.l1 - s.m) / sum, covered: overlap((s.l1 - s.l2) / sum, (2 * s.m) / sum) };
}
