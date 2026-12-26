import { skyEvents } from '@clearspot/engine';
import { eventLines, eventName, eventWhen, nearEvent } from './sky-events';

const tx = { locale: 'tr', t: (k: string, p: Record<string, string | number> = {}) => `${k}${Object.values(p).map((v) => ` ${v}`).join('')}`, range: (a: string | number, b: string | number) => `${a}–${b}` };
const ANKARA = [39.92, 32.85] as const;

describe('sky events in words', () => {
  it('mentions the Perseids five days ahead, not two weeks', () => {
    const at = (d: string) => { const now = new Date(d); return nearEvent(skyEvents(now, ...ANKARA, { days: 31 }), now); };
    expect(at('2027-08-09T09:00:00Z')?.id).toBe('perseids-2027');
    expect(at('2027-07-26T09:00:00Z')?.kind).toBe('eclipse');
    expect(at('2027-03-24T09:00:00Z')).toBeNull();
  });
  it('tells the eclipse with its share and the glasses', () => {
    const e = skyEvents(new Date('2027-07-20T00:00:00Z'), ...ANKARA, { days: 20 }).find((x) => x.kind === 'eclipse')!;
    expect(eventName(e)).toBe('sky.eclipse');
    expect(eventLines(e, tx)).toEqual(['sky.eclipseLine 12:46 57', 'sky.glasses']);
    expect(eventWhen(e, tx)).toMatch(/^2 Ağustos Pazartesi, \d\d:\d\d–\d\d:\d\d$/);
  });
  it('says what a shower gives without leaving a bright city', () => {
    const e = skyEvents(new Date('2027-08-09T00:00:00Z'), ...ANKARA, { days: 6, cityMag: 18 }).find((x) => x.kind === 'shower')!;
    expect(eventLines(e, tx)[0]).toMatch(/^sky\.rate \d+, sky\.here \d+$/);
  });
});
