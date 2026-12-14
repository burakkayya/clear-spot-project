// Design captures of the 3D scene with forecast effects (not assertions).
import { test } from '@playwright/test';
import { LIVE_PATHS, liveWith, serveFixtures } from './fixtures';
test.use({ geolocation: { latitude: 39.93, longitude: 32.85 }, permissions: ['geolocation'], locale: 'tr-TR', timezoneId: 'Europe/Istanbul', viewport: { width: 412, height: 915 } });
for (const [name, o] of [['partly', { sun: 60, t2m: 8, wind: 7, windFrom: 200 }], ['clear', { sun: 100, t2m: 12, wind: 3 }]] as const) {
  test(`scene look ${name}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
    await serveFixtures(page, { [LIVE_PATHS.a]: liveWith('live.t39_32.json', o), [LIVE_PATHS.b]: liveWith('live.t39_33.json', o) });
    await page.goto('/place/osm-n1002');
    await page.locator('cs-scene .frame.ready').waitFor({ timeout: 150_000 });
    await page.waitForTimeout(3000);
    await page.locator('cs-scene .frame').screenshot({ path: `../artifacts/review/scene-look-${name}.png` });
  });
}
