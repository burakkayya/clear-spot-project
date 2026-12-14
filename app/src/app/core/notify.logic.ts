/** Pure notification decisions (no Capacitor): at most one per place per Istanbul day, only on change. */
import { shouldNotify, type LiveData } from '@clearspot/engine';
import { istanbulDate } from './istanbul';

export type PlanStage = 'trend' | 'prob' | 'blocks' | 'morning';
export interface PlaceState { id: string; name: string; state: string; params?: Record<string, string | number> }
export type Memory = Record<string, { state: string; sentAt: string | null }>;
export interface Note { id: string; key: string; params: Record<string, string | number> }

/** 4–7 days ahead: trend · 2–3: probability · 1: hour blocks · same day: the morning pick. */
export function planStage(planDate: string, now: Date): PlanStage | null {
  const days = Math.round((Date.parse(`${planDate}T00:00:00Z`) - Date.parse(`${istanbulDate(now)}T00:00:00Z`)) / 86_400_000);
  if (days < 0 || days > 7) return null;
  if (days === 0) return 'morning';
  if (days === 1) return 'blocks';
  return days <= 3 ? 'prob' : 'trend';
}

export function decide(places: PlaceState[], memory: Memory, now: Date): { notes: Note[]; memory: Memory } {
  const next: Memory = { ...memory };
  const notes: Note[] = [];
  for (const p of places) {
    const prev = memory[p.id];
    const lastSent = prev?.sentAt ? new Date(prev.sentAt) : null;
    if (shouldNotify(p.id, prev?.state ?? null, p.state, lastSent, now)) {
      notes.push({ id: p.id, key: `notify.${p.state}`, params: { name: p.name, ...(p.params ?? {}) } });
      next[p.id] = { state: p.state, sentAt: now.toISOString() };
    } else if (!prev) {
      next[p.id] = { state: p.state, sentAt: null };
    } // otherwise keep the last *notified* state, so a change held back today is told tomorrow
  }
  return { notes, memory: next };
}

/** Steady rain (≥ 1 mm/h) anywhere in the next two hours from `now`. */
export function rainSoon(live: Pick<LiveData, 'validFrom' | 'stepMinutes' | 'steps' | 'precipRate'>, lat: number, lon: number, now: Date): boolean {
  const from = Math.max(0, Math.round((now.getTime() - live.validFrom.getTime()) / (live.stepMinutes * 60_000)));
  const to = Math.min(live.steps - 1, from + Math.round(120 / live.stepMinutes));
  for (let k = from; k <= to; k++) if (live.precipRate.sample(lat, lon, k) >= 10) return true;
  return false;
}
