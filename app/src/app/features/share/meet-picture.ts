/** The picture of an invitation, drawn on the phone: the sky of that moment, the sun on its arc, the place in 3D. */
import { sunPosition } from '@clearspot/engine';
import { BRAND_NAME } from '../../core/brand';
import { INK, skyFor, starShare } from '../../core/sky';
import { arcPoint, arcRange } from '../../shared/arc';

export const PICTURE = { width: 1080, height: 1350 };
/** Wider than the picture: the camera leaves air around the place, which would only make it small here. */
export const SCENE = { width: 1400, height: 908, y: 478 };
const M = 84;
const FONT = "Geologica, 'Noto Sans Arabic', system-ui, sans-serif";
const PIN = 'M0 0C-3.6-13-23-27-23-48A23 23 0 1 1 23-48C23-27 3.6-13 0 0Z';

export interface MeetPicture { place: string; day: string | null; time: string; at: Date; lat: number; lon: number; cityMag: number | null; rtl: boolean; scene: HTMLCanvasElement | null }

/** Break a name into at most two lines that fit; the last one ends in "…" when it must. */
export function fitLines(text: string, width: number, measure: (s: string) => number, max = 2): string[] {
  const lines: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    const next = line ? `${line} ${w}` : w;
    if (!line || measure(next) <= width) { line = next; continue; }
    lines.push(line); line = w;
  }
  lines.push(line);
  if (lines.length > max) lines.splice(max - 1, lines.length, lines.slice(max - 1).join(' '));
  return lines.map((l) => { while (measure(l) > width && l.length > 2) l = `${l.replace(/…$/, '').slice(0, -1).trimEnd()}…`; return l; });
}

export async function meetPicture(o: MeetPicture): Promise<Blob | null> {
  const { width: W, height: H } = PICTURE;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return null;
  await Promise.allSettled([`700 210px ${FONT}`, `600 76px ${FONT}`, `300 64px ${FONT}`].map((f) => document.fonts.load(f, `${o.place}${o.day ?? ''}${o.time}${BRAND_NAME}`)));
  const { elevation } = sunPosition(o.at, o.lat, o.lon), sky = skyFor(elevation, 0, starShare(o.at, o, o.cityMag)), ink = INK[sky.dark ? 'dark' : 'light'][0];
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, sky.stops[0]); bg.addColorStop(0.55, sky.stops[1]); bg.addColorStop(1, sky.stops[2]);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  // the arc of that day, with the sun (or the night's own light) where it will stand
  const range = arcRange(o.at, o), along = arcPoint(range, o), foot = 760, tall = 300;
  const xy = (ms: number) => { const p = along(ms); return { x: M + p.f * (W - 2 * M), y: foot - p.rise * tall }; };
  const sun = xy(o.at.getTime()), light = range.night ? '#bac5ff' : '#ffd53d';
  const glow = g.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 420);
  glow.addColorStop(0, range.night ? 'rgb(186 197 255 / 0.35)' : 'rgb(255 244 205 / 0.9)'); glow.addColorStop(1, 'rgb(255 244 205 / 0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  if (sky.stars > 0) {
    g.fillStyle = '#fff';
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 150; k++) { const x = next() * W, y = next() * 900, r = 0.8 + next() * 1.8; g.globalAlpha = sky.stars * (0.35 + 0.65 * next()); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
  g.strokeStyle = ink; g.globalAlpha = 0.55; g.lineWidth = 5; g.lineCap = 'round'; g.setLineDash([0.1, 17]); g.beginPath();
  for (let k = 0; k <= 60; k++) { const p = xy(range.from.getTime() + ((range.to.getTime() - range.from.getTime()) * k) / 60); if (k) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }
  g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  g.fillStyle = light; g.beginPath(); g.arc(sun.x, sun.y, 44, 0, 7); g.fill();
  if (o.scene) g.drawImage(o.scene, (W - SCENE.width) / 2, SCENE.y, SCENE.width, SCENE.height);

  g.fillStyle = ink; g.textBaseline = 'alphabetic'; g.direction = o.rtl ? 'rtl' : 'ltr'; g.textAlign = 'start';
  const x = o.rtl ? W - M : M;
  let y = 130;
  if (o.day) { g.font = `300 64px ${FONT}`; g.fillText(o.day, x, y); }
  g.font = `700 ${o.day ? 180 : 210}px ${FONT}`;
  y += o.day ? 172 : 90; g.fillText(o.time, x - (o.rtl ? -8 : 8), y);
  g.font = `600 68px ${FONT}`;
  for (const l of fitLines(o.place, W - 2 * M, (s) => g.measureText(s).width)) { y += 88; g.fillText(l, x, y); }

  // the mark, small and quiet
  g.direction = 'ltr'; g.textAlign = 'left';
  g.save(); g.translate(M + 26, H - 58); g.scale(0.78, 0.78);
  g.fillStyle = sky.dark ? '#3a70e2' : '#0b1a35'; g.fill(new Path2D(PIN));
  g.fillStyle = '#ffd53d'; g.beginPath(); g.arc(0, -48, 9, 0, 7); g.fill(); g.restore();
  g.fillStyle = ink; g.font = `300 46px ${FONT}`; g.fillText(BRAND_NAME.slice(0, 5), M + 62, H - 72);
  const w = g.measureText(BRAND_NAME.slice(0, 5)).width; g.font = `700 46px ${FONT}`; g.fillText(BRAND_NAME.slice(5), M + 62 + w, H - 72);
  return new Promise((done) => cv.toBlob(done, 'image/jpeg', 0.9));
}
