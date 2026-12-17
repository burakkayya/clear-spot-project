import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { seaSummary } from '@clearspot/engine';
import type { SceneLive } from '../../scene/live-effects';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { PlaceDataService, type PlaceData } from '../../core/place-data.service';
import { RecoService } from '../../core/reco.service';
import { SavedStore } from '../../core/saved.store';
import { FooterNoteComponent } from '../../shared/footer-note.component';
import { IconComponent } from '../../shared/icon.component';
import { SceneComponent } from '../../scene/scene.component';
import { PlaceViewComponent, type PlaceTarget } from './place-view.component';

/** /place/:id (a ranked spot) and /point?lat&lon&name (any point: search result, pin, shared link). */
@Component({
  selector: 'cs-place',
  imports: [RouterLink, IconComponent, PlaceViewComponent, FooterNoteComponent, SceneComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page"><div class="inner">
      <div class="page-head"><a class="back" routerLink="/" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a></div>
      @if (target(); as t) {
        @if (data(); as d) { <cs-place-view [target]="t" [data]="d"><cs-scene [center]="{ lat: t.lat, lon: t.lon }" [live]="sceneLive()" /></cs-place-view> }
      } @else if (missing()) {
        <p>{{ i18n.t('place.notFound') }}</p>
      } @else {
        <div class="skeleton" aria-hidden="true"></div>
      }
      <cs-footer-note />
    </div></main>
  `,
  styles: '.skeleton{height:220px;border-radius:14px;background:#efe6d4}',
})
export class PlacePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly places = inject(PlaceDataService);
  private readonly reco = inject(RecoService);
  private readonly saved = inject(SavedStore);
  readonly id = input<string>();
  readonly lat = input<string>();
  readonly lon = input<string>();
  readonly name = input<string>();
  protected readonly target = signal<PlaceTarget | null>(null);
  protected readonly data = signal<PlaceData | null>(null);
  protected readonly missing = signal(false);
  /** Forecast values at the point right now, for the scene's animated layers. */
  protected readonly sceneLive = computed<SceneLive | null>(() => {
    const t = this.target(), d = this.data();
    if (!t || !d?.live) return null;
    const live = d.live, now = Date.now();
    const step = Math.max(0, Math.min(live.steps - 1, Math.round((now - live.validFrom.getTime()) / (live.stepMinutes * 60_000))));
    const hour = Math.max(0, Math.min(5, Math.floor((now - live.validFrom.getTime()) / 3_600_000)));
    const num = (v: number, d0 = 0) => (Number.isFinite(v) ? v : d0);
    const sun = live.sun.sample(t.lat, t.lon, step);
    const spotSea = t.spot && d.sea?.spots[t.spot.id];
    const sum = spotSea ? seaSummary(spotSea, d.sea!.hours, new Date(now)) : null;
    return {
      precipRateX10: num(live.precipRate.sample(t.lat, t.lon, step)),
      precipType: num(live.precipType.nearest(t.lat, t.lon, step)),
      windMs: num(live.wind10.sample(t.lat, t.lon, hour)) / 4,
      windFromDeg: num(live.windDir.nearest(t.lat, t.lon, hour)) * 2,
      sunProb: Number.isFinite(sun) ? sun / 100 : 1,
      sea: sum ? { cls: sum.cls, swellH: sum.swellH, windSeaH: sum.windSeaH, periodS: sum.periodS, dirDeg: sum.dirDeg, clarity: sum.clarity, foam: sum.foam,
        depthM: t.spot?.sea?.depthM ?? 6 } : undefined,
    };
  });

  async ngOnInit(): Promise<void> {
    void this.saved.load();
    const id = this.id();
    let t: PlaceTarget | null = null;
    if (id) {
      const known = this.reco.spots().find((s) => s.id === id) ?? (await this.places.findSpot(id, this.reco.origin()));
      if (known) t = { id, name: known.name.default, lat: known.lat, lon: known.lon, spot: known };
    } else if (this.lat() && this.lon()) {
      const lat = Number(this.lat()), lon = Number(this.lon());
      t = { id: `pt-${lat.toFixed(4)}_${lon.toFixed(4)}`, name: this.name() || this.i18n.t('place.pinned'), lat, lon, spot: null };
    }
    if (!t) { this.missing.set(true); return; }
    this.target.set(t);
    this.data.set(await this.places.load(t.lat, t.lon, t.spot?.id));
  }
}
