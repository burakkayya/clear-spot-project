/**
 * Android/iOS background runner (no DOM, no Angular): about hourly while the app is closed it re-checks saved places with
 * the same code the app uses (notify.core) and raises local notifications. It also rewrites the coming morning's message
 * until it rings and keeps the widget's text current. State comes from the app via `syncState`.
 */
import { evaluateSaved, loadPlace } from '../app/core/notify.core';
import { planDays } from '../app/core/day-plan';
import { MORNING_ID, morningNote, NEVER, widgetData } from '../app/core/morning';
import { makeTexts, MEMORY_KEY, once, parseData, STATE_KEY, unpack, when, WIDGET_KEY, type RunnerState } from './runner-lib';

declare const CapacitorKV: { get(k: string): { value: string } | null; set(k: string, v: string): void };
declare const CapacitorNotifications: { schedule(n: { id: number; title: string; body: string; smallIcon?: string; scheduleAt?: Date | string; autoCancel?: boolean }[]): void };
declare function addEventListener(name: string, fn: (resolve: (v?: unknown) => void, reject: (e?: unknown) => void, args: any) => void): void;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
if (typeof (globalThis as any).atob !== 'function') {
  (globalThis as any).atob = (s: string) => {
    let out = '', buf = 0, bits = 0;
    for (const c of s.replace(/=+$/, '')) {
      buf = (buf << 6) | B64.indexOf(c); bits += 6;
      if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 255); }
    }
    return out;
  };
}

const read = <T>(k: string, d: T): T => { try { const v = CapacitorKV.get(k)?.value; return v ? JSON.parse(v) : d; } catch { return d; } };

async function check(now: Date): Promise<number> {
  const st = read<RunnerState | null>(STATE_KEY, null);
  if (!st) return 0;
  const get = once(async (path: string) => {
    const r = await fetch(`${st.baseUrl}/${path}`);
    if (!r.ok) throw new Error(`${r.status} ${path}`);
    const body = new Uint8Array(await r.arrayBuffer()).slice(); // the runner frees its own buffer after this turn
    console.log(`cs-runner: ${path} ${body.length} B`);
    return body;
  });
  const parsed = once(async (path: string) => parseData(path, await get(path)));
  const json = <T>(path: string) => parsed(path) as Promise<T>;
  const tx = makeTexts(st.templates, st.fallback, st.locale);
  if (st.anchors?.length) {
    const files = { json, bytes: async (p: string) => unpack(p, await get(p)) };
    try {
      CapacitorKV.set(WIDGET_KEY, JSON.stringify(widgetData(await planDays(files, st.anchors, now), tx, st.lang)));
      const m = st.morning ? await morningNote(files, st.anchors, st.morning, now, tx, st.lang) : { id: MORNING_ID, title: '', body: '', at: NEVER };
      CapacitorNotifications.schedule([{ id: m.id, title: m.title, body: m.body, scheduleAt: when(m.at, st.platform), smallIcon: 'ic_stat_sun', autoCancel: true }]);
      console.log(`cs-runner: morning ${m.at.toISOString()} ${m.title}`);
    } catch (e) { console.error(`cs-runner: day ${e} ${(e as Error)?.stack ?? ''}`); }
  } else if (CapacitorKV.get(WIDGET_KEY)?.value) { // home and work were removed: nothing left to say
    CapacitorKV.set(WIDGET_KEY, '');
    CapacitorNotifications.schedule([{ id: MORNING_ID, title: '', body: '', scheduleAt: when(NEVER, st.platform), smallIcon: 'ic_stat_sun' }]);
  }
  if (!st.enabled || !st.places.length) return 0;
  const { notes, memory } = await evaluateSaved(st.places, st.plans, (la, lo, id) => loadPlace(json, la, lo, id), read(MEMORY_KEY, {}), now, tx);
  console.log(`cs-runner: ${notes.length} note(s)`);
  CapacitorKV.set(MEMORY_KEY, JSON.stringify(memory));
  if (notes.length) CapacitorNotifications.schedule(notes.map((n) => ({ ...n, scheduleAt: when(new Date(now.getTime() + 1000), st.platform), smallIcon: 'ic_stat_sun', autoCancel: true })));
  return notes.length;
}

addEventListener('syncState', (resolve, reject, args) => {
  try { CapacitorKV.set(STATE_KEY, JSON.stringify(args)); resolve(); } catch (e) { reject(e); }
});

addEventListener('checkSaved', (resolve, reject) => {
  check(new Date()).then((count) => resolve({ count }), (e) => { console.error(`cs-runner: ${e}`); reject(String(e)); });
});
