import { contrast, INK, skyFor, starShare, sunDay, sunOnScreen } from './sky';

const ANKARA = { lat: 39.93, lon: 32.85 };

describe('living sky', () => {
  it('keeps every text ink readable (WCAG AA) on every sky, clear to overcast, night to noon', () => {
    for (let e = -30; e <= 75; e += 0.5) for (const cloud of [0, 0.3, 0.7, 1]) {
      const s = skyFor(e, cloud);
      const inks = INK[s.dark ? 'dark' : 'light'];
      for (const stop of s.stops) for (const ink of inks) expect(contrast(ink, stop), `${e}° cloud ${cloud} ${ink} on ${stop}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('turns dark exactly when the sun has set, and fills with stars only on clear deep night', () => {
    expect(skyFor(-0.8, 0).dark).toBe(false);
    expect(skyFor(-0.9, 0).dark).toBe(true);
    expect(skyFor(-2, 0).stars).toBeLessThan(0.2);
    expect(skyFor(-20, 0).stars).toBe(1);
    expect(skyFor(-20, 1).stars).toBe(0);
  });
  it('keeps only a few stars over a bright city or under a full moon, however clear the sky', () => {
    const moonless = new Date('2026-12-09T20:00:00Z'), full = new Date('2026-12-23T21:00:00Z');
    expect(starShare(moonless, ANKARA, 21.9)).toBeGreaterThan(0.95);
    expect(starShare(moonless, ANKARA, 17.4)).toBeLessThan(0.3);
    expect(starShare(full, ANKARA, 21.9)).toBeLessThan(0.6);
    expect(starShare(moonless, ANKARA, null)).toBe(1); // unknown: the sky as before
    expect(skyFor(-20, 0, 0.25).stars).toBeCloseTo(0.25);
  });
  it('finds sunrise and sunset of the Istanbul day', () => {
    const d = sunDay(new Date('2026-12-14T09:00:00Z'), ANKARA.lat, ANKARA.lon);
    expect(Math.abs(d.rise.getTime() - Date.parse('2026-12-14T05:01:00Z'))).toBeLessThan(6 * 60_000); // ≈ 08:01 Istanbul
    expect(d.set.toISOString().slice(0, 13)).toBe('2026-12-14T14');  // ≈ 17:25
    expect(d.next.getTime()).toBeGreaterThan(d.set.getTime());
  });
  it('moves the sun from the left at sunrise to the right at sunset, highest at noon', () => {
    const at = (h: number) => sunOnScreen(new Date(`2026-06-21T${String(h).padStart(2, '0')}:00:00Z`), ANKARA);
    expect(at(4).x).toBeLessThan(at(10).x);
    expect(at(10).x).toBeLessThan(at(16).x);
    expect(at(10).y).toBeLessThan(at(4).y);
  });
});
