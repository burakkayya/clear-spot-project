import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AnchorStore } from './anchors.store';
import { DataService } from './data.service';
import { nextPick, planDays, type Anchor, type DayPick, type Files } from './day-plan';
import { RecoService } from './reco.service';

/** The best hour of today (or tomorrow) near home and work; near the phone itself while neither is kept. */
@Injectable({ providedIn: 'root' })
export class TodayService {
  private readonly data = inject(DataService);
  private readonly reco = inject(RecoService);
  private readonly anchors = inject(AnchorStore);
  readonly picks = signal<DayPick[]>([]);
  readonly places = computed<Anchor[]>(() => {
    const kept = this.anchors.list();
    if (kept.length) return kept;
    const o = this.reco.origin();
    return this.reco.located() ? [{ role: 'here', name: '', lat: o.lat, lon: o.lon }] : [];
  });
  /** One line per place, home first. */
  readonly next = computed(() => this.places().flatMap((a) => nextPick(this.picks(), a.role) ?? []));
  /** The app's own cache already holds what the recommendations downloaded. */
  readonly files: Files = { json: (p) => this.data.json(p), bytes: (p) => this.data.bytes(p) };
  private run = 0;

  constructor() {
    // plan again whenever the places change or fresh data came in
    effect(() => { const places = this.places(), ready = this.reco.state() === 'ready'; this.reco.live(); if (ready) untracked(() => void this.plan(places)); });
  }

  async plan(places: Anchor[]): Promise<void> {
    const run = ++this.run;
    const picks = await planDays(this.files, places, new Date()).catch(() => []);
    if (run === this.run) this.picks.set(picks);
  }
}
