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

// The rest of the app and the site, at phone and desktop size
const NOON = '2026-12-14T09:20:00Z';
const open = async (browser: import('@playwright/test').Browser, wide: boolean, clock: string, lang = 'tr-TR') => {
  const ctx = await browser.newContext({ viewport: wide ? { width: 1440, height: 900 } : { width: 390, height: 844 }, locale: lang, geolocation: { latitude: 39.93, longitude: 32.85 },
    permissions: ['geolocation'], timezoneId: 'Europe/Istanbul', deviceScaleFactor: 1, isMobile: !wide, hasTouch: !wide });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(clock));
  await serveFixtures(page);
  return page;
};
for (const wide of [false, true]) {
  const size = wide ? 'desktop' : 'mobile';
  test(`place ${size}`, async ({ browser }) => {
    const page = await open(browser, wide, NOON);
    await page.goto('/point?lat=39.97964&lon=32.66277&name=İstanbul Yolu metro');
    await page.locator('cs-scene .frame.ready').waitFor({ timeout: 40_000 });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `../artifacts/review/place-${size}.png` });
    await page.locator('cs-sun-arc input').evaluate((el: HTMLInputElement) => { el.value = '960'; el.dispatchEvent(new Event('input')); });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `../artifacts/review/place-dusk-${size}.png` });
    if (!wide) await page.screenshot({ path: `../artifacts/review/place-full-${size}.png`, fullPage: true });
  });
  test(`landing ${size}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await open(browser, wide, NOON);
    await page.goto('/tr');
    await page.locator('cs-scene .frame.ready').waitFor({ timeout: 40_000 });
    await page.waitForTimeout(3000);
    const parts = page.locator('.part, .how, .towns, .end');
    for (let i = 0; i < (await parts.count()); i++) {
      await parts.nth(i).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY));
      await page.waitForTimeout(900);
      await page.screenshot({ path: `../artifacts/review/landing-${size}-${i}.png` });
    }
  });
  test(`plain pages ${size}`, async ({ browser }) => {
    const page = await open(browser, wide, NOON);
    for (const [name, url] of [['search', '/search'], ['saved', '/saved'], ['settings', '/settings'], ['city', '/tr/ankara'], ['climate', '/tr/iklim/fethiye'], ['sources', '/sources']]) {
      await page.goto(url);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `../artifacts/review/${name}-${size}.png` });
    }
  });
}
