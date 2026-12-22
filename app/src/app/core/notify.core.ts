/**
 * Saved-place notifications without Angular or Capacitor: the app (on start/resume) and the Android background runner
 * (about hourly while the app is closed) run this same code, so both decide alike and share one memory.
 */
import {
  decodeU8, formatLocal, GridField, liveData, neighborTiles, roundTo15, seaSummary, stepProbability, sunPosition, tileId,
  type IndexFile, type LiveData, type LiveTile, type ModelTile, type SeaTile, type Spot, type SpotsTile,
} from '@clearspot/engine';
import { decide, planStage, rainSoon, type Memory, type PlaceState } from './notify.logic';

export interface PlaceData { live: LiveData | null; model: ModelTile | null; sea: SeaTile | null; spot: Spot | null }
export interface NotifyPlace { id: string; name: string; lat: number; lon: number }
export interface NotifyPlan { id: string; placeId: string; date: string }
export interface Texts { locale: string; t(key: string, params?: Record<string, string | number>): string; range(a: string | number, b: string | number): string }
export interface OutNote { id: number; title: string; body: string }
export type PlaceLoader = (lat: number, lon: number, spotId?: string) => Promise<PlaceData>;
export type JsonGetter = <T>(path: string) => Promise<T>;

export const NOTIFY_TITLE = 'ClearSpot';

/** Files for one place (its tile and neighbours): `json` fetches a data path (gzip already undone). */
export async function loadPlace(json: JsonGetter, lat: number, lon: number, spotId?: string): Promise<PlaceData> {
  const idx = await json<IndexFile>('v1/index.json');
  const t0 = tileId(lat, lon);
  const tiles = [t0, ...neighborTiles(t0)].filter((t) => idx.tiles[t]?.live);
  const settle = async <T>(ps: Promise<T>[]) => (await Promise.allSettled(ps)).flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const lives = await settle(tiles.map((t) => json<LiveTile>(`v1/live/${t}.json.gz`)));
  const model = idx.tiles[t0]?.model ? await json<ModelTile>(`v1/model/${t0}.json.gz`).catch(() => null) : null;
  const sea = idx.tiles[t0]?.sea ? await json<SeaTile>(`v1/sea/${t0}.json.gz`).catch(() => null) : null;
  let spot: Spot | null = null;
  if (spotId && idx.tiles[t0]?.static) spot = (await json<SpotsTile>(`v1/static/${t0}/spots.json.gz`).catch(() => null))?.spots.find((s) => s.id === spotId) ?? null;
  return { live: lives.length ? liveData(lives) : null, model, sea, spot };
}

export function modelValue(m: ModelTile, field: 'blocks' | 'daily', key: 'sunProb' | 'precipProb', index: number, lat: number, lon: number): number {
  const src = field === 'blocks' ? m.blocks.sunProb : (m.daily as any)[key];
  const steps = field === 'blocks' ? m.blocks.dates.length * 3 : m.daily.dates.length;
  return new GridField(m.grid, decodeU8(src), steps, 255).sample(lat, lon, index);
}

const noteId = (key: string, k: number) => (Math.abs([...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % 2_000_000_000) + k;

export async function evaluateSaved(places: NotifyPlace[], plans: NotifyPlan[], load: PlaceLoader, memory: Memory, now: Date, tx: Texts):
  Promise<{ notes: OutNote[]; memory: Memory }> {
  const states: PlaceState[] = [];
  for (const p of places) {
    const d = await load(p.lat, p.lon, p.id.startsWith('osm-') ? p.id : undefined).catch(() => null);
    if (!d?.live) continue;
    const start = roundTo15(now, 'down');
    const probs = Array.from({ length: 20 }, (_, k) => stepProbability(d.live!, p.lat, p.lon, new Date(start.getTime() + (k * 15 + 7.5) * 60_000), d.spot?.horizon));
    const rain = rainSoon(d.live, p.lat, p.lon, now);
    const sea = d.spot && d.sea?.spots[d.spot.id] ? seaSummary(d.sea.spots[d.spot.id], d.sea.hours, now) : null;
    const first = probs.findIndex((x) => x >= 0.5);
    const last = first < 0 ? -1 : first + probs.slice(first).findIndex((x) => x < 0.5);
    const span = first < 0 ? '' : tx.range(formatLocal(new Date(start.getTime() + first * 900_000), tx.locale),
      formatLocal(new Date(start.getTime() + (last < first ? 20 : last) * 900_000), tx.locale));
    const state = rain ? 'rain' : sea ? (sea.cls === 'wavy' || sea.cls === 'rough' ? 'rough' : 'calm') : first >= 0 ? 'sunny' : 'cloudy';
    // After dark "cloudy" would be noise: no sun state until the sun is up within the next five hours.
    const sunUp = probs.some((_, k) => sunPosition(new Date(start.getTime() + (k * 15 + 7.5) * 60_000), p.lat, p.lon).elevation > 0);
    if (state !== 'cloudy' || sunUp) states.push({ id: p.id, name: p.name, state, params: { span } });
    for (const plan of plans.filter((x) => x.placeId === p.id)) {
      const stage = planStage(plan.date, now);
      if (!stage) continue;
      const dayIdx = d.model ? d.model.daily.dates.indexOf(plan.date) : -1;
      const prob = d.model && dayIdx >= 0 ? Math.round(modelValue(d.model, 'daily', 'sunProb', dayIdx, p.lat, p.lon)) : null;
      states.push({ id: `${plan.id}:${stage}`, name: p.name, state: `plan-${stage}`, params: { date: plan.date, p: prob ?? '–', span: span || '–' } });
    }
  }
  const { notes, memory: next } = decide(states, memory, now);
  return {
    memory: next,
    notes: notes.map((n, k) => ({
      id: noteId(n.id, k), title: NOTIFY_TITLE,
      body: tx.t(n.key.startsWith('notify.plan-') ? n.key.replace('notify.plan-', 'plan.') : n.key, n.params),
    })),
  };
}
