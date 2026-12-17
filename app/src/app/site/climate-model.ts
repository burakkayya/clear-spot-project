import type { ClimateTile } from '@clearspot/engine';

export interface Month { label: string; sun: number | null; calm: number | null }

/** Month rows for the climate page; a month without data stays a gap ("—"), never 0 %. */
export function climateMonths(clim: Pick<ClimateTile, 'months'>, coastal: boolean, locale: string): Month[] {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  return clim.months.map((m, k) => ({
    label: fmt.format(new Date(Date.UTC(2026, k, 15))),
    sun: m.sunnyHoursFrac === null ? null : Math.round(m.sunnyHoursFrac * 100),
    calm: coastal && m.waveCalmFrac !== undefined && m.sunnyHoursFrac !== null ? Math.round(m.waveCalmFrac * 100) : null,
  }));
}

/** June–September flexibility in %, averaged over the months that have data. */
export function summerFlex(flex: (number | null)[]): number | null {
  const v = flex.slice(5, 9).filter((x): x is number => x !== null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) : null;
}
