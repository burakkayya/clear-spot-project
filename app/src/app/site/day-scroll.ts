/** The landing page's day: hours (Turkey time, 21 June) at each part of the page; the last is the next morning. */
const HOURS = [7.2, 9.5, 13, 16.2, 19.3, 22.6, 26, 30.4];
const MIDNIGHT = Date.parse('2026-06-20T21:00:00Z');

/** Moment for a reading position (part index + fraction), in 2-minute steps so the page repaints only when the sun really moves. */
export function momentAt(p: number): Date {
  const x = Math.max(0, Math.min(HOURS.length - 1, p)), i = Math.min(HOURS.length - 2, Math.floor(x));
  // rest at the part's own hour, then travel to the next
  const f = Math.max(0, (x - i - 0.62) / 0.38), h = HOURS[i] + (HOURS[i + 1] - HOURS[i]) * f * f * (3 - 2 * f);
  return new Date(MIDNIGHT + Math.round(h * 30) * 120_000);
}
