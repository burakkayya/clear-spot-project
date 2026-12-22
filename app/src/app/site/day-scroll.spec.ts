import { sunPosition } from '@clearspot/engine';
import { momentAt } from './day-scroll';

const el = (p: number) => sunPosition(momentAt(p), 36.5495, 29.1145).elevation;

describe('landing day', () => {
  it('only ever moves forward', () => {
    for (let p = 0; p < 7; p += 0.05) expect(momentAt(p + 0.05).getTime()).toBeGreaterThanOrEqual(momentAt(p).getTime());
  });
  it('is a low morning at the top, noon at shade, night at the night part and a new morning at the end', () => {
    expect(el(0)).toBeGreaterThan(5); expect(el(0)).toBeLessThan(25);
    expect(el(2)).toBeGreaterThan(70);
    expect(el(5)).toBeLessThan(-12);
    expect(el(7)).toBeGreaterThan(0);
  });
  it('stays inside the day for any position', () => { expect(momentAt(-3)).toEqual(momentAt(0)); expect(momentAt(99)).toEqual(momentAt(7)); });
});
