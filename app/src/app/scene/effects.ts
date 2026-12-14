/** Parameters for the live parts of the scene, derived only from forecast data (pure, unit-tested). */
import type { WaveClass } from '@clearspot/engine';
import type { Quality } from './quality';

export interface SeaInput { cls: WaveClass; swellH: number; windSeaH: number; periodS: number; dirDeg: number; clarity: number; foam: number }
export interface GerstnerLayer { amplitude: number; wavelength: number; steepness: number; dirX: number; dirZ: number }
export interface SeaLook { layers: GerstnerLayer[]; foam: number; clarity: number }

const G = 9.81;
const STEEP: Record<WaveClass, number> = { glassy: 0.04, calm: 0.12, light: 0.2, wavy: 0.32, rough: 0.45 };

/** Gerstner layers: long round swell from the period, short sharp wind sea, plus a tiny ripple. */
export function seaLook(s: SeaInput): SeaLook {
  const rad = ((s.dirDeg + 180) * Math.PI) / 180; // waves travel away from where they come from
  const dirX = Math.sin(rad), dirZ = -Math.cos(rad);
  const swellL = (G * s.periodS ** 2) / (2 * Math.PI);
  const cap = s.cls === 'glassy' ? 0.03 : Infinity;
  const layers: GerstnerLayer[] = [
    { amplitude: Math.min(cap, s.swellH / 2), wavelength: swellL, steepness: STEEP[s.cls] * 0.6, dirX, dirZ },
    { amplitude: Math.min(cap, s.windSeaH / 2), wavelength: Math.max(4, swellL * 0.35), steepness: STEEP[s.cls], dirX: dirX * 0.92 + dirZ * 0.38, dirZ: dirZ * 0.92 - dirX * 0.38 },
    { amplitude: Math.min(cap, 0.02 + s.windSeaH * 0.05), wavelength: 2.2, steepness: STEEP[s.cls] * 0.5, dirX: dirZ, dirZ: -dirX },
  ];
  const foam = Math.max(s.foam / 100, s.cls === 'rough' ? 0.6 : s.cls === 'wavy' ? 0.25 : 0);
  return { layers, foam: Math.min(1, foam), clarity: s.clarity };
}

/** Fraction of light reaching the bottom and back: exp(−k·depth), k from clarity (100 → 0.05/m, 0 → 1.2/m). */
export function seabedVisibility(clarity: number, depthM: number): number {
  const k = 1.2 - (Math.max(0, Math.min(100, clarity)) / 100) * 1.15;
  return Math.exp(-k * Math.max(0, depthM));
}

const Q: Record<Exclude<Quality, '2d'>, number> = { low: 0.4, mid: 1, high: 1.6 };

/** Rain/snow particles from the live tile's rate (mm/h × 10) and type (1 rain, 2 snow, 3 mixed). */
export function precipParticles(rateX10: number, type: number, q: Exclude<Quality, '2d'>): { count: number; kind: 'rain' | 'snow' } {
  const mmh = Math.max(0, rateX10) / 10;
  const count = mmh < 0.1 ? 0 : Math.round(Math.min(4000, 300 + mmh * 220) * Q[q]);
  return { count, kind: type === 2 ? 'snow' : 'rain' };
}

/** Wind streaks between buildings: none in calm air. */
export function windStreaks(windMs: number, q: Exclude<Quality, '2d'>): number {
  return windMs < 2 ? 0 : Math.round(Math.min(220, 25 * windMs) * Q[q]);
}

/** Soft cloud shadows drifting over the plate: more when sun is unlikely. */
export function cloudShadowCount(sunProb: number): number {
  return sunProb >= 0.9 ? 0 : Math.round((1 - sunProb) * 7);
}
