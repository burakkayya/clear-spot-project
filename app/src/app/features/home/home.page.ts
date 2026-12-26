import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, PLATFORM_ID, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { cityMagAt, formatLocal, nightBlocker, skyEvents, starWorth, type Mode, type Recommendation } from '@clearspot/engine';
import { formatStamp } from '../../core/days';
import { istanbulDate } from '../../core/istanbul';
import { DataService } from '../../core/data.service';
import { I18nService } from '../../core/i18n.service';
import { LocationService } from '../../core/location.service';
import { RecoService } from '../../core/reco.service';
import { eventName, eventWhen, nearEvent } from '../../core/sky-events';
import { TodayService } from '../../core/today.service';
import { ThemeService } from '../../core/theme.service';
import { FooterNoteComponent } from '../../shared/footer-note.component';
import { FeedbackPromptComponent } from '../feedback/feedback-prompt.component';
import { IconComponent } from '../../shared/icon.component';
import { MapComponent, type MapPoint } from '../map/map.component';
import { BestCardComponent } from './best-card.component';
import { ModeSwitchComponent } from './mode-switch.component';
import { OfferComponent, OfferState } from '../offer/offer.component';
import { StartComponent } from '../start/start.component';
import { TodayComponent } from '../today/today.component';

@Component({
  selector: 'cs-home',
  imports: [RouterLink, MapComponent, ModeSwitchComponent, BestCardComponent, IconComponent, FooterNoteComponent, FeedbackPromptComponent, StartComponent, TodayComponent, OfferComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
  host: { '[class.day]': "reco.state() === 'ready' && today.next().length > 0", '[class.offering]': "reco.state() === 'ready' && offer.open()" },
})
export class HomePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly reco = inject(RecoService);
  protected readonly today = inject(TodayService);
  protected readonly offer = inject(OfferState);
  private readonly location = inject(LocationService);
  protected readonly denied = this.location.denied;
  protected readonly locating = signal(false);
  private readonly router = inject(Router);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly tilesUrl = inject(DataService).url('tiles/turkey.pmtiles');
  private readonly map = viewChild(MapComponent);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly t = (k: string, p?: Record<string, string | number>) => this.i18n.t(k, p);
  protected readonly pct = (p: number) => Math.round(p * 100);

  protected readonly points = computed<MapPoint[]>(() => {
    const mode = this.reco.mode();
    return this.reco.recs().slice(0, 60).map((r, i) => ({
      id: r.spot.id, lat: r.spot.lat, lon: r.spot.lon, rank: i + 1, kind: mode,
      name: (r.spot.name as Record<string, string | undefined>)[this.i18n.lang() === 'zh-Hans' ? 'zh' : this.i18n.lang()] ?? r.spot.name.default,
      value: pointValue(r, mode),
    }));
  });
  protected readonly staleTime = computed(() => {
    const t = this.reco.issuedAt();
    if (!t || (this.reco.freshness() !== 'stale' && !this.reco.fromCache() && !this.reco.expired())) return null;
    return istanbulDate(t) === istanbulDate() ? formatLocal(t, this.i18n.locale()) : formatStamp(t, this.i18n.locale());
  });
  protected readonly altValue = (r: Recommendation) => {
    const mode = this.reco.mode();
    if (mode === 'sea' && r.sea) return this.t(r.sea.lineKeys[0]);
    if (mode === 'wind') return `${r.windLocal.toFixed(1)} m/s`;
    if (mode === 'shade') return this.t('pct', { p: r.spot.shade ?? 0 });
    if (r.night) return this.t('home.stars', { n: r.night.stars });
    return this.t('pct', { p: this.pct(r.prob) });
  };
  protected readonly spotLabel = (r: Recommendation) =>
    (r.spot.name as Record<string, string | undefined>)[this.i18n.lang() === 'zh-Hans' ? 'zh' : this.i18n.lang()] ?? r.spot.name.default;

  /** What stands between everyone around and the stars tonight. */
  protected readonly noStars = computed(() => !this.reco.hasNight() ? 'home.noNight'
    : { cloud: 'home.noStars', moon: 'home.noStarsMoon', city: 'home.noStarsCity', daylight: 'home.noStarsDay' }[nightBlocker(this.reco.recs().map((r) => r.night))]);

  /** A shower, a moonless weekend or the eclipse, once it is days away. */
  protected readonly event = computed(() => {
    const o = this.reco.origin(), l = this.reco.light(), now = new Date();
    this.reco.issuedAt(); // look again with every refresh
    const mag = l ? cityMagAt(l, o.lat, o.lon) : null;
    const e = nearEvent(skyEvents(now, o.lat, o.lon, { days: 30, cityMag: mag !== null && !Number.isNaN(mag) ? mag : undefined }), now);
    const tx = { locale: this.i18n.locale(), t: this.t, range: (a: string | number, b: string | number) => this.i18n.range(a, b) };
    return e && { name: this.t(eventName(e)), when: eventWhen(e, tx) };
  });

  constructor() {
    // the sky over the interface carries the real cloud cover and city light at the user's place
    const themes = inject(ThemeService);
    effect(() => { const w = this.reco.here(); themes.cloud.set(!w ? 0 : w.precip !== 'none' || w.sky === 'cloudy' ? 1 : w.sky === 'partly' ? 0.4 : 0); });
    effect(() => themes.light.set(this.reco.light()));
  }

  ngOnInit(): void {
    if (!this.browser) return;
    if (this.reco.state() === 'idle' || this.reco.state() === 'ask') void this.reco.start();
    else void this.reco.follow();
    this.reco.listen();
  }

  protected async locate(): Promise<void> {
    this.locating.set(true);
    await this.reco.locate();
    this.locating.set(false);
  }

  protected open(id: string): void {
    this.selectedId.set(id);
    void this.dive(id);
  }

  /** Fly down to the place, then let its 3D scene take over from the map. */
  protected async dive(id: string): Promise<void> {
    this.selectedId.set(id);
    const r = this.reco.recs().find((x) => x.spot.id === id);
    if (r) await this.map()?.dive({ lat: r.spot.lat, lon: r.spot.lon });
    void this.router.navigate(['/place', id]);
  }

  protected pin(p: { lat: number; lon: number }): void {
    void this.router.navigate(['/point'], { queryParams: { lat: p.lat.toFixed(5), lon: p.lon.toFixed(5) } });
  }

  protected spotName(id: string): string {
    const r = this.reco.recs().find((x) => x.spot.id === id);
    return r ? r.spot.name.default : id;
  }
}

/** 0–1 strength of a place's disc on the map for the active mode. */
export function pointValue(r: Recommendation, mode: Mode): number {
  switch (mode) {
    case 'sea': return r.sea ? r.sea.clarity / 100 : 0;
    case 'night': return r.night ? starWorth(r.night) : 0;
    case 'shade': return (r.spot.shade ?? 0) / 100;
    case 'wind': return r.windRegime === 'shelter' ? Math.max(0, 1 - r.windLocal / 6) : Math.max(0, 1 - Math.abs(r.windLocal - 4) / 4);
    default: return Math.min(1, r.sunnyMinutes / 90);
  }
}
