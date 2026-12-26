/**
 * When to go out near the places where someone spends the day. No Angular, no Capacitor: the app, the background check, the
 * morning message and the widget all ask here, so they can never disagree.
 */
import {
  bestOuting, dayData, istanbulMidnight, liveData, tileId, TravelTable,
  type IndexFile, type LiveTile, type ModelTile, type Outing, type SpotsTile, type TravelHeader,
} from '@clearspot/engine';
import { istanbulDate } from './istanbul';

export type AnchorRole = 'home' | 'work' | 'here';
export interface Anchor { role: AnchorRole; name: string; lat: number; lon: number }
export interface Files { json<T>(path: string): Promise<T>; bytes?(path: string): Promise<Uint8Array> }
export interface DayPick extends Outing { anchor: Anchor; day: 'today' | 'tomorrow'; /** Istanbul calendar date. */ date: string }

const DAY = 86_400_000;
/** Lunch at work, in minutes since midnight. */
const LUNCH: [number, number] = [11.5 * 60, 14.5 * 60];

/** Tiles within `d` degrees of a point. */
export function tilesAround(lat: number, lon: number, d: number): string[] {
  const at = [0, -d, d];
  return [...new Set(at.flatMap((a) => at.map((b) => tileId(lat + a, lon + b))))];
}
export function isWeekday(date: string): boolean {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay();
  return d > 0 && d < 6;
}

const settle = async <T>(ps: Promise<T>[]) => (await Promise.allSettled(ps)).flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));

/** Today's and tomorrow's best outing for each place: on foot when the sun is that close, else by car. Nobody is sent to work at the weekend. */
export async function planDays(files: Files, anchors: Anchor[], now: Date): Promise<DayPick[]> {
  if (!anchors.length) return [];
  const idx = await files.json<IndexFile>('v1/index.json');
  const load = async (tiles: string[]) => {
    const have = (k: 'live' | 'model' | 'static') => tiles.filter((t) => idx.tiles[t]?.[k]);
    const [lives, models, spots] = await Promise.all([
      settle(have('live').map((t) => files.json<LiveTile>(`v1/live/${t}.json.gz`))),
      settle(have('model').map((t) => files.json<ModelTile>(`v1/model/${t}.json.gz`))),
      settle(have('static').map((t) => files.json<SpotsTile>(`v1/static/${t}/spots.json.gz`))),
    ]);
    return { live: lives.length ? liveData(lives) : null, day: dayData(models), spots: spots.flatMap((s) => s.spots) };
  };
  const out: DayPick[] = [];
  for (const anchor of anchors) {
    const { lat, lon } = anchor;
    const near = await load(tilesAround(lat, lon, 0.02));
    let far: Awaited<ReturnType<typeof load>> | null = null, travel: TravelTable[] = [];
    for (const day of ['today', 'tomorrow'] as const) {
      const date = istanbulDate(new Date(now.getTime() + (day === 'tomorrow' ? DAY : 0)));
      if (anchor.role === 'work' && !isWeekday(date)) continue;
      const ask = { at: { lat, lon }, now, date: day, prefer: anchor.role === 'work' ? LUNCH : undefined };
      let best = near.day ? bestOuting({ ...ask, ...near, day: near.day, reach: 'walk' }) : null;
      if (!best) {
        if (!far) {
          far = await load(tilesAround(lat, lon, 0.5));
          const t = tileId(lat, lon);
          if (files.bytes && idx.tiles[t]?.travel) {
            travel = await Promise.all([files.json<TravelHeader>(`v1/travel/${t}.json`), files.bytes(`v1/travel/${t}.bin.gz`)]).then(([h, b]) => [new TravelTable(h, b)], () => []);
          }
        }
        best = far.day ? bestOuting({ ...ask, ...far, day: far.day, travel, reach: 'car' }) : null;
      }
      if (best) out.push({ ...best, anchor, day, date });
    }
  }
  return out;
}

/** What to show for one place: today's chance while it lasts, then tomorrow's. */
export function nextPick(picks: DayPick[], role: AnchorRole): DayPick | null {
  const own = picks.filter((p) => p.anchor.role === role);
  return own.find((p) => p.day === 'today') ?? own[0] ?? null;
}

/** The one pick of a day worth telling: something on foot, at work on weekdays and at home otherwise; else the nearest sun by car. */
export function mainPick(picks: DayPick[], date: string): DayPick | null {
  const order: AnchorRole[] = isWeekday(date) ? ['work', 'home', 'here'] : ['home', 'here', 'work'];
  const own = picks.filter((p) => p.date === date).sort((a, b) => order.indexOf(a.anchor.role) - order.indexOf(b.anchor.role));
  return own.find((p) => p.reach === 'walk') ?? own.sort((a, b) => a.minutes - b.minutes)[0] ?? null;
}

/** The next time the clock in Istanbul shows "HH:MM". */
export function nextAt(clock: string, now: Date): Date {
  const [h, m] = clock.split(':').map(Number);
  const t = istanbulMidnight(now) + (h * 60 + m) * 60_000;
  return new Date(t > now.getTime() ? t : t + DAY);
}

/** A spot's name in the reader's language. */
export function spotName(names: { default: string }, lang: string): string {
  return (names as Record<string, string | undefined>)[lang === 'zh-Hans' ? 'zh' : lang] ?? names.default;
}
