import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, PendingTasks, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { tileId, type ClimateTile, type SpotsTile } from '@clearspot/engine';
import { I18nService, LANGS, type Lang } from '../core/i18n.service';
import { cityIn, citySlug, type City } from './cities';
import { Seo } from './seo';
import { SiteDataService } from './site-data.service';
import { SiteShellComponent } from './site-shell.component';

interface Month { label: string; sun: number; calm: number | null }
interface Model { months: Month[]; flex: { id: string; name: string; summer: number }[]; source: string | null }

/** /:lang/iklim/:city — month-by-month sun and calm-sea shares for planning weeks ahead. */
@Component({
  selector: 'cs-climate-page',
  imports: [RouterLink, SiteShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <cs-site-shell [lang]="lang()" [rest]="['iklim', city_()]">
      @if (city(); as c) {
        <header class="hero"><h1>{{ i18n.t('site.climateTitle', { city: inCity() }) }}</h1><p class="lead">{{ i18n.t('site.climateLead') }}</p></header>
        @if (model(); as m) {
          @if (m.months.length) {
            <section class="card">
              <p class="legend"><span><i></i>{{ i18n.t('site.sunnyShare') }}</span>@if (c.coastal) { <span><i class="sea"></i>{{ i18n.t('site.calmShare') }}</span> }</p>
              <ul class="months">
                @for (mo of m.months; track mo.label) {
                  <li><span>{{ mo.label }}</span><span class="bar"><span [style.inline-size.%]="mo.sun"></span></span><b class="num">{{ i18n.t('pct', { p: mo.sun }) }}</b>
                    @if (mo.calm !== null) { <span class="bar sea"><span [style.inline-size.%]="mo.calm"></span></span><b class="num">{{ i18n.t('pct', { p: mo.calm }) }}</b> }</li>
                }
              </ul>
              <p class="muted">{{ i18n.t('site.climateSource') }}</p>
            </section>
          } @else { <p>{{ i18n.t('site.noData') }}</p> }
          @if (m.flex.length) {
            <section class="card"><h2>{{ i18n.t('site.flex') }}</h2>
              <ol class="rank">@for (f of m.flex; track f.id; let i = $index) {
                <li><span class="n num">{{ i + 1 }}</span><a [routerLink]="['/place', f.id]"><b>{{ f.name }}</b></a><span class="v num">{{ i18n.t('pct', { p: f.summer }) }}</span></li> }</ol>
            </section>
          }
        }
        <p class="cta"><a class="btn primary" routerLink="/">{{ i18n.t('site.appCta') }}</a></p>
      }
    </cs-site-shell>
  `,
  styleUrl: './site.scss',
})
export class ClimatePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly site = inject(SiteDataService);
  private readonly seo = inject(Seo);
  private readonly tasks = inject(PendingTasks);
  readonly lang = input<string>('tr');
  readonly city_ = input<string>('', { alias: 'city' });
  protected readonly city = computed<City | null>(() => citySlug(this.city_()));
  protected readonly inCity = computed(() => (this.city() ? cityIn(this.city()!, this.lang()) : ''));
  protected readonly model = signal<Model | null>(null);

  async ngOnInit(): Promise<void> {
    if ((LANGS as readonly string[]).includes(this.lang())) this.i18n.setLang(this.lang() as Lang, false);
    const c = this.city();
    if (!c) return;
    this.seo.set(this.i18n.t('site.climateTitle', { city: this.inCity() }), this.i18n.t('site.climateLead'), `/iklim/${c.slug}`, this.lang());
    // PendingTasks makes prerendering wait for the data before writing the HTML
    const done = this.tasks.add();
    try { this.model.set(await this.site.model(`climate:${this.lang()}:${c.slug}`, () => this.build(c))); } finally { done(); }
  }

  private async build(c: City): Promise<Model> {
    const t = tileId(c.lat, c.lon);
    const clim = await this.site.json<ClimateTile>(`v1/climate/${t}.json.gz`);
    if (!clim) return { months: [], flex: [], source: null };
    const fmt = new Intl.DateTimeFormat(this.i18n.locale(), { month: 'long', timeZone: 'UTC' });
    const months = clim.months.map((m, k) => ({ label: fmt.format(new Date(Date.UTC(2026, k, 15))), sun: Math.round(m.sunnyHoursFrac * 100),
      calm: c.coastal && m.waveCalmFrac !== undefined ? Math.round(m.waveCalmFrac * 100) : null }));
    const spots = (await this.site.json<SpotsTile>(`v1/static/${t}/spots.json.gz`))?.spots ?? [];
    const flex = Object.entries(clim.spots ?? {}).map(([id, v]) => ({ id, name: spots.find((s) => s.id === id)?.name.default ?? id,
      summer: Math.round((v.flex.slice(5, 9).reduce((a, b) => a + b, 0) / 4) * 100) })).sort((a, b) => b.summer - a.summer).slice(0, 8);
    return { months, flex, source: clim.source };
  }
}
