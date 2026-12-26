import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';

export const FIX = resolve(__dirname, '../../contracts/fixtures');
export const fixture = (name: string) => JSON.parse(readFileSync(resolve(FIX, name), 'utf-8'));

/** Serve the contract fixtures as if they came from the data server. */
export async function serveFixtures(page: Page, overrides: Record<string, unknown> = {}) {
  const map: Record<string, string> = {
    'v1/index.json': 'index.json', 'v1/live/t39_32.json.gz': 'live.t39_32.json', 'v1/live/t39_33.json.gz': 'live.t39_33.json',
    'v1/model/t39_32.json.gz': 'model.t39_32.json', 'v1/static/t39_32/spots.json.gz': 'spots.t39_32.json',
    'v1/static/t36_27/spots.json.gz': 'spots.t36_27.json', 'v1/sea/t36_27.json.gz': 'sea.t36_27.json',
    'v1/travel/t39_32.json': 'travel.t39_32.json', 'v1/verify/metrics.json': 'metrics.json', 'v1/light/t39_32.json.gz': 'light.t39_32.json',
  };
  await page.route('http://localhost:8787/**', async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (path.startsWith('tiles/')) return route.continue();
    if (path in overrides && overrides[path] === null) return route.fulfill({ status: 500, body: '' });
    if (path in overrides) {
      const v = overrides[path];
      const body = Buffer.isBuffer(v) ? v : Buffer.from(JSON.stringify(v));
      return route.fulfill({ body: path.endsWith('.gz') ? gzipSync(body) : body });
    }
    if (path === 'v1/travel/t39_32.bin.gz' && !(path in overrides)) return route.fulfill({ body: gzipSync(readFileSync(resolve(FIX, 'travel.t39_32.bin'))) });
    const name = map[path];
    if (!name) return route.fulfill({ status: 404, body: '' });
    const body = readFileSync(resolve(FIX, name));
    return route.fulfill({ body: path.endsWith('.gz') ? gzipSync(body) : body });
  });
}

/** A live fixture with every sun/clear-sky value set and new times (for overcast, dusk and night cases). */
export function liveWith(name: string, o: { sun?: number; clear?: number; at?: string; t2m?: number; wind?: number; windFrom?: number }) {
  const t = fixture(name);
  const n = t.steps * t.grid.nLat * t.grid.nLon;
  const h = t.hourly.hours * t.hourly.nLat * t.hourly.nLon;
  if (o.t2m !== undefined) t.hourly.t2m = Buffer.alloc(h, o.t2m & 255).toString('base64');
  if (o.wind !== undefined) t.hourly.wind10 = Buffer.alloc(h, Math.round(o.wind * 4)).toString('base64');
  if (o.windFrom !== undefined) t.hourly.windDir = Buffer.alloc(h, Math.round(o.windFrom / 2)).toString('base64');
  if (o.sun !== undefined) t.fields.sunProb = Buffer.alloc(n, o.sun).toString('base64');
  if (o.clear !== undefined) t.fields.clearProb = Buffer.alloc(n, o.clear).toString('base64');
  if (o.at) { t.issuedAt = o.at; t.validFrom = o.at; }
  return t;
}
/** A light tile with the same night-sky brightness everywhere (mag/arcsec²; 22 is a natural sky, 17.5 a city centre). */
export const lightWith = (mag: number) => ({ ...fixture('light.t39_32.json'), skyMag: Buffer.alloc(2500, Math.round((mag - 16) * 40)).toString('base64') });
export const LIGHT_PATH = 'v1/light/t39_32.json.gz';
export const LIVE_PATHS = { a: 'v1/live/t39_32.json.gz', b: 'v1/live/t39_33.json.gz' } as const;
