import { test } from '@playwright/test';
import { liveWith, serveFixtures } from './fixtures';

// Design review captures (not assertions). Run: npx playwright test e2e/review.spec.ts
const SIZES = [{ name: 'small', width: 360, height: 780 }, { name: 'mobile', width: 412, height: 915 }, { name: 'desktop', width: 1440, height: 900 }];
test.use({ geolocation: { latitude: 39.93, longitude: 32.85 }, permissions: ['geolocation'], timezoneId: 'Europe/Istanbul' });

for (const lang of ['tr-TR', 'de-DE', 'ar-EG']) {
  for (const s of SIZES) {
    test(`home ${lang} ${s.name}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, locale: lang, geolocation: { latitude: 39.93, longitude: 32.85 },
        permissions: ['geolocation'], timezoneId: 'Europe/Istanbul', deviceScaleFactor: 2, isMobile: s.name !== 'desktop', hasTouch: s.name !== 'desktop' });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
      await serveFixtures(page);
      await page.goto('/');
      await page.getByTestId('best-card').waitFor();
      await page.locator('cs-map [data-map-idle]').waitFor({ timeout: 30_000 });
      await page.screenshot({ path: `../artifacts/review/home-${lang}-${s.name}.png` });
      await ctx.close();
    });
  }
}

test('home tr evening (dark) mobile', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, locale: 'tr-TR', geolocation: { latitude: 39.93, longitude: 32.85 },
    permissions: ['geolocation'], timezoneId: 'Europe/Istanbul', deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-14T15:20:00Z'));
  const o = { sun: 255, clear: 85, at: '2026-12-14T15:00:00Z' };
  await serveFixtures(page, { 'v1/live/t39_32.json.gz': liveWith('live.t39_32.json', o), 'v1/live/t39_33.json.gz': liveWith('live.t39_33.json', o) });
  await page.goto('/');
  await page.getByTestId('best-card').waitFor();
  await page.locator('cs-map [data-map-idle]').waitFor({ timeout: 30_000 });
  await page.screenshot({ path: '../artifacts/review/home-tr-TR-dark-mobile.png' });
  await ctx.close();
});
