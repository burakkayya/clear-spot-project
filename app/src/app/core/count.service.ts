import { inject, Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { appConfig } from './config';
import { istanbulDate } from './istanbul';

const FIRST = 'cs.firstDay', LAST = 'cs.countedDay', OFF = 'cs.countOff';
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

/**
 * How many people open the app, and do they come back? Once a day the phone says "opened today, so many days after the first
 * time". No name, no number that could tie two days together, no place.
 */
@Injectable({ providedIn: 'root' })
export class CountService {
  readonly on = signal(get(OFF) !== '1');

  install(): void {
    void this.count();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void this.count(); });
  }

  set(on: boolean): void {
    this.on.set(on);
    set(OFF, on ? '0' : '1');
  }

  async count(now = new Date()): Promise<void> {
    const day = istanbulDate(now), first = get(FIRST) ?? day;
    if (!this.on() || get(LAST) === day) return;
    set(FIRST, first);
    const age = Math.min(365, Math.max(0, Math.round((Date.parse(day) - Date.parse(first)) / 86_400_000)));
    try {
      const r = await fetch(`${appConfig().apiBaseUrl}/v1/count`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day, age, platform: Capacitor.getPlatform() }) });
      if (r.ok) set(LAST, day);
    } catch { /* offline: the next opening tries again */ }
  }
}
