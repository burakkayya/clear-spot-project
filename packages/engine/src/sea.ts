import type { SpotSea, WaveClass } from './schema';

export interface SeaSummary { cls: WaveClass; hs: number; clarity: number; foam: number; swellH: number; windSeaH: number; periodS: number; dirDeg: number; lineKeys: string[] }

export function seaSummary(s: SpotSea, hours: string[], at: Date): SeaSummary {
  let idx = 0, best = Infinity;
  hours.forEach((h, k) => { const d = Math.abs(new Date(h).getTime() - at.getTime()); if (d < best) { best = d; idx = k; } });
  const clarity = s.clarity[idx], foam = s.foam[idx], cls = s.cls[idx];
  return {
    cls, hs: s.hs[idx], clarity, foam, swellH: s.swellH[idx], windSeaH: s.windSeaH[idx], periodS: s.periodS[idx], dirDeg: s.dirDeg[idx],
    lineKeys: [clarity >= 75 ? 'sea.clarity.clear' : clarity >= 50 ? 'sea.clarity.fair' : 'sea.clarity.murky', `sea.wave.${cls}`,
      foam < 20 ? 'sea.foam.none' : 'sea.foam.some'],
  };
}
