import { expect, test } from '@playwright/test';
import { liveData, recommend, TravelTable } from '../../packages/engine/src';
import { fixture, serveFixtures } from './fixtures';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const USER = { latitude: 39.93, longitude: 32.85 };
test.use({ geolocation: USER, permissions: ['geolocation'], locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });

test('map-first home shows the engine’s best place with a Go link', async ({ page }) => {
  const now = new Date('2026-12-14T09:20:00Z');
  await page.clock.setFixedTime(now);
  await serveFixtures(page);
  const expected = recommend({
    mode: 'sun', user: { lat: USER.latitude, lon: USER.longitude }, now, spots: fixture('spots.t39_32.json').spots,
    live: liveData([fixture('live.t39_32.json'), fixture('live.t39_33.json')]),
    travel: [new TravelTable(fixture('travel.t39_32.json'), new Uint8Array(readFileSync(resolve(__dirname, '../../contracts/fixtures/travel.t39_32.bin'))))],
  })[0];
  await page.goto('/');
  await expect(page.locator('cs-map canvas')).toBeVisible();
  const card = page.getByTestId('best-card');
  await expect(card).toContainText(expected.spot.name.default);
  const mid = Math.round((expected.travelMin[0] + expected.travelMin[1]) / 2);
  await expect(card.getByRole('heading', { level: 1 })).toHaveText(`Güneş ${mid} dk uzakta`); // headline talks about the place in the card
  const go = card.getByRole('link', { name: 'Git' });
  await expect(go).toHaveAttribute('href', new RegExp(`${expected.spot.lat},${expected.spot.lon}`));
  await expect(page.getByText('Bilgiler tahminidir')).toBeVisible();
  await expect(page.getByTestId('stale-banner')).toHaveCount(0);
});

test('old data is shown with its time, not hidden', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T11:30:00Z'));
  await serveFixtures(page);
  await page.goto('/');
  await expect(page.getByTestId('stale-banner')).toContainText('12:00');
  await expect(page.getByTestId('best-card')).toBeVisible();
});
