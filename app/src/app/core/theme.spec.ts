import { themeFor } from './theme.service';

describe('theme by daylight', () => {
  it('is light between sunrise and sunset at the place, dark otherwise', () => {
    const ankara = { lat: 39.93, lon: 32.85 };
    expect(themeFor(new Date('2026-12-14T09:00:00Z'), ankara)).toBe('light'); // 12:00
    expect(themeFor(new Date('2026-12-14T14:35:00Z'), ankara)).toBe('dark');  // 17:35, after sunset
    expect(themeFor(new Date('2026-12-14T03:30:00Z'), ankara)).toBe('dark');  // 06:30, before sunrise
    expect(themeFor(new Date('2026-12-14T05:30:00Z'), ankara)).toBe('light'); // 08:30
  });
});
