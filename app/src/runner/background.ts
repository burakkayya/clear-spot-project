/**
 * Android/iOS background runner (no DOM, no Angular): about hourly while the app is closed it re-checks saved places with
 * the same code the app uses (notify.core) and raises local notifications. State comes from the app via `syncState`.
 */
import { evaluateSaved, loadPlace } from '../app/core/notify.core';
import { makeTexts, MEMORY_KEY, parseData, STATE_KEY, type RunnerState } from './runner-lib';

declare const CapacitorKV: { get(k: string): { value: string } | null; set(k: string, v: string): void };
declare const CapacitorNotifications: { schedule(n: { id: number; title: string; body: string; smallIcon?: string }[]): void };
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
  if (!st || !st.enabled || !st.places.length) return 0;
  const json = async <T>(path: string): Promise<T> => {
    const r = await fetch(`${st.baseUrl}/${path}`);
    if (!r.ok) throw new Error(`${r.status} ${path}`);
    const body = await r.arrayBuffer();
    console.log(`cs-runner: ${path} ${body.byteLength} B`);
    return parseData(path, body) as T;
  };
  const tx = makeTexts(st.templates, st.fallback, st.locale);
  const { notes, memory } = await evaluateSaved(st.places, st.plans, (la, lo, id) => loadPlace(json, la, lo, id), read(MEMORY_KEY, {}), now, tx);
  console.log(`cs-runner: ${notes.length} note(s)`);
  CapacitorKV.set(MEMORY_KEY, JSON.stringify(memory));
  if (notes.length) CapacitorNotifications.schedule(notes.map((n) => ({ ...n, smallIcon: 'ic_stat_sun' })));
  return notes.length;
}

addEventListener('syncState', (resolve, reject, args) => {
  try { CapacitorKV.set(STATE_KEY, JSON.stringify(args)); resolve(); } catch (e) { reject(e); }
});

addEventListener('checkSaved', (resolve, reject) => {
  check(new Date()).then((count) => resolve({ count }), (e) => { console.error(`cs-runner: ${e}`); reject(String(e)); });
});
