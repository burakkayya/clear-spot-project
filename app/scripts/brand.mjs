// Draws the ClearSpot logo and writes every file made from it: brand/*.svg, favicons and the Android and iOS icons and splash screens.
// Run after changing the mark: node scripts/brand.mjs   (the same shape is inlined in src/app/shared/logo.component.ts)
import { chromium } from '@playwright/test';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const INK = '#0b1a35', SUN = '#ffd53d', NIGHT = '#3a70e2', PAPER = '#f6f8ff';
const SKY = '<linearGradient id="k" x2="0" y2="1"><stop stop-color="#8cc3fa"/><stop offset=".6" stop-color="#cfe6fa"/><stop offset="1" stop-color="#ffdca6"/></linearGradient>';
const PIN = 'M0 0C-3.6-13-23-27-23-48A23 23 0 1 1 23-48C23-27 3.6-13 0 0Z';
const n = (v) => +v.toFixed(2);
const ray = (a, r0, r1) => { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); return `M${n(r0 * c)} ${n(-48 + r0 * s)}L${n(r1 * c)} ${n(-48 + r1 * s)}`; };
/** Twelve rays are the hours of a clock face; the four long ones are 12, 3, 6 and 9. */
const HOURS = Array.from({ length: 12 }, (_, k) => ray(k * 30, 13.2, k % 3 ? 15.4 : 17.6)).join('');
const sun = (c) => `<circle cy="-48" r="9" fill="${c}"/><path d="${HOURS}" stroke="${c}" stroke-width="2.7" stroke-linecap="round" fill="none"/>`;
/** Under about 32px: no shadow, eight thicker rays. */
const smallSun = (c) => `<circle cy="-48" r="9.4" fill="${c}"/><path d="${Array.from({ length: 8 }, (_, k) => ray(k * 45, 15.2, 17.2)).join('')}" stroke="${c}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
/** The mark on a 100x100 grid: a map pin whose shadow makes it a sundial. */
const mark = (pin, sunC, shadow) => `<path transform="matrix(.27-.34 .5.1 50 89)" d="${PIN}" fill="${shadow}" opacity=".3"/><g transform="translate(50 89)scale(1.08)"><path d="${PIN}" fill="${pin}"/>${sun(sunC)}</g>`;
const word = JSON.parse(readFileSync(join(root, 'brand/wordmark.json'), 'utf8'));
const svg = (w, h, body, box = `0 0 ${w} ${h}`) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">${body}</svg>`;
const lockup = (pin, s, ink) => svg(374, 100, `${mark(pin, s, ink)}<path transform="translate(88 75)scale(.64)" fill="${ink}" d="${word.clear}${word.spot}"/>`);

const FILES = {
  'brand/logo.svg': lockup(INK, SUN, INK), 'brand/logo-night.svg': lockup(NIGHT, SUN, PAPER), 'brand/logo-mono.svg': lockup('#000', '#fff', '#000'),
  'brand/mark.svg': svg(100, 100, mark(INK, SUN, INK)), 'brand/mark-night.svg': svg(100, 100, mark(NIGHT, SUN, PAPER)),
  'public/favicon.svg': svg(64, 64, `<style>@media(prefers-color-scheme:dark){.p{fill:${NIGHT}}}</style><g transform="translate(32 62.5)scale(.86)"><path class="p" d="${PIN}" fill="${INK}"/>${smallSun(SUN)}</g>`),
};
for (const [f, s] of Object.entries(FILES)) writeFileSync(join(root, f), s + '\n');

const browser = await chromium.launch();
const page = await browser.newPage();
/** Render `body` (100x100 grid, centred) on a w x h canvas; the grid is `share` of the shorter side. */
async function png(w, h, body, { share = 1, bg = '', clip = '' } = {}) {
  await page.setViewportSize({ width: w, height: h });
  const side = Math.min(w, h) * share, k = side / 100;
  const back = bg ? `<defs>${SKY}</defs><rect width="${w}" height="${h}" rx="${clip === 'round' ? w / 2 : clip === 'soft' ? w * 0.22 : 0}" fill="url(#k)"/>` : '';
  // the pin itself sits in the middle; its shadow falls to the side
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(w, h, `${back}<g transform="translate(${w / 2} ${h / 2})scale(${k})translate(-50 -50.7)">${body}</g>`)}`);
  return page.screenshot({ omitBackground: true });
}
const put = (f, b) => writeFileSync(join(root, f), b);
const day = mark(INK, SUN, INK);
const res = 'android/app/src/main/res/';
for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const dir = `${res}mipmap-${d}/`;
  put(dir + 'ic_launcher.png', await png(48 * k, 48 * k, day, { share: 0.86, bg: 'sky', clip: 'soft' }));
  put(dir + 'ic_launcher_round.png', await png(48 * k, 48 * k, day, { share: 0.8, bg: 'sky', clip: 'round' }));
  put(dir + 'ic_launcher_foreground.png', await png(108 * k, 108 * k, day, { share: 0.57 }));
  // one colour for Android's themed icons: the sun is cut out of the pin
  const cut = `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><rect width="100" height="100" fill="#fff"/><g transform="translate(50 89)scale(1.08)">${sun('#000')}</g></mask><g mask="url(#m)">${mark('#fff', 'none', '#fff')}</g>`;
  put(dir + 'ic_launcher_monochrome.png', await png(108 * k, 108 * k, cut, { share: 0.57 }));
}
const size = (f) => { const b = readFileSync(join(root, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const splashes = readdirSync(join(root, res)).filter((d) => d.startsWith('drawable')).map((d) => `${res}${d}/splash.png`)
  .concat(['', '-1', '-2'].map((x) => `ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732${x}.png`));
for (const f of splashes) { let s; try { s = size(f); } catch { continue; } put(f, await png(s[0], s[1], day, { share: 0.34, bg: 'sky' })); }
put('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', await png(1024, 1024, day, { share: 0.86, bg: 'sky' }));
put('public/apple-touch-icon.png', await png(180, 180, day, { share: 0.86, bg: 'sky' }));

// favicon.ico: PNG images in an ICO container
const small = readFileSync(join(root, 'public/favicon.svg'), 'utf8');
const tiny = svg(64, 64, `<g transform="translate(32 62.5)scale(.86)"><path d="${PIN}" fill="${INK}"/><circle cy="-48" r="13.5" fill="${SUN}"/></g>`); // no room for rays
const icons = [];
for (const s of [16, 32, 48]) {
  await page.setViewportSize({ width: s, height: s });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${s < 24 ? tiny : small}`);
  icons.push([s, await page.screenshot({ omitBackground: true })]);
}
const head = Buffer.alloc(6 + 16 * icons.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(icons.length, 4);
let at = head.length;
icons.forEach(([s, b], i) => { const o = 6 + i * 16; head[o] = s; head[o + 1] = s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(b.length, o + 8); head.writeUInt32LE(at, o + 12); at += b.length; });
put('public/favicon.ico', Buffer.concat([head, ...icons.map(([, b]) => b)]));
await browser.close();
console.log('brand: logo files, favicons, Android and iOS icons and splash screens written');
