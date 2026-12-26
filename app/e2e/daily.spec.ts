import { expect, test } from '@playwright/test';
import { fixture, LIVE_PATHS, liveWith, serveFixtures } from './fixtures';

const HOME = { latitude: 39.93, longitude: 32.85 };
const NOW = new Date('2026-12-14T09:20:00Z'); // Monday, 12:20 in Ankara
test.use({ locale: 'tr-TR', timezoneId: 'Europe/Istanbul', geolocation: HOME });
const sunny = { [LIVE_PATHS.a]: liveWith('live.t39_32.json', { sun: 95 }), [LIVE_PATHS.b]: liveWith('live.t39_33.json', { sun: 95 }) };
/** One park a few minutes away on foot from home. */
const spots = () => { const t = fixture('spots.t39_32.json'); const s = structuredClone(t.spots[0]); return { ...t, spots: [...t.spots, { ...s, id: 'osm-n77', kind: 'park', name: { default: 'Köşe Parkı' }, lat: 39.932, lon: 32.852, horizon: Array(72).fill(0), access: 'car' }] }; };
const SPOTS = { 'v1/static/t39_32/spots.json.gz': spots() };
const photon = (page: import('@playwright/test').Page) => page.route('http://localhost:2322/**', (r) => r.fulfill({ json: { type: 'FeatureCollection', features: [
  { type: 'Feature', geometry: { type: 'Point', coordinates: [HOME.longitude, HOME.latitude] }, properties: { name: 'Sıhhiye', city: 'Ankara', osm_key: 'place', osm_value: 'suburb' } }] } }));

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(NOW); await serveFixtures(page, { ...sunny, ...SPOTS }); });

test('a new user is asked where they spend their days before any permission', async ({ page }) => {
  await page.addInitScript(() => { const g = navigator.geolocation; (window as any).asked = 0; const get = g.getCurrentPosition.bind(g); g.getCurrentPosition = (...a) => { (window as any).asked++; return get(...a); }; });
  await photon(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('En çok nerede vakit geçiriyorsun?');
  await expect(page.locator('cs-mode-switch')).toHaveCount(0);
  await page.getByRole('link', { name: 'Mahalle, sokak ya da yer ara' }).click();
  await page.getByRole('searchbox', { name: 'Evin nerede?' }).fill('Sıhhiye');
  await page.getByRole('button', { name: /Sıhhiye/ }).click();
  await expect(page.getByTestId('best-card')).toBeVisible();
  const today = page.getByTestId('today');
  await expect(today).toContainText(/Bugün.*\d\d:\d\d–\d\d:\d\d/);
  await expect(today).toContainText('Köşe Parkı');
  await expect(today).toContainText(/yürüyerek \d+ dk/);
  expect(await page.evaluate(() => (window as any).asked)).toBe(0);
  await page.reload(); // never asked twice
  await expect(page.getByTestId('today')).toContainText('Köşe Parkı');
});

test('"not now" shows Ankara and keeps the position one tap away', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Şimdilik geç' }).click();
  await expect(page.getByText("Ankara'dan bakıyoruz.")).toBeVisible();
  await expect(page.getByTestId('today')).toHaveCount(0);
  await context.grantPermissions(['geolocation']);
  await page.getByRole('button', { name: 'Konumumu kullan' }).click();
  await expect(page.getByText("Ankara'dan bakıyoruz.")).toHaveCount(0);
  await expect(page.getByTestId('today')).toBeVisible();
});

test('home and work are kept in the saved places and can be removed', async ({ page }) => {
  await photon(page);
  await page.goto('/saved');
  await page.getByRole('link', { name: 'İş yerini ekle' }).click();
  await page.getByRole('searchbox').fill('Sıhhiye');
  await page.getByRole('button', { name: /Sıhhiye/ }).click();
  await expect(page).toHaveURL('/'); // the first place ever: straight to the answer
  await page.goto('/saved');
  await expect(page.getByTestId('anchors')).toContainText('Sıhhiye');
  await page.getByRole('button', { name: 'İş yerini kaldır' }).click();
  await expect(page.getByRole('link', { name: 'İş yerini ekle' })).toBeVisible();
});

test('today’s line opens the place at that hour', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await page.goto('/');
  await page.getByTestId('today').getByRole('link').first().click();
  await expect(page).toHaveURL(/\/place\/osm-n77\?at=2026-12-14T\d\d:\d\d/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Köşe Parkı');
  await expect(page.getByRole('button', { name: 'Şimdi' })).toBeVisible();
  await expect(page.getByTestId('invited')).toHaveCount(0);
});

test('an invitation opens on the web at its time', async ({ page }) => {
  await page.goto('/place/osm-n77?at=2026-12-15T13:00&meet=1');
  await expect(page.getByTestId('invited')).toHaveText('Buluşma: Yarın 13:00');
  await expect(page.locator('.clock')).toContainText('13:00');
  await page.goto('/place/osm-n77?at=2026-12-13T13:00&meet=1'); // over: the present
  await expect(page.locator('.clock')).toContainText('12:20');
  await expect(page.getByTestId('invited')).toHaveCount(0);
});

test('"let’s meet here" shares a picture and a link', async ({ page }) => {
  await page.addInitScript(() => {
    (navigator as any).canShare = () => true;
    (navigator as any).share = async (d: any) => { const b = d.files[0]; const bmp = await createImageBitmap(b); (window as any).shared = { text: d.text, type: b.type, size: b.size, w: bmp.width, h: bmp.height }; };
  });
  await page.goto('/place/osm-n77?at=2026-12-15T13:00');
  await page.getByRole('button', { name: /Burada buluşalım/ }).click();
  await expect.poll(() => page.evaluate(() => (window as any).shared)).toBeTruthy();
  const s = await page.evaluate(() => (window as any).shared);
  expect(s).toMatchObject({ type: 'image/jpeg', w: 1080, h: 1350 });
  expect(s.text).toContain('Köşe Parkı, Yarın 13:00. Burada buluşalım mı?');
  expect(s.text).toContain('/place/osm-n77?at=2026-12-15T13:00&meet=1');
});

test('without a share sheet the link is copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => { (navigator as any).share = undefined; (navigator as any).canShare = undefined; });
  await page.goto('/point?lat=39.93&lon=32.85&name=Kahve');
  await page.getByRole('button', { name: /Burada buluşalım/ }).click();
  await expect(page.getByText('Bağlantı kopyalandı')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/point\?lat=39\.93000&lon=32\.85000&name=Kahve&at=2026-12-14T13:00&meet=1$/);
});

test('the sky calendar lists the showers and the eclipse of 2027', async ({ page }) => {
  await page.goto('/sky');
  const list = page.getByTestId('sky-events');
  for (const name of ['Quadrantid göktaşları', 'Aysız gece', 'Güneş tutulması', 'Perseid göktaşları']) await expect(list).toContainText(name);
  await expect(list).toContainText('En büyük an 12:46, güneşin %57 kadarı örtülü');
  await expect(list).toContainText('Güneşe yalnız tutulma gözlüğüyle bak.');
});

test('a shower days away gets one line on the first screen', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await page.clock.setFixedTime(new Date('2027-01-01T09:20:00Z'));
  await page.goto('/');
  await expect(page.getByTestId('sky-line')).toContainText('Quadrantid göktaşları');
  await page.getByTestId('sky-line').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gökyüzü takvimi');
});
