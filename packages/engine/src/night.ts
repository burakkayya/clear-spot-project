const SYNODIC = 29.530588853;
const REF_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

/** Illuminated fraction of the moon (mean-phase approximation). */
export function moonIllumination(date: Date): number {
  const age = ((((date.getTime() - REF_NEW_MOON) / 86_400_000) % SYNODIC) + SYNODIC) % SYNODIC;
  return (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2;
}

/** 0–100: clear sky, dark moon, far from city light. */
export function nightScore(clearProb: number, moonIllum: number, urbanFrac: number): number {
  return Math.round(100 * clearProb * (1 - 0.5 * moonIllum) * (1 - 0.7 * urbanFrac));
}
