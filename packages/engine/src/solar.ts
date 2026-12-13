/** Solar position (NOAA approximation, < 0.3° error) and sunrise/sunset. */
const rad = Math.PI / 180;

export function sunPosition(date: Date, lat: number, lon: number): { elevation: number; azimuth: number } {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const doy = Math.floor((date.getTime() - start) / 86_400_000) + 1;
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const g = ((2 * Math.PI) / 365) * (doy - 1 + (hour - 12) / 24);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = hour * 60 + eot + 4 * lon;
  const ha = (tst / 4 - 180) * rad;
  const phi = lat * rad;
  const cosZ = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const elevation = 90 - Math.acos(Math.max(-1, Math.min(1, cosZ))) / rad;
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / rad + 180;
  return { elevation, azimuth: ((az % 360) + 360) % 360 };
}

const HORIZON = -0.833;
const istanbulMidnightUtc = (d: Date) => {
  const local = new Date(d.getTime() + 3 * 3_600_000);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - 3 * 3_600_000;
};

/** Sunrise/sunset on the Istanbul calendar day containing `date` (null in polar night/day). */
export function sunTimes(date: Date, lat: number, lon: number): { sunrise: Date | null; sunset: Date | null } {
  const t0 = istanbulMidnightUtc(date);
  const el = (t: number) => sunPosition(new Date(t), lat, lon).elevation - HORIZON;
  const find = (a: number, b: number) => {
    for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (Math.sign(el(m)) === Math.sign(el(a))) a = m; else b = m; }
    return new Date(Math.round((a + b) / 2));
  };
  let sunrise: Date | null = null, sunset: Date | null = null;
  const step = 10 * 60_000;
  for (let t = t0; t < t0 + 86_400_000; t += step) {
    const a = el(t), b = el(t + step);
    if (a < 0 && b >= 0 && !sunrise) sunrise = find(t, t + step);
    if (a >= 0 && b < 0 && !sunset) sunset = find(t, t + step);
  }
  return { sunrise, sunset };
}
