import { formatLocal, type SkyEvent } from '@clearspot/engine';
import { longDay } from './days';

export interface SkyTexts { locale: string; t(key: string, p?: Record<string, string | number>): string; range(a: string | number, b: string | number): string }

export const eventName = (e: SkyEvent) => (e.kind === 'shower' ? `sky.${e.shower.id}` : `sky.${e.kind}`);
export const eventWhen = (e: SkyEvent, tx: SkyTexts) =>
  `${longDay(e.from, tx.locale)}, ${tx.range(formatLocal(e.from, tx.locale), formatLocal(e.to, tx.locale))}`;

/** What it will be like there, in one or two short lines. */
export function eventLines(e: SkyEvent, tx: SkyTexts): string[] {
  if (e.kind === 'moonless') return [tx.t('sky.moonlessLine')];
  if (e.kind === 'eclipse') return [tx.t('sky.eclipseLine', { time: formatLocal(e.peak, tx.locale), p: Math.round(e.covered * 100) }), tx.t('sky.glasses')];
  const s = e.shower, rate = tx.t('sky.rate', { n: s.perHour });
  const here = s.perHourHere !== undefined && s.perHourHere < s.perHour * 0.8 ? `, ${tx.t('sky.here', { n: Math.max(1, s.perHourHere) })}` : '';
  return [rate + here, s.moonUp ? tx.t('home.moon', { m: Math.round(s.moonLit * 100) }) : tx.t('home.moonDown')];
}

const DAYS_AHEAD = { shower: 5, moonless: 3, eclipse: 30 } as const, DAY = 86_400_000;
/** The event close enough to mention on the first screen. */
export function nearEvent(events: SkyEvent[], now: Date): SkyEvent | null {
  const rank = { eclipse: 0, shower: 1, moonless: 2 };
  return events.filter((e) => e.to > now && e.from.getTime() - now.getTime() < DAYS_AHEAD[e.kind] * DAY).sort((a, b) => rank[a.kind] - rank[b.kind])[0] ?? null;
}
