/** Times are always shown in Europe/Istanbul for places in Turkey. */
export const TZ = 'Europe/Istanbul';
const LOCALES: Record<string, string> = { 'zh-Hans': 'zh-Hans-CN', ar: 'ar' };

export function formatLocal(date: Date, locale: string): string {
  // the phone's background runner has no Intl; Turkey keeps UTC+3 all year
  if (typeof Intl === 'undefined') return new Date(date.getTime() + 3 * 3_600_000).toISOString().slice(11, 16);
  return new Intl.DateTimeFormat(LOCALES[locale] ?? locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ }).format(date);
}

export function roundTo15(date: Date, dir: 'down' | 'up'): Date {
  const q = 15 * 60_000;
  const t = date.getTime();
  return new Date(dir === 'down' ? Math.floor(t / q) * q : Math.ceil(t / q) * q);
}

/** UTC milliseconds of the midnight that starts the Istanbul day containing `d`. */
export const istanbulMidnight = (d: Date) => Math.floor((d.getTime() + 3 * 3_600_000) / 86_400_000) * 86_400_000 - 3 * 3_600_000;

/** Minutes since local (Istanbul) midnight. */
export const istanbulMinutes = (date: Date) => {
  const local = new Date(date.getTime() + 3 * 3_600_000);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
};
