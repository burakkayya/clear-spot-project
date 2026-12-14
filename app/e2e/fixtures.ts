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
    'v1/travel/t39_32.json': 'travel.t39_32.json', 'v1/verify/metrics.json': 'metrics.json',
  };
  await page.route('http://localhost:8787/**', async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (path.startsWith('tiles/')) return route.continue();
    if (path in overrides) {
      const body = Buffer.from(JSON.stringify(overrides[path]));
      return route.fulfill({ body: path.endsWith('.gz') ? gzipSync(body) : body });
    }
    if (path === 'v1/travel/t39_32.bin.gz') return route.fulfill({ body: gzipSync(readFileSync(resolve(FIX, 'travel.t39_32.bin'))) });
    const name = map[path];
    if (!name) return route.fulfill({ status: 404, body: '' });
    const body = readFileSync(resolve(FIX, name));
    return route.fulfill({ body: path.endsWith('.gz') ? gzipSync(body) : body });
  });
}
