/**
 * The one morning message and the widget's text, made by the background check from the same plan the app shows. Pure: no
 * Capacitor, no runner globals.
 */
import { formatLocal, skyEvents, type SkyEvent } from '@clearspot/engine';
import { mainPick, nextAt, planDays, spotName, type Anchor, type DayPick, type Files } from './day-plan';
import { istanbulDate } from './istanbul';
import type { OutNote, Texts } from './notify.core';
import { eventName } from './sky-events';

export const MORNING_ID = 8301;
/** Parks the alarm where it never rings: the runner can replace a scheduled message, not cancel it. */
export const NEVER = new Date('2099-01-01T00:00:00Z');

export interface MorningNote extends OutNote { at: Date }

const span = (p: DayPick, tx: Texts) => tx.range(formatLocal(p.from, tx.locale), formatLocal(p.to, tx.locale));

/** What the sky does on the day of the message, if anything. */
function tonight(events: SkyEvent[], at: Date): SkyEvent | null {
  // the night belongs to the evening it starts in: a shower peaking at 03:00 is told the morning before
  const evening = (e: SkyEvent) => istanbulDate(new Date(e.from.getTime() - (e.kind === 'eclipse' ? 0 : 12 * 3_600_000)));
  const own = events.filter((e) => e.from > at && evening(e) === istanbulDate(at));
  return own.find((e) => e.kind === 'eclipse') ?? own.find((e) => e.kind === 'shower') ?? null;
}

/** The message for the next "HH:MM", or a silent one (parked) when there is nothing good to say. */
export async function morningNote(files: Files, anchors: Anchor[], clock: string, now: Date, tx: Texts, lang: string): Promise<MorningNote> {
  const at = nextAt(clock, now), date = istanbulDate(at);
  const pick = mainPick(await planDays(files, anchors, at), date), home = anchors[0];
  const event = home ? tonight(skyEvents(at, home.lat, home.lon, { days: 2 }), at) : null;
  const sky = event ? tx.t(event.kind === 'eclipse' ? 'morning.event' : 'morning.tonight', { event: tx.t(eventName(event)) }) : '';
  if (!pick && !event) return { id: MORNING_ID, title: '', body: '', at: NEVER };
  if (!pick) return { id: MORNING_ID, title: 'ClearSpot', body: sky, at };
  return {
    id: MORNING_ID, at, title: tx.t('morning.title', { span: span(pick, tx) }),
    body: [tx.t(pick.reach === 'walk' ? 'morning.walk' : 'morning.car', { place: spotName(pick.spot.name, lang), min: pick.minutes }), sky].filter(Boolean).join(' '),
  };
}

/** One entry per day; the widget shows the first that is not over and names its day itself, so it turns the page at midnight. */
export interface WidgetData { v: 2; today: string; tomorrow: string; empty: string; items: { date: string; to: number; span: string; line: string }[] }

export function widgetData(picks: DayPick[], tx: Texts, lang: string): WidgetData {
  const dates = [...new Set(picks.map((p) => p.date))].sort();
  return {
    v: 2, today: tx.t('day.today'), tomorrow: tx.t('day.tomorrow'), empty: tx.t('widget.stale'),
    items: dates.map((d) => mainPick(picks, d)!).map((p) => ({ date: p.date, to: p.to.getTime(), span: span(p, tx), line: `${spotName(p.spot.name, lang)} · ${tx.t(`day.${p.reach}`, { min: p.minutes })}` })),
  };
}
