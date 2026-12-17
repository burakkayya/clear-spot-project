import { inject, Injectable, signal } from '@angular/core';
import { appConfig } from './config';
import { I18nService } from './i18n.service';
import { istanbulDate, istanbulYesterday } from './istanbul';

interface LastRec { spotId: string; lat: number; lon: number; date: string }
const get = <T>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const set = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

/** The one question we ever ask: was yesterday's suggestion right? Anonymous, 1 km cell, no account. */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly i18n = inject(I18nService);
  readonly pending = signal<LastRec | null>(null);

  check(now = new Date()): void {
    const last = get<LastRec>('cs.lastRec');
    const done = get<string>('cs.fbDone');
    this.pending.set(last && last.date === istanbulYesterday(now) && done !== last.date ? last : null);
  }

  remember(spotId: string, lat: number, lon: number, now = new Date()): void {
    set('cs.lastRec', { spotId, lat, lon, date: istanbulDate(now) });
  }

  async answer(verdict: 'up' | 'down'): Promise<void> {
    const rec = this.pending();
    if (!rec) return;
    this.pending.set(null);
    set('cs.fbDone', rec.date);
    const cell = `c${Math.floor(rec.lat * 100)}_${Math.floor(rec.lon * 100)}`;
    const body = { cell, ...(rec.spotId.startsWith('osm-') ? { spotId: rec.spotId } : {}), verdict, date: rec.date, lang: this.i18n.lang() };
    try {
      await fetch(`${appConfig().apiBaseUrl}/v1/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    } catch { /* offline: the answer is simply lost, never retried with more data */ }
  }
}
