/** Terrain horizon: is the sun above the local skyline? */
export function sunVisible(horizon: number[], elevation: number, azimuth: number): boolean {
  if (elevation <= 0) return false;
  const bin = Math.floor((((azimuth % 360) + 360) % 360) / 5) % 72;
  return elevation > (horizon[bin] ?? 0);
}

/** 72-bin horizon (degrees) from a height sampler, out to 10 km, with earth curvature. */
export function horizonFromSampler(heightAt: (lat: number, lon: number) => number, lat: number, lon: number, eyeM = 2): number[] {
  const h0 = heightAt(lat, lon) + eyeM;
  const out: number[] = [];
  const dists: number[] = [];
  for (let d = 30; d <= 10_000; d *= 1.08) dists.push(d);
  const mLat = 110_540, mLon = 111_320 * Math.cos((lat * Math.PI) / 180);
  for (let k = 0; k < 72; k++) {
    const b = ((k * 5 + 2.5) * Math.PI) / 180;
    let best = -90;
    for (const d of dists) {
      const h = heightAt(lat + (d * Math.cos(b)) / mLat, lon + (d * Math.sin(b)) / mLon) - (d * d) / (2 * 6_371_000);
      best = Math.max(best, (Math.atan2(h - h0, d) * 180) / Math.PI);
    }
    out.push(Math.max(0, best));
  }
  return out;
}
