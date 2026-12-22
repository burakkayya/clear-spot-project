/** Same simplified UTCI-like model as pipeline/clearspot/scoring/comfort.py. */
export function feelsLike(t: number, wind: number, sun: number): number {
  return Math.max(-40, Math.min(46, t + 0.0047 * Math.max(0, sun) - 0.7 * Math.max(0, wind) ** 0.75));
}
/** 0 very cold (<-13), 1 cold, 2 cool (0..9), 3 comfortable (9..26), 4 hot (>26). */
export function comfortClass(f: number): number {
  if (f > 26) return 4;
  if (f >= 9) return 3;
  if (f >= 0) return 2;
  if (f >= -13) return 1;
  return 0;
}
/** Wind at 1.5 m on the spot: 10 m wind × (1 − shelter of the wind's sector) × 0.7. */
export function localWind(wind10: number, dirFromDeg: number, shelter: number[]): number {
  const sector = Math.round((((dirFromDeg % 360) + 360) % 360) / 30) % 12;
  return wind10 * (1 - (shelter[sector] ?? 0) / 100) * 0.7;
}
