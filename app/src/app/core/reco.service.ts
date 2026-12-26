import { computed, inject, Injectable, signal } from '@angular/core';
import {
  inTurkey, lightData, liveData, liveExpired, nearestSunnyMinutes, neighborTiles, pickBest, recommend, sunPosition, tileId, TravelTable,
  type IndexFile, type LiveData, type LiveTile, type Mode, type Recommendation, type SeaTile, type Spot, type TiledField, weatherAt } from '@clearspot/engine';
import { AnchorStore } from './anchors.store';
import { DataService, freshness, type Freshness } from './data.service';

/** 10 m wind (m/s) under which the wind mode says "calm everywhere". */
const CALM_WIND_MS = 2.5;

/** Apparent sunset: the sun's centre 0.833° below the horizon (refraction + radius). */
const SUNSET_ELEVATION = -0.833;
import { I18nService } from './i18n.service';
import { LocationService, type LatLon } from './location.service';

export type RecoState = 'idle' | 'ask' | 'loading' | 'ready' | 'outside' | 'error';
export const DEFAULT_PLACE: LatLon = { lat: 39.925, lon: 32.837 }; // Kızılay, Ankara

export interface Overlay { tile: string; bounds: [number, number, number, number]; url: string }

/** Loads the tiles around the user and runs the on-device engine. Location never leaves this class except to the engine. */
@Injectable({ providedIn: 'root' })
export class RecoService {
  private readonly data = inject(DataService);
  private readonly location = inject(LocationService);
  private readonly i18n = inject(I18nService);
  private readonly anchors = inject(AnchorStore);

  readonly state = signal<RecoState>('idle');
  /** Last week's hit rate for the user's tile (0–1); null until verification has numbers. */
  readonly accuracy = signal<number | null>(null);
  readonly mode = signal<Mode>(autoMode(new Date()));
  readonly modeTouched = signal(false);
  readonly origin = signal<LatLon>(DEFAULT_PLACE);
  readonly usingDefault = signal(false);
  /** The recommendations start from the phone's own position. */
  readonly located = signal(false);
  readonly recs = signal<Recommendation[]>([]);
  readonly spots = signal<Spot[]>([]);
  readonly freshness = signal<Freshness>('missing');
  readonly issuedAt = signal<Date | null>(null);
  readonly overlays = signal<Overlay[]>([]);
  readonly live = signal<LiveData | null>(null);
  /** City light around the user: without it nobody can promise stars. */
  readonly light = signal<TiledField | null>(null);
  readonly seaTiles = signal<SeaTile[]>([]);
  /** Data came from the saved copy (offline) — shown with its time like stale data. */
  readonly fromCache = signal(false);
  /** Live data is past its 5-hour horizon: no picks are drawn from it. */
  readonly expired = signal(false);
  /** Only picks that keep the mode's promise (sun ≥ 60 min, clear water, a starry sky). */
  readonly picks = computed(() => (this.mode() === 'wind' && this.windCalm() ? [] : pickBest(this.recs(), this.mode())));
  readonly best = computed(() => this.picks()[0] ?? null);
  readonly alternatives = computed(() => this.picks().slice(1, 3));
  /** The sun is (nearly) down at the user's place: sun mode has nothing to offer until tomorrow. */
  readonly sunDown = signal(false);
  readonly hasNight = computed(() => !!this.live()?.clear && !!this.light());
  /** Shade is worth a trip only when somewhere nearby feels hot in the sun. */
  readonly anyHot = computed(() => this.recs().some((r) => r.hot));
  /** Weather where the user is, right now (for the calm-wind state and the map layer). */
  readonly here = computed(() => { const l = this.live(); const o = this.origin(); return l ? weatherAt(l, o.lat, o.lon, new Date()) : null; });
  /** Hardly any wind around: the wind mode has nothing to solve. */
  readonly windCalm = computed(() => (this.here()?.windMs ?? 0) < CALM_WIND_MS);
  private listening = false;
  readonly nearestMinutes = computed(() => nearestSunnyMinutes(this.recs()));
  private travel: TravelTable[] = [];
  private index: IndexFile | null = null;

  setMode(m: Mode): void {
    this.mode.set(m);
    this.modeTouched.set(true);
    this.rank();
  }

  /** Re-run on resume and every 10 minutes so a reopened app never shows yesterday's picks as current. */
  listen(): void {
    if (this.listening || typeof document === 'undefined') return;
    this.listening = true;
    const again = () => { if (this.state() === 'ready' || this.state() === 'error') void this.start(undefined, true); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') again(); });
    setInterval(again, 10 * 60_000);
  }

  async start(origin?: LatLon, quiet = false): Promise<void> {
    if (!quiet || this.state() !== 'ready') this.state.set('loading');
    this.data.resetCacheFlag();
    let here = origin ?? (await this.whereFrom());
    if (here === 'ask') { this.origin.set(DEFAULT_PLACE); this.state.set('ask'); return; }
    this.usingDefault.set(!here);
    here ??= DEFAULT_PLACE;
    this.origin.set(here);
    if (!inTurkey(here.lat, here.lon)) {
      this.state.set('outside');
      return;
    }
    try {
      this.index = await this.data.index();
      const t0 = tileId(here.lat, here.lon);
      const tiles = [t0, ...neighborTiles(t0)].filter((t) => this.index!.tiles[t]);
      const has = (t: string, k: 'live' | 'static' | 'sea' | 'light' | 'travel') => !!this.index!.tiles[t]?.[k];
      const settle = async <T>(ps: Promise<T>[]) => (await Promise.allSettled(ps)).flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      const lives = await settle(tiles.filter((t) => has(t, 'live')).map((t) => this.data.live(t)));
      const spotTiles = await settle(tiles.filter((t) => has(t, 'static')).map((t) => this.data.spots(t)));
      this.seaTiles.set(await settle(tiles.filter((t) => has(t, 'sea')).map((t) => this.data.sea(t))));
      const lights = await settle(tiles.filter((t) => has(t, 'light')).map((t) => this.data.light(t)));
      this.light.set(lights.length ? lightData(lights) : null);
      // Travel tables are optional: without them the engine estimates from distance.
      this.travel = has(t0, 'travel')
        ? await Promise.all([this.data.travelHeader(t0), this.data.travelBody(t0)]).then(([h, b]) => [new TravelTable(h, b)], () => [])
        : [];
      void this.data.metrics().then((m) => {
        const week = m.status === 'ok' ? m.tiles[t0]?.week : undefined;
        this.accuracy.set(week && week.n > 0 ? week.hitRate : null);
      }, () => this.accuracy.set(null));
      this.spots.set(spotTiles.flatMap((s) => s.spots));
      this.live.set(lives.length ? liveData(lives) : null);
      const own = lives.find((l) => l.tile === t0) ?? lives[0];
      this.issuedAt.set(own ? new Date(own.issuedAt) : null);
      this.freshness.set(freshness(own?.issuedAt));
      this.fromCache.set(this.data.servedFromCache());
      // the map draws light and weather itself from the live tiles (weather-layer.ts)
      this.sunDown.set(sunPosition(new Date(), here.lat, here.lon).elevation < SUNSET_ELEVATION);
      if (!this.modeTouched()) this.mode.set(this.sunDown() && this.hasNight() ? 'night' : autoMode(new Date(), this.seaTiles().length > 0));
      this.rank();
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  /** The phone's position once it is allowed, else home. Someone new is asked where they spend their days, before any permission. */
  private async whereFrom(): Promise<LatLon | 'ask' | null> {
    await this.anchors.load();
    const at = (await this.location.allowed()) ? await this.location.locate() : null;
    this.located.set(!!at);
    const home = this.anchors.get('home') ?? this.anchors.get('work');
    return at ?? (home ? { lat: home.lat, lon: home.lon } : this.anchors.started() || this.location.denied() ? null : 'ask');
  }

  /** Home was moved in the saved places: look from there, unless the phone's own position is in use. */
  async follow(): Promise<void> {
    const home = this.anchors.get('home') ?? this.anchors.get('work'), o = this.origin();
    if (!this.located() && home && (home.lat !== o.lat || home.lon !== o.lon)) await this.start({ lat: home.lat, lon: home.lon }, true);
  }

  /** Someone tapped the position button: only now may the phone ask for permission. */
  async locate(): Promise<LatLon | null> {
    const at = await this.location.locate();
    if (at) { this.located.set(true); await this.start(at, true); }
    return at;
  }

  /** Android home-screen widget reads this from Capacitor Preferences (SharedPreferences "CapacitorStorage"). */
  private async writeWidget(): Promise<void> {
    if (this.mode() !== 'sun') return;
    const best = this.best();
    const min = this.nearestMinutes();
    try {
      const { Preferences } = await import('@capacitor/preferences');
      const live = this.live();
      // the widget falls back to staleText once the live data behind the headline runs out
      const validUntilMs = live ? live.validFrom.getTime() + live.steps * live.stepMinutes * 60_000 : 0;
      await Preferences.set({ key: 'widget', value: JSON.stringify({
        headline: min !== null ? this.i18n.t('home.sunAway', { min }) : this.i18n.t(this.sunDown() ? 'home.sunDown' : 'home.noSun'),
        place: best ? best.spot.name.default : '', updatedAt: new Date().toISOString(), validUntilMs, staleText: this.i18n.t('widget.stale') }) });
    } catch { /* web without storage */ }
  }

  rank(): void {
    const live = this.live();
    this.expired.set(!!live && liveExpired(live, new Date()));
    if (!live || this.expired()) { this.recs.set([]); return; }
    this.recs.set(recommend({ mode: this.mode(), user: this.origin(), now: new Date(), spots: this.spots(), live, sea: this.seaTiles(), travel: this.travel, light: this.light() ?? undefined }));
    void this.writeWidget();
  }
}

/** Summer near the coast → sea; otherwise sun. */
export function autoMode(now: Date, coastal = false): Mode {
  const m = now.getUTCMonth() + 1;
  return coastal && m >= 6 && m <= 9 ? 'sea' : 'sun';
}

