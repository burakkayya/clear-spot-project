import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { seaSummary } from '@clearspot/engine';
import type { SceneLive } from '../../scene/live-effects';
import { RouterLink } from '@angular/router';
import { cloudAt } from '../../core/cloud';
import { I18nService } from '../../core/i18n.service';
import { parseStamp } from '../../core/istanbul';
import { PlaceDataService, type PlaceData } from '../../core/place-data.service';
import { ThemeService } from '../../core/theme.service';
import { RecoService } from '../../core/reco.service';
import { SavedStore } from '../../core/saved.store';
import { FooterNoteComponent } from '../../shared/footer-note.component';
import { IconComponent } from '../../shared/icon.component';
import { SceneComponent } from '../../scene/scene.component';
import { PlaceViewComponent, type PlaceTarget } from './place-view.component';

/** An hour and a half after the time in a link it is over: the page shows the present. */
const LATE_MS = 90 * 60_000;

/** /place/:id (a ranked spot) and /point?lat&lon&name (any point: search result, pin, shared link). */
@Component({
  selector: 'cs-place',
  imports: [RouterLink, IconComponent, PlaceViewComponent, FooterNoteComponent, SceneComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:scroll)': 'scrolled()' },
  template: `
    <main class="place">
      <div class="lid" [class.on]="deep()" aria-hidden="true"><div class="sky"></div></div>
      <a class="back" #back routerLink="/" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a>
      <div class="stage">
        @if (target(); as t) { @if (data()) { <cs-scene [center]="{ lat: t.lat, lon: t.lon }" [live]="sceneLive()" [now]="moment() ?? opened" /> } }
      </div>
      <div class="body" #body>
        @if (target(); as t) {
          @if (data(); as d) { <cs-place-view [target]="t" [data]="d" [moment]="moment()" (momentChange)="look($event)" [day]="day()" [meet]="invited()" [scene]="scene()" /> }
          @else { <h1 class="name">{{ t.name }}</h1> }
        } @else if (missing()) {
          <h1 class="name">{{ i18n.t('place.notFound') }}</h1>
          <a class="btn primary" routerLink="/search"><cs-icon name="search" [size]="18" />{{ i18n.t('saved.find') }}</a>
        }
        <cs-footer-note />
      </div>
    </main>
  `,
  styles: `
    .place { position: relative; min-height: 100dvh; }
    .back { position: fixed; z-index: 5; top: calc(env(safe-area-inset-top) + 14px); inset-inline-start: 14px; }
    /* once the text has scrolled up to the back button, the sky reaches down behind the button */
    .lid { --edge: calc(env(safe-area-inset-top) + 66px); --fade: 14px; opacity: 0; transition: opacity 160ms; }
    .lid.on { opacity: 1; }
    .stage { height: 48dvh; min-height: 330px; }
    .stage cs-scene { height: 100%; }
    .body { padding: 0 24px calc(env(safe-area-inset-bottom) + 24px); display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--cs-gap-4); justify-items: stretch; }
    .name { font-size: var(--cs-t-2xl); }
    @media (min-width: 900px) {
      .place { display: grid; grid-template-columns: minmax(400px, 500px) minmax(0, 1fr); }
      .back { top: 28px; inset-inline-start: 40px; }
      .lid { --edge: 80px; inset-inline: 0 auto; width: 500px; } /* the text's column only, not the scene beside it */
      .body { grid-column: 1; grid-row: 1; padding: 112px 24px 40px 44px; align-content: start; }
      :host-context([dir='rtl']) .body { padding: 112px 44px 40px 24px; }
      .stage { grid-column: 2; grid-row: 1; position: sticky; top: 0; height: 100dvh; }
    }
  `,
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
  /** `at=2026-12-27T12:40`: open the place as it will be then; with `meet=1` it is an invitation. */
  readonly at = input<string>();
  readonly meet = input<string>();
  protected readonly scene = viewChild(SceneComponent);
  private readonly back = viewChild.required<ElementRef<HTMLElement>>('back');
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  protected readonly deep = signal(false);
  protected scrolled(): void {
    const first = this.body().nativeElement.firstElementChild;
    this.deep.set(!!first && first.getBoundingClientRect().top < this.back().nativeElement.getBoundingClientRect().bottom);
  }
  /** The day the arc shows: today, or the day of the link. */
  protected readonly day = signal<Date | null>(null);
  protected readonly invited = signal(false);
  protected readonly target = signal<PlaceTarget | null>(null);
  protected readonly data = signal<PlaceData | null>(null);
  protected readonly missing = signal(false);
  protected readonly opened = new Date();
  /** The moment picked on the day's arc: moves the sun in the scene and the sky of the whole page. */
  protected readonly moment = signal<Date | null>(null);
  private readonly themes = inject(ThemeService);
  /** The page was closed, maybe before its forecast arrived. */
  private left = false;

  constructor() { inject(DestroyRef).onDestroy(() => { this.left = true; this.themes.moment.set(null); this.themes.cloudThere.set(null); }); }

  protected look(at: Date | null): void {
    const t = this.target();
    this.moment.set(at);
    this.themes.moment.set(at && t ? { at, place: { lat: t.lat, lon: t.lon }, cityMag: this.data()?.cityMag, cloud: this.cloud(t, at) } : null);
  }
  /** Cloud over the place then; a clear sky when no forecast reaches that far. */
  private cloud(t: PlaceTarget, at: Date): number {
    const d = this.data();
    return (d && cloudAt(d, t.lat, t.lon, at)) ?? 0;
  }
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
    const at = parseStamp(this.at());
    if (at && at.getTime() > Date.now() - LATE_MS) { this.day.set(at); this.invited.set(this.meet() === '1'); this.look(at); }
    this.data.set(await this.places.load(t.lat, t.lon, t.spot?.id));
    if (this.left) return;
    this.themes.cloudThere.set(this.cloud(t, new Date()));
    if (this.moment()) this.look(this.moment()); // the sky again, now with the clouds and the city's light
  }
}
