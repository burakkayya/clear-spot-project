import { expect, test } from '@playwright/test';
import { serveFixtures } from './fixtures';

test.use({ viewport: { width: 402, height: 874 }, geolocation: { latitude: 39.93, longitude: 32.85 }, permissions: ['geolocation'], locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route(/localhost:4300\/([^.]*|.*\.(js|css|html))$/, async (route) => { // an iPhone 17 Pro's edges, which this browser cannot imitate itself
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()).replaceAll('env(safe-area-inset-top)', '62px').replaceAll('env(safe-area-inset-bottom)', '34px') });
  });
});

for (const path of ['/place/osm-n1002', '/settings', '/sources', '/legal/terms', '/sky']) {
  test(`nothing shows beside the camera when ${path} is scrolled`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(1500);
    const strip = () => page.screenshot({ clip: { x: 0, y: 0, width: 402, height: 60 } });
    for (const top of [260, 420, 600]) {
      await expect.poll(async () => { // the sky itself may still be settling: compare with the same moment at the top
        await page.evaluate((y) => scrollTo(0, y), top);
        const scrolled = await strip();
        await page.evaluate(() => scrollTo(0, 0));
        return scrolled.equals(await strip());
      }, `scrolled ${top}`).toBe(true);
    }
  });
}

test('the text does not run behind the back button', async ({ page }) => {
  await page.goto('/place/osm-n1002');
  await expect(page.getByTestId('days')).toBeVisible();
  await expect(page.locator('cs-place .lid')).toHaveCSS('opacity', '0');
  await page.evaluate(() => scrollTo(0, 700));
  await expect(page.locator('cs-place .lid')).toHaveCSS('opacity', '1');
});
