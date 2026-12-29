import { expect, test } from '@playwright/test';
import { LIVE_PATHS, liveWith, serveFixtures } from './fixtures';

test.use({ geolocation: { latitude: 39.93, longitude: 32.85 }, permissions: ['geolocation'], locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z')); await serveFixtures(page); });

test('place detail shows the next hours, tomorrow and the days ahead', async ({ page }) => {
  await page.goto('/place/osm-n1002');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dikmen Seyir Tepesi');
  await expect(page.getByTestId('timeline').getByRole('listitem')).toHaveCount(20);
  const blocks = page.getByTestId('blocks');
  for (const part of ['Sabah', 'Öğle', 'Öğleden sonra']) await expect(blocks).toContainText(part);
  await expect(page.getByTestId('days').getByRole('listitem')).toHaveCount(7);
  await expect(page.locator('body')).not.toContainText(/kesin|güvenli/i);
  await expect(page.getByTestId('data-time')).toContainText('12:00'); // the forecast's own time is always shown
});

test('saving a place keeps it after a reload', async ({ page }) => {
  await page.goto('/place/osm-n1002');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await page.goto('/saved');
  await expect(page.getByRole('link', { name: /Dikmen Seyir Tepesi/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: /Dikmen Seyir Tepesi/ })).toBeVisible();
});

test('search never sends the location and opens any point', async ({ page }) => {
  const seen: string[] = [];
  await page.route('http://localhost:2322/**', (route) => {
    seen.push(route.request().url());
    return route.fulfill({ json: { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [32.8541, 39.9208] },
      properties: { name: 'Kızılay', city: 'Ankara', state: 'Ankara', osm_key: 'place', osm_value: 'suburb' } }] } });
  });
  await page.goto('/search');
  await page.getByRole('searchbox').fill('Kızılay');
  await page.getByRole('link', { name: /Kızılay/ }).click();
  await expect(page).toHaveURL(/\/point\?/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kızılay');
  await expect(page.getByTestId('timeline').getByRole('listitem')).toHaveCount(20);
  expect(seen.length).toBeGreaterThan(0);
  for (const u of seen) expect(u).not.toMatch(/[?&](lat|lon)=/);
});

test('yesterday’s suggestion gets exactly one question', async ({ page }) => {
  let body: any = null;
  await page.route('http://localhost:8788/v1/feedback', async (route) => { body = route.request().postDataJSON(); await route.fulfill({ status: 204 }); });
  await page.addInitScript(() => localStorage.setItem('cs.lastRec', JSON.stringify({ spotId: 'osm-n1002', lat: 39.87, lon: 32.83, date: '2026-12-13' })));
  await page.goto('/');
  await expect(page.getByText('Dünkü öneri doğru muydu?')).toBeVisible();
  await page.getByRole('button', { name: 'Evet' }).click();
  await expect(page.getByText('Dünkü öneri doğru muydu?')).toHaveCount(0);
  expect(body).toMatchObject({ spotId: 'osm-n1002', verdict: 'up', date: '2026-12-13', lang: 'tr' });
  expect(body.cell).toMatch(/^c\d{4}_\d{4}$/);
});

test('data sources list every attribution', async ({ page }) => {
  await page.goto('/sources');
  for (const line of ['© OpenStreetMap contributors', 'ECMWF open data, CC BY 4.0', 'Generated using E.U. Copernicus Marine Service Information'])
    await expect(page.getByText(line)).toBeVisible();
});

test('place page shows a short hourly weather strip', async ({ page }) => {
  await page.goto('/place/osm-n1002');
  const strip = page.getByTestId('weather-strip').getByRole('listitem');
  await expect(strip).toHaveCount(6);
  await expect(strip.first()).toContainText('°');
});

test('a place tells how many stars its own sky can show', async ({ page }) => {
  await page.goto('/place/osm-n1002');
  await expect(page.getByTestId('night-sky')).toContainText(/Bulutsuz, aysız bir gecede yaklaşık \d+ yıldız/);
});

for (const [how, url] of [['opened straight from a link', '/place/osm-n1002'], ['shown at the hour in a link', '/place/osm-n1002?at=2026-12-14T14:00']] as const) {
  test(`the sky over a place ${how} is as cloudy as its forecast`, async ({ page }) => {
    const top = async (sun: number) => {
      await serveFixtures(page, { [LIVE_PATHS.a]: liveWith('live.t39_32.json', { sun }), [LIVE_PATHS.b]: liveWith('live.t39_33.json', { sun }) });
      await page.goto(url);
      await expect(page.getByTestId('timeline').getByRole('listitem')).toHaveCount(20);
      return page.evaluate(() => document.documentElement.style.getPropertyValue('--sky-1'));
    };
    const clear = await top(100), overcast = await top(0);
    expect(overcast).not.toBe(clear);
  });
}
