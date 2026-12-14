import { dayLabel, upcomingDays } from './days';

const t = (k: string) => ({ 'day.today': 'Today', 'day.tomorrow': 'Tomorrow' })[k] ?? k;

describe('day labels follow the Istanbul calendar, not the run date', () => {
  it('names today, tomorrow and later days', () => {
    const morning = new Date('2026-12-14T06:00:00Z'); // 09:00 Istanbul, before the 00Z run is out
    expect(dayLabel('2026-12-14', morning, 'en', t)).toBe('Today');
    expect(dayLabel('2026-12-15', morning, 'en', t)).toBe('Tomorrow');
    expect(dayLabel('2026-12-16', morning, 'en', t)).toBe('Wednesday');
  });
  it('drops days that are over', () => {
    const lateNight = new Date('2026-12-14T21:30:00Z'); // 00:30 on the 15th in Istanbul
    expect(upcomingDays(['2026-12-14', '2026-12-15', '2026-12-16'], lateNight)).toEqual([1, 2]);
  });
});
