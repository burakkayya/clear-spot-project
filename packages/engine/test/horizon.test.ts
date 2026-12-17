import { horizonFromSampler, sunVisible } from '../src/horizon';

test('sun hidden behind a hill', () => {
  const h = new Array(72).fill(1);
  h[36] = 20; // south (180-185°)
  expect(sunVisible(h, 15, 181)).toBe(false);
  expect(sunVisible(h, 15, 120)).toBe(true);
  expect(sunVisible(h, -1, 120)).toBe(false);
});
test('horizon from a height sampler sees a hill to the east', () => {
  // 500 m cone 2 km east of the point
  const heightAt = (lat: number, lon: number) => {
    const dx = (lon - 32.0236) * 85_300, dy = (lat - 39.0) * 111_000;
    return Math.max(0, 500 - Math.hypot(dx, dy) * 0.5);
  };
  const h = horizonFromSampler(heightAt, 39.0, 32.0);
  // bin 18 looks along 92.5°, ~90 m off the 500 m summit at 2 km: atan(452/2013) ≈ 12.6°
  expect(Math.abs(h[18] - 12.6)).toBeLessThanOrEqual(1);
  expect(h[54]).toBeLessThan(2);
});
