import { expect, test } from '@playwright/test';
import { serveFixtures } from './fixtures';

const CASES = [
  { locale: 'de-DE', lang: 'de', dir: 'ltr', go: 'Los' },
  { locale: 'ru-RU', lang: 'ru', dir: 'ltr', go: 'Поехали' },
  { locale: 'ar-EG', lang: 'ar', dir: 'rtl', go: 'انطلق' },
  { locale: 'zh-TW', lang: 'zh-Hans', dir: 'ltr', go: '出发' },
  { locale: 'pt-BR', lang: 'en', dir: 'ltr', go: 'Go' },
  { locale: 'fr-FR', lang: 'fr', dir: 'ltr', go: 'Y aller' },
  { locale: 'es-ES', lang: 'es', dir: 'ltr', go: 'Ir' },
  { locale: 'it-IT', lang: 'it', dir: 'ltr', go: 'Vai' },
  { locale: 'tr-TR', lang: 'tr', dir: 'ltr', go: 'Git' },
];

for (const c of CASES) {
  test.describe(c.locale, () => {
    test.use({ locale: c.locale, geolocation: { latitude: 39.93, longitude: 32.85 }, permissions: ['geolocation'], timezoneId: 'Europe/Istanbul' });
    test(`speaks ${c.lang} with no overflow`, async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
      await serveFixtures(page);
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', c.lang);
      await expect(page.locator('html')).toHaveAttribute('dir', c.dir);
      const card = page.getByTestId('best-card');
      await expect(card.getByRole('link', { name: c.go, exact: true })).toBeVisible();
      for (const sel of ['[data-testid=best-card]', '.sheet', 'cs-mode-switch', '.alts']) {
        const over = await page.locator(sel).first().evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(over, `${sel} overflows`).toBeLessThanOrEqual(1);
      }
    });
  });
}
