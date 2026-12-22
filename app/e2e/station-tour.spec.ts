import { expect, test, type Page } from '@playwright/test';

// Detailed delivery video, Turkish only: every map view centred on Ankara İstanbul Yolu metro (M3), the 3D model built around the station.
// Needs real local data (pipeline + `docker compose up -d data api`). Not part of CI.
test.describe.configure({ mode: 'serial', timeout: 600_000 });
const OUT = `../artifacts/web/${process.env['TOUR_TAG'] ?? 'station'}`;
const STATION = { latitude: 39.97964, longitude: 32.66277 };
const POINT = `/point?lat=${STATION.latitude}&lon=${STATION.longitude}&name=${encodeURIComponent('İstanbul Yolu Metro İstasyonu')}`;
const ready = (page: Page) => expect(page.locator('section.sheet[aria-busy="false"] h1').first()).toBeVisible({ timeout: 90_000 });

async function orbit(page: Page, steps: number, dx: number, dy = 0): Promise<void> {
  const box = (await page.locator('cs-scene canvas').first().boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= steps; i++) { await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps); await page.waitForTimeout(40); }
  await page.mouse.up();
}

for (const v of [{ name: 'mobile', viewport: { width: 412, height: 915 }, scale: 2, mobile: true }, { name: 'desktop', viewport: { width: 1440, height: 900 }, scale: 1, mobile: false }]) {
  test(`İstanbul Yolu detailed tour, ${v.name} (video)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: v.viewport, deviceScaleFactor: v.scale, isMobile: v.mobile, hasTouch: v.mobile, locale: 'tr-TR',
      timezoneId: 'Europe/Istanbul', geolocation: STATION, permissions: ['geolocation'], recordVideo: { dir: `${OUT}/video-${v.name}`, size: v.viewport } });
    const page = await ctx.newPage();
    const shot = (n: string) => page.screenshot({ path: `${OUT}/${n}-${v.name}.png` });
    await page.goto('/'); await ready(page); await page.waitForTimeout(5000);
    await shot('01-home');
    let i = 2;
    for (const mode of ['Güneş', 'Gölge', 'Deniz', 'Rüzgar', 'Gece']) {
      await page.getByRole('radio', { name: mode }).click(); await page.waitForTimeout(4500);
      await shot(`0${i++}-mode-${mode}`);
    }
    await page.getByRole('radio', { name: 'Güneş' }).click(); await page.waitForTimeout(2000);
    // 3D model around the station itself
    await page.goto(POINT);
    await expect(page.locator('cs-scene .frame.ready')).toBeVisible({ timeout: 150_000 });
    await page.waitForTimeout(6000); await shot('07-station-3d');
    await orbit(page, 40, v.mobile ? 160 : 320); await page.waitForTimeout(3500); await shot('08-station-3d-orbit');
    await orbit(page, 40, v.mobile ? -320 : -640, -40); await page.waitForTimeout(3500); await shot('09-station-3d-orbit2');
    const canvas = page.locator('cs-scene canvas').first(); const b = (await canvas.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(250); }
    await page.waitForTimeout(3000); await shot('10-station-3d-zoom');
    for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(250); }
    await page.waitForTimeout(2000);
    await page.mouse.move(v.viewport.width / 2, v.viewport.height - 80);
    for (let k = 0; k < 4; k++) { await page.mouse.wheel(0, 350); await page.waitForTimeout(900); }
    await page.waitForTimeout(1500); await shot('11-station-forecast');
    // back to the map, still centred on the station
    await page.goto('/'); await ready(page); await page.waitForTimeout(4000);
    await page.getByRole('radio', { name: 'Gölge' }).click(); await page.waitForTimeout(3500);
    await page.getByRole('radio', { name: 'Güneş' }).click(); await page.waitForTimeout(3500);
    await shot('12-home-end');
    await ctx.close();
  });
}
