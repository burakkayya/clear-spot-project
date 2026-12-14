import { climateMonths, summerFlex } from './climate-model';

describe('climate months', () => {
  it('keeps a month without data as a gap, not as 0 % sun', () => {
    const months = Array.from({ length: 12 }, (_, k) => ({ sunnyHoursFrac: k === 0 ? null : 0.5, waveCalmFrac: 0.7 }));
    const out = climateMonths({ months } as any, true, 'tr-TR');
    expect(out[0].sun).toBeNull();
    expect(out[1]).toEqual(expect.objectContaining({ sun: 50, calm: 70 }));
  });
  it('averages summer flexibility over the months that have data', () => {
    expect(summerFlex([0, 0, 0, 0, 0, 0.8, null, 0.6, null, 0, 0, 0])).toBe(70);
    expect(summerFlex(new Array(12).fill(null))).toBeNull();
  });
});
