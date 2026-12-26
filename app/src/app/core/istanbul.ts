/** Calendar dates in Turkey (UTC+3, no DST). */
export const istanbulDate = (d = new Date()) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
/** "2026-12-27T12:40", the wall clock in Turkey: readable inside a shared link. */
export const istanbulStamp = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 16);
export function parseStamp(s: string | undefined | null): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const d = new Date(`${s}:00+03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}
export const istanbulYesterday = (d = new Date()) => istanbulDate(new Date(d.getTime() - 86_400_000));
