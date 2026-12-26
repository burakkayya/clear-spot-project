import { expect, test } from '@playwright/test';
import { liveData, pickBest, recommend, TravelTable } from '../../packages/engine/src';
import { fixture, LIGHT_PATH, lightWith, LIVE_PATHS, liveWith, serveFixtures } from './fixtures';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const USER = { latitude: 39.93, longitude: 32.85 };
test.use({ geolocation: USER, permissions: ['geolocation'], locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });

test('map-first home shows the engine’s best place with a Go link', async ({ page }) => {
  const now = new Date('2026-12-14T09:20:00Z');
  await page.clock.setFixedTime(now);
  await serveFixtures(page);
  const expected = pickBest(recommend({
    mode: 'sun', user: { lat: USER.latitude, lon: USER.longitude }, now, spots: fixture('spots.t39_32.json').spots,
    live: liveData([fixture('live.t39_32.json'), fixture('live.t39_33.json')]),
    travel: [new TravelTable(fixture('travel.t39_32.json'), new Uint8Array(readFileSync(resolve(__dirname, '../../contracts/fixtures/travel.t39_32.bin'))))],
  }), 'sun')[0];
  expect(expected).toBeDefined();
  await page.goto('/');
  await expect(page.locator('cs-map canvas')).toBeVisible();
  const card = page.getByTestId('best-card');
  await expect(card).toContainText(expected.spot.name.default);
  const mid = Math.round((expected.travelMin[0] + expected.travelMin[1]) / 2);
  await expect(card.getByRole('heading', { level: 1 })).toHaveText(`Güneş ${mid} dk uzakta`); // headline talks about the place in the card
  const go = card.getByRole('link', { name: 'Git' });
  await expect(go).toHaveAttribute('href', new RegExp(`${expected.spot.lat},${expected.spot.lon}`));
  await expect(page.getByText('Bilgiler tahminidir')).toBeVisible();
  await expect(page.getByTestId('stale-banner')).toHaveCount(0);
});

test('old data is shown with its time, not hidden', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T11:30:00Z'));
  await serveFixtures(page);
  await page.goto('/');
  await expect(page.getByTestId('stale-banner')).toContainText('12:00');
  await expect(page.getByTestId('best-card')).toBeVisible();
});

const both = (o: Parameters<typeof liveWith>[1]) => ({ [LIVE_PATHS.a]: liveWith('live.t39_32.json', o), [LIVE_PATHS.b]: liveWith('live.t39_33.json', o) });

test('a full overcast says so instead of promising sun', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 0 }));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Güneş bugün biraz nazlı');
  await expect(page.getByTestId('best-card')).toHaveCount(0);
});

test('twenty minutes before sunset it still opens in sun mode', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T14:05:00Z')); // 17:05 Istanbul, sunset in Ankara ≈ 17:25
  await serveFixtures(page, both({ sun: 80, clear: 80, at: '2026-12-14T14:00:00Z' }));
  await page.goto('/');
  await expect(page.locator('section.sheet[aria-busy="false"] h1')).toBeVisible(); // data loaded, mode decided
  await expect(page.getByRole('radio', { name: 'Güneş' })).toHaveAttribute('aria-checked', 'true');
});

test('just after sunset it opens in night mode when the sky data exists', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T14:35:00Z')); // 17:35 Istanbul, ~10 min after sunset in Ankara
  await serveFixtures(page, both({ sun: 255, clear: 80, at: '2026-12-14T14:00:00Z' }));
  await page.goto('/');
  await expect(page.getByRole('radio', { name: 'Gece' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('best-card')).toBeVisible();
});

test('sun mode after sunset offers night mode', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T14:35:00Z'));
  await serveFixtures(page, both({ sun: 255, clear: 80, at: '2026-12-14T14:00:00Z' }));
  await page.goto('/');
  await page.getByRole('radio', { name: 'Güneş' }).click();
  await expect(page.getByTestId('best-card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Gece moduna geç' }).click();
  await expect(page.getByRole('radio', { name: 'Gece' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('best-card')).toBeVisible();
});

test('night mode counts the stars and leaves bright places out', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-09T18:00:00Z')); // 21:00, new moon
  await serveFixtures(page, { ...both({ sun: 255, clear: 90, at: '2026-12-09T18:00:00Z' }), [LIGHT_PATH]: lightWith(21.6) });
  await page.goto('/');
  const card = page.getByTestId('best-card');
  await expect(card).toContainText(/Yaklaşık [23]\.\d00 yıldız/);
  await expect(card).toContainText('Açık gökyüzü ihtimali %90');
});

test('a cloudless city sky is no starry sky, and the app says why', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-09T18:00:00Z'));
  await serveFixtures(page, { ...both({ sun: 255, clear: 95, at: '2026-12-09T18:00:00Z' }), [LIGHT_PATH]: lightWith(17.6) });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Şehrin ışıkları yıldızları bastırıyor');
  await expect(page.getByTestId('best-card')).toHaveCount(0);
  const stars = () => page.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue('--stars')));
  await expect.poll(stars).toBeLessThan(0.35); // the sky behind the app thins out too
  expect(await stars()).toBeGreaterThan(0);
});

test('a full moon takes the blame when it is the one hiding the stars', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T19:00:00Z'));
  await serveFixtures(page, { ...both({ sun: 255, clear: 95, at: '2026-12-23T19:00:00Z' }), [LIGHT_PATH]: lightWith(21.6) });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ay bu gece sahneyi yıldızlardan kapmış');
});

test('data past its five hours is not used for picks', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T15:30:00Z'));
  await serveFixtures(page);
  await page.goto('/');
  await expect(page.getByTestId('stale-banner')).toContainText('12:00');
  await expect(page.getByTestId('expired')).toBeVisible();
  await expect(page.getByTestId('best-card')).toHaveCount(0);
});

test('offline, the app reopens with the last data and says so', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page);
  await page.goto('/');
  await expect(page.getByTestId('best-card')).toBeVisible();
  await page.unrouteAll();
  await page.route('http://localhost:8787/v1/**', (r) => r.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByTestId('best-card')).toBeVisible();
  await expect(page.getByTestId('stale-banner')).toContainText('12:00');
});

test('coming back to the app refreshes the data', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  let index = 0;
  page.on('request', (r) => { if (r.url().endsWith('/v1/index.json')) index++; });
  await serveFixtures(page);
  await page.goto('/');
  await expect(page.getByTestId('best-card')).toBeVisible();
  const before = index;
  await page.clock.setFixedTime(new Date('2026-12-14T09:50:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => index).toBeGreaterThan(before);
});

test('a failed travel-time download falls back to estimates instead of an error', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, { ...both({ sun: 95 }), 'v1/travel/t39_32.json': null });
  await page.goto('/');
  await expect(page.getByTestId('best-card')).toBeVisible();
});

test('the accuracy badge appears only when verification has numbers', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, { ...both({ sun: 95 }), 'v1/verify/metrics.json': {
    schema: 1, status: 'ok', updatedAt: '2026-12-14T03:00:00Z', horizons: {}, gate: { falseAlarm03Max: 0.15, pass: null },
    tiles: { t39_32: { week: { hitRate: 0.82, n: 40 } } } } });
  await page.goto('/');
  await expect(page.getByTestId('verify-badge')).toContainText('%82');
});

test('no accuracy badge while verification is pending', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95 }));
  await page.goto('/');
  await expect(page.getByTestId('best-card')).toBeVisible();
  await expect(page.getByTestId('verify-badge')).toHaveCount(0);
});

test('alternative rows show a bare percentage so place names keep their room', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95 }));
  await page.goto('/');
  const val = page.locator('.alts .alt-val').first();
  await expect(val).toHaveText(/^%\d+$/);
});

test('five modes in the agreed order', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95 }));
  await page.goto('/');
  await expect(page.getByRole('radio')).toHaveCount(5);
  const names = await page.getByRole('radio').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(names).toEqual(['Güneş', 'Gölge', 'Deniz', 'Rüzgar', 'Gece']);
});

test('shade mode on a cool day says shade is not needed', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95, t2m: 6 }));
  await page.goto('/');
  await page.getByRole('radio', { name: 'Gölge' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hava serin, gölge aramana gerek yok');
});

test('wind mode on a calm day says so', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95, t2m: 6, wind: 1 }));
  await page.goto('/');
  await page.getByRole('radio', { name: 'Rüzgar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rüzgâr zaten hafif, her yer sakin');
});

test('wind mode on a cold windy day looks for shelter', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95, t2m: 4, wind: 9, windFrom: 0 }));
  await page.goto('/');
  await page.getByRole('radio', { name: 'Rüzgar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('korunaklı');
});

test('the best card carries a one-line weather reading', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95, t2m: 9, wind: 3 }));
  await page.goto('/');
  await expect(page.getByTestId('weather')).toHaveText(/9°.*açık.*rüzgâr/i);
});

test('places without a road route stay, labelled walk-only', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, { ...both({ sun: 95 }), 'v1/travel/t39_32.bin.gz': Buffer.alloc(20 * 20 * 3, 255) });
  await page.goto('/');
  await expect(page.getByTestId('best-card')).toContainText('Yalnız yürüyerek');
});

test('after sunset the app turns to its evening theme', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T14:35:00Z'));
  await serveFixtures(page, both({ sun: 255, clear: 80, at: '2026-12-14T14:00:00Z' }));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('in daylight the theme is light', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95 }));
  await page.goto('/');
  await expect(page.getByTestId('best-card')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('the map draws the light-and-weather layer', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page, both({ sun: 95 }));
  await page.goto('/');
  await expect(page.locator('cs-map [data-weather-layer="on"]')).toHaveCount(1);
});
