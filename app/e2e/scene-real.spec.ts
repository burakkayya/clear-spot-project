import { expect, test } from '@playwright/test';

// Review captures against the real local data server (run the pipeline first). Not part of CI.
test.describe.configure({ mode: 'serial', timeout: 150_000 });
test.use({ locale: 'tr-TR', timezoneId: 'Europe/Istanbul', viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });

for (const p of [{ id: 'osm-r17968848', file: 'scene-real-belcekiz' }, { id: 'osm-r18796941', file: 'scene-real-oludeniz' }]) {
  test(`real data scene ${p.id}`, async ({ page }) => {
    await page.goto(`/place/${p.id}`);
    await expect(page.locator('cs-scene .frame.ready')).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(3000);
    await page.locator('cs-scene .frame').screenshot({ path: `../artifacts/review/${p.file}.png` });
    await page.screenshot({ path: `../artifacts/review/${p.file}-page.png`, fullPage: true });
  });
}
