/** Pieces of the background runner that can be tested in the app's unit tests (no runner globals here). */
import { gunzipSync, strFromU8 } from 'fflate';
import type { Anchor } from '../app/core/day-plan';
import type { NotifyPlace, NotifyPlan, Texts } from '../app/core/notify.core';

export const RUNNER_LABEL = 'app.clearspot.check';
export const STATE_KEY = 'cs.notify.state';
export const MEMORY_KEY = 'cs.notify.memory';
/** Read by the home-screen widget. */
export const WIDGET_KEY = 'cs.widget';
const KEEP = /^(notify|plan|morning|widget|sky|day)\./;

export interface RunnerState {
  baseUrl: string; enabled: boolean; locale: string; lang: string; platform: string; places: NotifyPlace[]; plans: NotifyPlan[];
  anchors: Anchor[]; /** "08:30", or null while the morning message is off. */ morning: string | null;
  templates: Record<string, string>; fallback: Record<string, string>;
}

export function runnerState(a: { baseUrl: string; enabled: boolean; locale: string; lang: string; platform: string; places: NotifyPlace[]; plans: NotifyPlan[]; anchors: Anchor[]; morning: string | null;
  dict: Record<string, string>; en: Record<string, string> }): RunnerState {
  const pick = (d: Record<string, string>, skip: Record<string, string> = {}) =>
    Object.fromEntries(Object.entries(d).filter(([k]) => KEEP.test(k) && !(k in skip)));
  const templates = pick(a.dict);
  return {
    baseUrl: a.baseUrl, enabled: a.enabled, locale: a.locale, lang: a.lang, platform: a.platform, morning: a.morning,
    anchors: a.anchors.map(({ role, name, lat, lon }) => ({ role, name, lat, lon })), plans: a.plans.map(({ id, placeId, date }) => ({ id, placeId, date })),
    places: a.places.map(({ id, name, lat, lon }) => ({ id, name, lat, lon })), templates, fallback: pick(a.en, templates),
  };
}

export function makeTexts(templates: Record<string, string>, fallback: Record<string, string>, locale: string): Texts {
  return {
    locale,
    t: (key, params = {}) => (templates[key] ?? fallback[key] ?? key).replace(/\{(\w+)\}/g, (_, p) => (p in params ? String(params[p]) : `{${p}}`)),
    range: (a, b) => `⁦${a}–${b}⁩`,
  };
}

/** Files already fetched in this run are not fetched again. */
export function once<T>(get: (path: string) => Promise<T>): (path: string) => Promise<T> {
  const seen = new Map<string, Promise<T>>();
  return (path) => { let p = seen.get(path); if (!p) { p = get(path); seen.set(path, p); } return p; };
}

/** Android's runner reads the time as the phone's own wall clock (whatever its "Z" says); iOS wants a Date. */
export function when(at: Date, platform: string): Date | string {
  return platform === 'ios' ? at : new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString();
}

export function unpack(path: string, body: ArrayBuffer | Uint8Array): Uint8Array {
  const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
  return path.endsWith('.gz') ? gunzipSync(bytes) : bytes;
}

export function parseData(path: string, body: ArrayBuffer | Uint8Array): unknown {
  return JSON.parse(strFromU8(unpack(path, body)));
}
