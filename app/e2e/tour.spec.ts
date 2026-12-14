import { expect, test } from '@playwright/test';

// Delivery captures against the real local data (run the pipeline + `docker compose up -d data api` first). Not part of CI.
test.describe.configure({ mode: 'serial', timeout: 300_000 });
const OUT = '../artifacts/web';
const ANKARA = { latitude: 39.925, longitude: 32.837 };
const FETHIYE = { latitude: 36.6215, longitude: 29.1164 };

test('web tour (video)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul', geolocation: ANKARA, permissions: ['geolocation'], recordVideo: { dir: `${OUT}/video`, size: { width: 412, height: 915 } } });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.getByTestId('best-card')).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${OUT}/01-home-tr-mobile.png` });
  await page.getByTestId('best-card').locator('a.place').click();
  await expect(page.locator('cs-scene .frame.ready')).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}/02-place-3d-tr-mobile.png` });
  await page.mouse.wheel(0, 900); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/03-place-forecast-tr-mobile.png` });
  await page.goBack(); await page.waitForTimeout(2500);
  await page.getByRole('radio', { name: 'Gece' }).click(); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/04-night-tr-mobile.png` });
  await page.getByRole('radio', { name: 'Güneş' }).click(); await page.waitForTimeout(1000);
  await page.getByRole('link', { name: /Kafe, koy ya da park ara/ }).click();
  await page.getByRole('searchbox').fill('Kızılay'); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/05-search-tr-mobile.png` });
  await page.goto('/tr/ankara'); await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}/06-site-ankara-tr-mobile.png`, fullPage: true });
  await page.goto('/tr/fethiye/koylar'); await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}/07-site-fethiye-koylar-tr-mobile.png`, fullPage: true });
  await page.goto('/settings'); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/08-settings-tr-mobile.png` });
  await page.getByRole('combobox').first().selectOption('en'); await page.waitForTimeout(800);
  await page.goto('/'); await expect(page.getByTestId('best-card')).toBeVisible({ timeout: 60_000 }); await page.waitForTimeout(3000);
  await ctx.close();
});

test('sea mode in Fethiye', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul', geolocation: FETHIYE, permissions: ['geolocation'], recordVideo: { dir: `${OUT}/video-sea`, size: { width: 412, height: 915 } } });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.getByTestId('best-card')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('radio', { name: 'Deniz' }).click(); await page.waitForTimeout(3500);
  await page.screenshot({ path: `${OUT}/09-sea-fethiye-tr-mobile.png` });
  await page.getByTestId('best-card').locator('a.place').click();
  await expect(page.locator('cs-scene .frame.ready')).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${OUT}/10-cove-3d-tr-mobile.png` });
  await ctx.close();
});

for (const [locale, lang] of [['tr-TR', 'tr'], ['en-GB', 'en'], ['de-DE', 'de'], ['ar-EG', 'ar'], ['zh-CN', 'zh'], ['ru-RU', 'ru']] as const) {
  test(`home ${lang} mobile + desktop`, async ({ browser }) => {
    for (const s of [{ n: 'mobile', w: 412, h: 915, m: true }, { n: 'desktop', w: 1440, h: 900, m: false }]) {
      if (s.n === 'desktop' && !['tr', 'en', 'ar'].includes(lang)) continue;
      const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, isMobile: s.m, hasTouch: s.m, locale,
        timezoneId: 'Europe/Istanbul', geolocation: ANKARA, permissions: ['geolocation'] });
      const page = await ctx.newPage();
      await page.goto('/');
      await expect(page.getByTestId('best-card')).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(3500);
      await page.screenshot({ path: `${OUT}/home-${lang}-${s.n}.png` });
      await ctx.close();
    }
  });
}
