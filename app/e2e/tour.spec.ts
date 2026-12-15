import { expect, test, type Page } from '@playwright/test';

// Delivery captures against the real local data (run the pipeline + `docker compose up -d data api` first). Not part of CI.
// Every recording starts at Ankara's İstanbul Yolu metro station (M3). TOUR_TAG names the run folder (e.g. "night", "morning").
test.describe.configure({ mode: 'serial', timeout: 420_000 });
const TAG = process.env['TOUR_TAG'] ?? 'run';
const OUT = `../artifacts/web/${TAG}`;
const STATION = { latitude: 39.97964, longitude: 32.66277 }; // OSM railway=station "İstanbul Yolu", Yenimahalle
const FETHIYE = { latitude: 36.6215, longitude: 29.1164 };

const ready = (page: Page) => expect(page.locator('section.sheet[aria-busy="false"] h1').first()).toBeVisible({ timeout: 90_000 });
/** TOUR_CLOCK=ISO pins the browser clock (only when fresh data could not be fetched; the run folder says so). */
const CLOCK = process.env['TOUR_CLOCK'];
async function newPage(ctx: import('@playwright/test').BrowserContext): Promise<Page> {
  const page = await ctx.newPage();
  if (CLOCK) await page.clock.setFixedTime(new Date(CLOCK));
  return page;
}

/** Open a place: the headline pick when there is one, otherwise a nearby park from search. */
async function openPlace(page: Page): Promise<void> {
  const card = page.getByTestId('best-card');
  if (await card.count()) { await card.locator('a.place').click(); return; }
  await page.getByRole('link', { name: /Kafe, koy ya da park ara/ }).click();
  await page.getByRole('searchbox').fill('Göksu Parkı'); await page.waitForTimeout(2500);
  await page.getByRole('listitem').first().getByRole('link').first().click();
}

test('web tour from İstanbul Yolu (video)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul', geolocation: STATION, permissions: ['geolocation'], recordVideo: { dir: `${OUT}/video`, size: { width: 412, height: 915 } } });
  const page = await newPage(ctx);
  await page.goto('/');
  await ready(page); await page.waitForTimeout(3500);
  await page.screenshot({ path: `${OUT}/01-home-tr-mobile.png` });
  for (const [k, mode] of [['02a', 'Güneş'], ['02b', 'Gölge'], ['02c', 'Deniz'], ['02d', 'Rüzgar'], ['02e', 'Gece']] as const) {
    await page.getByRole('radio', { name: mode }).click(); await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/${k}-mode-${mode}-tr-mobile.png` });
  }
  await page.getByRole('radio', { name: 'Güneş' }).click(); await page.waitForTimeout(1500);
  await openPlace(page);
  await expect(page.locator('cs-scene .frame.ready')).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: `${OUT}/05-place-3d-tr-mobile.png` });
  await page.getByRole('button', { name: /Kaydet/ }).first().click().catch(() => undefined); await page.waitForTimeout(800);
  await page.mouse.wheel(0, 900); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/06-place-forecast-tr-mobile.png` });
  await page.goto('/saved'); await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}/07-saved-tr-mobile.png` });
  await page.goto('/'); await ready(page); await page.waitForTimeout(1500);
  await page.getByRole('link', { name: /Kafe, koy ya da park ara/ }).click();
  await page.getByRole('searchbox').fill('Kızılay'); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/08-search-tr-mobile.png` });
  await page.goto('/tr/ankara'); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/09-site-ankara-tr-mobile.png`, fullPage: true });
  await page.mouse.wheel(0, 1200); await page.waitForTimeout(1500);
  await page.goto('/tr/iklim/fethiye'); await page.waitForTimeout(2000);
  await page.goto('/settings'); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/10-settings-tr-mobile.png` });
  for (const lang of ['en', 'ar'] as const) {
    await page.goto('/settings'); await page.waitForTimeout(800);
    await page.getByRole('combobox').first().selectOption(lang); await page.waitForTimeout(800);
    await page.goto('/'); await ready(page); await page.waitForTimeout(3500);
    await page.screenshot({ path: `${OUT}/11-home-${lang}-mobile.png` });
  }
  await page.goto('/settings'); await page.getByRole('combobox').first().selectOption('tr'); await page.waitForTimeout(500);
  await ctx.close();
});

test('sea mode in Fethiye (video)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul', geolocation: FETHIYE, permissions: ['geolocation'], recordVideo: { dir: `${OUT}/video-sea`, size: { width: 412, height: 915 } } });
  const page = await newPage(ctx);
  await page.goto('/');
  await ready(page);
  await page.getByRole('radio', { name: 'Deniz' }).click(); await page.waitForTimeout(3500);
  await page.screenshot({ path: `${OUT}/12-sea-fethiye-tr-mobile.png` });
  const card = page.getByTestId('best-card');
  if (await card.count()) {
    await card.locator('a.place').click();
    await expect(page.locator('cs-scene .frame.ready')).toBeVisible({ timeout: 120_000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${OUT}/13-cove-3d-tr-mobile.png` });
  }
  await ctx.close();
});

test('home at İstanbul Yolu, desktop tr/en/ar', async ({ browser }) => {
  for (const locale of ['tr-TR', 'en-GB', 'ar-EG']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale,
      timezoneId: 'Europe/Istanbul', geolocation: STATION, permissions: ['geolocation'] });
    const page = await newPage(ctx);
    await page.goto('/');
    await ready(page); await page.waitForTimeout(3500);
    await page.screenshot({ path: `${OUT}/14-home-${locale}-desktop.png` });
    await ctx.close();
  }
});
