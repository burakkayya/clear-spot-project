import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serveFixtures } from './fixtures';

const OUT = resolve(__dirname, '../dist/app/browser');
const read = (p: string) => readFileSync(resolve(OUT, p, 'index.html'), 'utf-8');

test('city pages are prerendered in every language with real content', () => {
  const tr = read('tr/ankara');
  expect(tr).toContain("Ankara'da güneşli yerler");
  expect(tr).toMatch(/<ol[^>]*class="rank"[^>]*>[\s\S]*?<li/); // real ranked places, rendered at build time
  expect(tr).toMatch(/<link rel="canonical" href="https:\/\/clearspot\.example\/tr\/ankara\/?"/);
  for (const l of ['en', 'tr', 'ru', 'de', 'ar', 'fr', 'es', 'it', 'zh-Hans']) expect(tr).toContain(`hreflang="${l}"`);
  expect(read('en/ankara')).toContain('Sunny spots in Ankara');
  expect(read('ar/ankara')).toMatch(/<html[^>]+dir="rtl"/);
});

test('cove and climate pages exist for the coast', () => {
  const coves = read('tr/fethiye/koylar');
  expect(coves).toContain("Fethiye'de bugün en berrak koylar");
  expect(coves).toMatch(/<ol[^>]*class="rank"[^>]*>[\s\S]*?<li/);
  expect(existsSync(resolve(OUT, 'tr/iklim/fethiye/index.html'))).toBe(true);
});

test('sitemap lists language alternates', () => {
  const xml = readFileSync(resolve(OUT, 'sitemap.xml'), 'utf-8');
  expect(xml).toContain('<loc>https://clearspot.example/tr/ankara</loc>');
  expect((xml.match(/xhtml:link/g) ?? []).length).toBeGreaterThan(9);
});

test('a site page links into the app and refreshes on the client', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:20:00Z'));
  await serveFixtures(page);
  await page.goto('/tr/ankara');
  await expect(page.getByText(/Güncelleme: 14 Ara.* 12:00/)).toBeVisible(); // today's fixture data, with its date, replaces the build-time rows
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Ankara'da güneşli yerler");
  await expect(page.getByRole('link', { name: 'Haritada aç' })).toBeVisible();
});

test('city pages follow the data: towns in processed tiles appear, others wait', () => {
  expect(existsSync(resolve(OUT, 'tr/kusadasi/index.html'))).toBe(true); // t37_27 has places
  expect(existsSync(resolve(OUT, 'en/didim/koylar/index.html'))).toBe(true); // and sea forecasts
  expect(existsSync(resolve(OUT, 'tr/istanbul/index.html'))).toBe(false); // t41_28 not processed yet
  expect(readFileSync(resolve(OUT, 'tr/index.html'), 'utf-8')).toContain('Kuşadası');
});

test('the prerendered city headline does not promise "today"', () => {
  const html = readFileSync(resolve(OUT, 'tr/ankara/index.html'), 'utf-8');
  expect(html.match(/<h1[^>]*>([^<]*)</)![1]).not.toContain('bugün');
});
