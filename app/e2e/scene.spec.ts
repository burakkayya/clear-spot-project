import { expect, test } from '@playwright/test';
import { serveFixtures } from './fixtures';

test.describe.configure({ mode: 'serial', timeout: 150_000 });
test.use({ locale: 'tr-TR', timezoneId: 'Europe/Istanbul', viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });

for (const p of [
  { name: 'Ankara Kalesi', lat: 39.9410, lon: 32.8644, file: 'scene-ankara-kale' },
  { name: 'Ölüdeniz', lat: 36.5495, lon: 29.1145, file: 'scene-oludeniz' },
]) {
  test(`3D scene renders real geometry: ${p.name}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
    await serveFixtures(page);
    await page.goto(`/point?lat=${p.lat}&lon=${p.lon}&name=${encodeURIComponent(p.name)}`);
    await expect(page.locator('cs-scene .frame.ready')).toBeVisible({ timeout: 45_000 });
    const meshes = await page.locator('cs-scene canvas').evaluate((c: any) => {
      let n = 0; c.__cs.scene.traverse((o: any) => { if (o.isMesh) n++; }); return n;
    });
    expect(meshes).toBeGreaterThan(10);
    await page.waitForTimeout(800);
    const png = await page.locator('cs-scene .frame').screenshot({ path: `../artifacts/review/${p.file}.png` });
    expect(png.length).toBeGreaterThan(40_000); // a flat or blank frame compresses far smaller
  });
}
