const istanbulDay = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);

/** Notify only when the state changed and nothing was sent for this place today (Istanbul calendar). */
export function shouldNotify(_placeId: string, prevState: string | null, nextState: string, lastSentAt: Date | null, now: Date): boolean {
  if (prevState === nextState) return false;
  return !lastSentAt || istanbulDay(lastSentAt) !== istanbulDay(now);
}
