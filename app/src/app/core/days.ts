import { istanbulDate } from './istanbul';

/** "Today" / "Tomorrow" / weekday for a model date, by the Istanbul calendar (model runs are hours behind the clock). */
export function dayLabel(date: string, now: Date, locale: string, t: (k: string) => string): string {
  if (date === istanbulDate(now)) return t('day.today');
  if (date === istanbulDate(new Date(now.getTime() + 86_400_000))) return t('day.tomorrow');
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'Europe/Istanbul' }).format(new Date(`${date}T12:00:00Z`));
}

/** Indices of dates that are today or later in Istanbul. */
export function upcomingDays(dates: string[], now: Date): number[] {
  const today = istanbulDate(now);
  return dates.flatMap((d, i) => (d >= today ? [i] : []));
}

/** "Friday 13 August", for events days or months away. */
export function longDay(d: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }).format(d);
}

/** Date + time in Istanbul, e.g. "14 Ara 12:00" — for data that may be days old. */
export function formatStamp(d: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Istanbul' }).format(d);
}
