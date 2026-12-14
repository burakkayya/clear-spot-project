import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import { formatLocal, roundTo15, seaSummary, stepProbability } from '@clearspot/engine';
import { BRAND_NAME } from './brand';
import { I18nService } from './i18n.service';
import { decide, planStage, type Memory, type PlaceState } from './notify.logic';
import { modelValue, PlaceDataService } from './place-data.service';
import { SavedStore } from './saved.store';

/**
 * Computes saved places' state on the device (on start and resume) and raises local notifications.
 * The server never learns which places are saved. Push (FCM "new data" wake-ups) is off until a Firebase project exists.
 */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private readonly i18n = inject(I18nService);
  private readonly saved = inject(SavedStore);
  private readonly places = inject(PlaceDataService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly fcmEnabled = false;

  install(): void {
    if (!this.browser || !Capacitor.isNativePlatform()) return;
    void import('@capacitor/app').then(({ App }) => App.addListener('resume', () => void this.evaluate()));
    void this.evaluate();
  }

  async evaluate(now = new Date()): Promise<number> {
    let enabled = true;
    try { enabled = localStorage.getItem('cs.notify') !== '0'; } catch { /* default on */ }
    await this.saved.load();
    const list = this.saved.places();
    if (!enabled || !list.length) return 0;
    const states: PlaceState[] = [];
    for (const p of list) {
      const d = await this.places.load(p.lat, p.lon, p.id.startsWith('osm-') ? p.id : undefined).catch(() => null);
      if (!d?.live) continue;
      const start = roundTo15(now, 'down');
      const probs = Array.from({ length: 20 }, (_, k) => stepProbability(d.live!, p.lat, p.lon, new Date(start.getTime() + (k * 15 + 7.5) * 60_000), d.spot?.horizon));
      const rain = d.live.precipRate.sample(p.lat, p.lon, Math.min(8, d.live.steps - 1)) >= 10;
      const sea = d.spot && d.sea?.spots[d.spot.id] ? seaSummary(d.sea.spots[d.spot.id], d.sea.hours, now) : null;
      const first = probs.findIndex((x) => x >= 0.5);
      const last = first < 0 ? -1 : first + probs.slice(first).findIndex((x) => x < 0.5);
      const span = first < 0 ? '' : this.i18n.range(formatLocal(new Date(start.getTime() + first * 900_000), this.i18n.locale()),
        formatLocal(new Date(start.getTime() + (last < first ? 20 : last) * 900_000), this.i18n.locale()));
      const state = rain ? 'rain' : sea ? (sea.cls === 'wavy' || sea.cls === 'rough' ? 'rough' : 'calm') : first >= 0 ? 'sunny' : 'cloudy';
      states.push({ id: p.id, name: p.name, state, params: { span } });
      for (const plan of this.saved.plans().filter((x) => x.placeId === p.id)) {
        const stage = planStage(plan.date, now);
        if (!stage) continue;
        const dayIdx = d.model ? d.model.daily.dates.indexOf(plan.date) : -1;
        const prob = d.model && dayIdx >= 0 ? Math.round(modelValue(d.model, 'daily', 'sunProb', dayIdx, p.lat, p.lon)) : null;
        states.push({ id: `${plan.id}:${stage}`, name: p.name, state: `plan-${stage}`,
          params: { date: plan.date, p: prob ?? '–', span: span || '–' } });
      }
    }
    const memory: Memory = JSON.parse((await Preferences.get({ key: 'cs.notifyMemory' })).value ?? '{}');
    const { notes, memory: next } = decide(states, memory, now);
    await Preferences.set({ key: 'cs.notifyMemory', value: JSON.stringify(next) });
    if (!notes.length) return 0;
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted' && (await LocalNotifications.requestPermissions()).display !== 'granted') return 0;
    await LocalNotifications.schedule({
      notifications: notes.map((n, k) => ({
        id: (Math.abs([...n.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % 2_000_000_000) + k,
        title: BRAND_NAME,
        body: this.i18n.t(n.key.startsWith('notify.plan-') ? n.key.replace('notify.plan-', 'plan.') : n.key, n.params),
        smallIcon: 'ic_stat_sun',
      })),
    });
    return notes.length;
  }
}
