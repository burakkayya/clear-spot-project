/** Pieces of the background runner that can be tested in the app's unit tests (no runner globals here). */
import { gunzipSync, strFromU8 } from 'fflate';
import type { NotifyPlace, NotifyPlan, Texts } from '../app/core/notify.core';

export const RUNNER_LABEL = 'app.clearspot.check';
export const STATE_KEY = 'cs.notify.state';
export const MEMORY_KEY = 'cs.notify.memory';
const KEEP = /^(notify|plan)\./;

export interface RunnerState {
  baseUrl: string; enabled: boolean; locale: string; places: NotifyPlace[]; plans: NotifyPlan[];
  templates: Record<string, string>; fallback: Record<string, string>;
}

export function runnerState(a: { baseUrl: string; enabled: boolean; locale: string; lang: string; places: NotifyPlace[]; plans: NotifyPlan[];
  dict: Record<string, string>; en: Record<string, string> }): RunnerState {
  const pick = (d: Record<string, string>, skip: Record<string, string> = {}) =>
    Object.fromEntries(Object.entries(d).filter(([k]) => KEEP.test(k) && !(k in skip)));
  const templates = pick(a.dict);
  return {
    baseUrl: a.baseUrl, enabled: a.enabled, locale: a.locale, plans: a.plans.map(({ id, placeId, date }) => ({ id, placeId, date })),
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

export function parseData(path: string, body: ArrayBuffer): unknown {
  const bytes = new Uint8Array(body);
  return JSON.parse(strFromU8(path.endsWith('.gz') ? gunzipSync(bytes) : bytes));
}
