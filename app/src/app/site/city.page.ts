import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, PendingTasks, PLATFORM_ID, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatLocal, liveData, liveExpired, neighborTiles, recommend, seaSummary, tileId, type IndexFile, type LiveTile, type ModelTile, type SeaTile, type SpotsTile } from '@clearspot/engine';
import { I18nService, LANGS, type Lang } from '../core/i18n.service';
import { formatStamp } from '../core/days';
import { istanbulDate } from '../core/istanbul';
import { modelValue } from '../core/place-data.service';
import { haversine } from './geo-util';
import { cityIn, cityName, citySlug, type City } from './cities';
import { Seo } from './seo';
import { SiteDataService } from './site-data.service';
import { SiteShellComponent } from './site-shell.component';

interface Row { id: string; name: string; meta: string; value: string }
interface Model { updated: string | null; heading: 'today' | 'tomorrow' | 'coves' | 'none'; rows: Row[] }
const WAVE_W: Record<string, number> = { glassy: 1, calm: 0.95, light: 0.75, wavy: 0.45, rough: 0 };

/** /:lang/:city (sun) and /:lang/:city/koylar (sea): built from the same tiles the app uses, prerendered daily. */
@Component({
  selector: 'cs-city-page',
  imports: [RouterLink, SiteShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <cs-site-shell [lang]="lang()" [rest]="rest()">
      @if (city(); as c) {
        <header class="hero"><h1>{{ title() }}</h1>
          <p class="lead">{{ i18n.t('site.desc', { city: inCity() }) }}</p>
          @if (model()?.updated; as u) { <p class="muted">{{ i18n.t('site.updated', { time: u }) }}</p> }
        </header>
        @if (model(); as m) {
          @if (m.rows.length) {
            <section class="card"><h2>{{ i18n.t('site.' + m.heading) }}</h2>
              <ol class="rank">
                @for (r of m.rows; track r.id; let i = $index) {
                  <li><span class="n num">{{ i + 1 }}</span><a [routerLink]="['/place', r.id]"><b>{{ r.name }}</b><small>{{ r.meta }}</small></a><span class="v num">{{ r.value }}</span></li>
                }
              </ol>
            </section>
          } @else { <p>{{ i18n.t('site.noData') }}</p> }
        }
        <nav class="more">
          @if (c.coastal && mode() === 'sun') { <a [routerLink]="['/', lang(), c.slug, 'koylar']">{{ i18n.t('site.covesTitle', { city: inCity() }) }}</a> }
          @if (mode() === 'coves') { <a [routerLink]="['/', lang(), c.slug]">{{ i18n.t('site.cityTitle', { city: inCity() }) }}</a> }
          <a [routerLink]="['/', lang(), 'iklim', c.slug]">{{ i18n.t('site.climateTitle', { city: inCity() }) }}</a>
        </nav>
        <p class="cta"><a class="btn primary" routerLink="/">{{ i18n.t('site.appCta') }}</a></p>
      }
    </cs-site-shell>
  `,
  styleUrl: './site.scss',
})
export class CityPage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly site = inject(SiteDataService);
  private readonly seo = inject(Seo);
  private readonly tasks = inject(PendingTasks);
  private readonly route = inject(ActivatedRoute);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly lang = input<string>('tr');
  readonly city_ = input<string>('', { alias: 'city' });
  protected readonly mode = signal<'sun' | 'coves'>('sun');
  protected readonly city = computed<City | null>(() => citySlug(this.city_()));
  protected readonly inCity = computed(() => (this.city() ? cityIn(this.city()!, this.lang()) : ''));
  protected readonly title = computed(() => this.i18n.t(this.mode() === 'coves' ? 'site.covesTitle' : 'site.cityTitle', { city: this.inCity() }));
  protected readonly rest = computed(() => [this.city_(), ...(this.mode() === 'coves' ? ['koylar'] : [])]);
  protected readonly model = signal<Model | null>(null);

  async ngOnInit(): Promise<void> {
    if ((LANGS as readonly string[]).includes(this.lang())) this.i18n.setLang(this.lang() as Lang, false);
    this.mode.set(this.route.snapshot.data['mode'] === 'coves' ? 'coves' : 'sun');
    const c = this.city();
    if (!c) return;
    this.seo.set(this.title(), this.i18n.t('site.desc', { city: this.inCity() }), `/${this.rest().join('/')}`, this.lang());
    // PendingTasks makes prerendering wait for the data before writing the HTML
    const done = this.tasks.add();
    try { this.model.set(await this.site.model(`city:${this.lang()}:${this.rest().join('/')}`, () => this.build(c))); } finally { done(); }
    // the prerendered rows are from build time: recompute from today's tiles in the browser (spec §7.6)
    if (this.browser) {
      const fresh = await this.build(c).catch(() => null);
      if (fresh && (fresh.rows.length || !this.model()?.rows.length)) this.model.set(fresh);
    }
  }

  private async build(c: City): Promise<Model> {
    const idx = await this.site.json<IndexFile>('v1/index.json');
    if (!idx) return { updated: null, heading: 'none', rows: [] };
    const t0 = tileId(c.lat, c.lon);
    const tiles = [t0, ...neighborTiles(t0)].filter((t) => idx.tiles[t]);
    const get = async <T>(p: string) => this.site.json<T>(p);
    const name = (s: { name: Record<string, string | undefined> }) => s.name[this.lang() === 'zh-Hans' ? 'zh' : this.lang()] ?? s.name['default']!;
    const loc = this.i18n.locale();
    if (this.mode() === 'coves') {
      const seas = (await Promise.all(tiles.filter((t) => idx.tiles[t].sea).map((t) => get<SeaTile>(`v1/sea/${t}.json.gz`)))).filter((x): x is SeaTile => !!x);
      const spots = (await Promise.all(tiles.filter((t) => idx.tiles[t].static).map((t) => get<SpotsTile>(`v1/static/${t}/spots.json.gz`)))).flatMap((x) => x?.spots ?? []);
      const at = new Date(Math.max(Date.now(), Date.parse(new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10) + 'T07:00:00Z')));
      const rows = spots.filter((s) => s.sea && haversine(c.lat, c.lon, s.lat, s.lon) <= 40).flatMap((s) => {
        const tile = seas.find((x) => x.spots[s.id]);
        if (!tile) return [];
        const sum = seaSummary(tile.spots[s.id], tile.hours, at);
        return [{ s, sum, score: sum.clarity * WAVE_W[sum.cls] }];
      }).filter((x) => x.sum.cls !== 'rough').sort((a, b) => b.score - a.score).slice(0, 8)
        .map(({ s, sum }) => ({ id: s.id, name: name(s as any), meta: `${this.i18n.t(sum.lineKeys[1].replace('sea.wave.', 'sea.wave.'))} · ${this.i18n.t('sea.waveH', { h: sum.hs.toFixed(1) })}`, value: this.i18n.t(sum.lineKeys[0]) }));
      return { updated: seas[0] ? formatStamp(new Date(seas[0].issuedAt), loc) : null, heading: 'coves', rows };
    }
    const lives = (await Promise.all(tiles.filter((t) => idx.tiles[t].live).map((t) => get<LiveTile>(`v1/live/${t}.json.gz`)))).filter((x): x is LiveTile => !!x);
    const spots = (await Promise.all(tiles.filter((t) => idx.tiles[t].static).map((t) => get<SpotsTile>(`v1/static/${t}/spots.json.gz`)))).flatMap((x) => x?.spots ?? [])
      .filter((s) => !s.sea && haversine(c.lat, c.lon, s.lat, s.lon) <= 35);
    const updated = lives[0] ? formatStamp(new Date(lives[0].issuedAt), loc) : null;
    const live = lives.length ? liveData(lives) : null;
    if (live && spots.length && !liveExpired(live, new Date())) {
      const recs = recommend({ mode: 'sun', user: { lat: c.lat, lon: c.lon }, now: new Date(), spots, live }).filter((r) => r.sunnyMinutes > 0).slice(0, 8);
      if (recs.length) return { updated, heading: 'today', rows: recs.map((r) => ({ id: r.spot.id, name: name(r.spot as any),
        meta: `${this.i18n.t('kind.' + r.spot.kind)} · ${this.i18n.t('home.travel', { range: this.i18n.range(r.travelMin[0], r.travelMin[1]) })}`,
        value: r.window ? this.i18n.range(formatLocal(r.window[0], loc), formatLocal(r.window[1], loc)) : this.i18n.t('pct', { p: Math.round(r.prob * 100) }) })) };
    }
    const model = idx.tiles[t0]?.model ? await get<ModelTile>(`v1/model/${t0}.json.gz`) : null;
    const tomorrow = model ? model.blocks.dates.indexOf(istanbulDate(new Date(Date.now() + 86_400_000))) : -1;
    if (!model || !spots.length || tomorrow < 0) return { updated, heading: 'none', rows: [] };
    const parts = ['morning', 'noon', 'afternoon'] as const;
    const rows = spots.slice().sort((a, b) => b.quality - a.quality).slice(0, 40).map((s) => {
      const vals = parts.map((_, p) => modelValue(model, 'blocks', 'sunProb', tomorrow * 3 + p, s.lat, s.lon));
      const best = vals.reduce((bi, v, i) => (v > vals[bi] ? i : bi), 0);
      return { s, best, v: vals[best] };
    }).filter((x) => Number.isFinite(x.v)).sort((a, b) => b.v - a.v).slice(0, 8);
    return { updated, heading: 'tomorrow', rows: rows.map(({ s, best, v }) => ({ id: s.id, name: name(s as any), meta: `${this.i18n.t('kind.' + s.kind)} · ${this.i18n.t('parts.' + parts[best])}`, value: this.i18n.t('pct', { p: Math.round(v) }) })) };
  }
}
