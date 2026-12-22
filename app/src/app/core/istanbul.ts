/** Calendar dates in Turkey (UTC+3, no DST). */
export const istanbulDate = (d = new Date()) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
export const istanbulYesterday = (d = new Date()) => istanbulDate(new Date(d.getTime() - 86_400_000));
