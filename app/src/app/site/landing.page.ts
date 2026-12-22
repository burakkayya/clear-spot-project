import { isPlatformBrowser } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, OnInit, PendingTasks, PLATFORM_ID, computed, signal, viewChildren } from '@angular/core';
import { formatLocal, type IndexFile, type Mode } from '@clearspot/engine';
import { RouterLink } from '@angular/router';
import { BRAND_NAME } from '../core/brand';
import { I18nService, LANGS, type Lang } from '../core/i18n.service';
import { ThemeService } from '../core/theme.service';
import { ModeSwitchComponent } from '../features/home/mode-switch.component';
import type { SceneLive } from '../scene/live-effects';
import { SceneComponent } from '../scene/scene.component';
import { SunArcComponent } from '../shared/sun-arc.component';
import { citiesWithData, citySlug, cityName, type City } from './cities';
import { momentAt } from './day-scroll';
import { SiteDataService } from './site-data.service';
import { Seo } from './seo';
import { SiteShellComponent } from './site-shell.component';

/** /:lang — one summer day over Ölüdeniz: scrolling moves the real sun, and each part of the day shows what the app finds in it. */
@Component({
  selector: 'cs-landing',
  imports: [RouterLink, SiteShellComponent, SceneComponent, ModeSwitchComponent, SunArcComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <cs-site-shell [lang]="lang()" [wide]="true">
      <div class="day">
        <div class="stage">
          <cs-sun-arc aria-hidden="true" [place]="place" [at]="at()" [bare]="true" [mode]="dark() ? 'night' : 'sun'" />
          @defer (on idle) { <cs-scene [center]="place" [now]="at()" [live]="air" [quiet]="true" [zoom]="false" [south]="true" /> }
          <p class="where num">Ölüdeniz · {{ when() }}</p>
          <div class="dock" [class.shown]="step() > 0"><cs-mode-switch [mode]="modes[max(0, step() - 1)]" (modeChange)="go($event)" /></div>
        </div>
        <div class="story">
          <header #part class="part first">
            <h1>{{ i18n.t('site.tagline') }}</h1>
            <p>{{ i18n.t('site.intro') }}</p>
            <a class="btn primary" routerLink="/">{{ i18n.t('site.openMap') }}</a>
          </header>
          @for (m of modes; track m) {
            <section #part class="part"><h2>{{ i18n.t('land.' + m + '.t') }}</h2><p>{{ i18n.t('land.' + m + '.b') }}</p></section>
          }
        </div>
      </div>
      <section #part class="how"><h2>{{ i18n.t('land.how') }}</h2>
        <ol>@for (k of [1, 2, 3]; track k) { <li>{{ i18n.t('land.how' + k) }}</li> }</ol></section>
      @if (cities().length) {
        <section class="towns"><h2>{{ i18n.t('site.cities') }}</h2>
          <ul>@for (c of cities(); track c.slug) { <li><a [routerLink]="['/', lang(), c.slug]">{{ name(c) }}</a></li> }</ul></section>
      }
      <section #part class="end"><cs-sun-arc aria-hidden="true" [place]="place" [at]="at()" [bare]="true" [mode]="dark() ? 'night' : 'sun'" /><h2>{{ i18n.t('land.end') }}</h2><a class="btn primary" routerLink="/">{{ i18n.t('site.openMap') }}</a></section>
    </cs-site-shell>
  `,
  styleUrl: './landing.page.scss',
})
export class LandingPage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(Seo);
  private readonly themes = inject(ThemeService);
  readonly lang = input<string>('tr');
  private readonly site = inject(SiteDataService);
  private readonly tasks = inject(PendingTasks);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly parts = viewChildren<ElementRef<HTMLElement>>('part');
  protected readonly max = Math.max;
  protected readonly modes: Mode[] = ['sun', 'shade', 'sea', 'wind', 'night'];
  protected readonly place = { lat: 36.5495, lon: 29.1145 };
  protected readonly air: SceneLive = { sea: { cls: 'light', swellH: 0.4, windSeaH: 0.2, periodS: 6, dirDeg: 200, clarity: 90, foam: 0.05, depthM: 4 }, precipRateX10: 0, precipType: 0, windMs: 4, windFromDeg: 230, sunProb: 0.9 };
  protected readonly at = signal(momentAt(0));
  /** Which part of the page is being read (0 = opening). */
  protected readonly step = signal(0);
  protected readonly dark = computed(() => this.themes.theme() === 'dark' && !!this.themes.moment());
  protected readonly when = computed(() => `${new Intl.DateTimeFormat(this.i18n.locale(), { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }).format(this.at())} ${formatLocal(this.at(), this.i18n.locale())}`);
  protected readonly cities = signal<City[]>([]);
  protected readonly name = (c: City) => cityName(c, this.lang());

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => this.themes.moment.set(null));
    afterNextRender(() => {
      let raf = 0;
      const on = () => { raf ||= requestAnimationFrame(() => { raf = 0; this.read(); }); };
      addEventListener('scroll', on, { passive: true });
      addEventListener('resize', on, { passive: true });
      destroy.onDestroy(() => { cancelAnimationFrame(raf); removeEventListener('scroll', on); removeEventListener('resize', on); });
      this.read();
    });
  }

  async ngOnInit(): Promise<void> {
    if (this.browser) this.themes.moment.set({ at: this.at(), place: this.place, ownSun: true });
    if ((LANGS as readonly string[]).includes(this.lang())) this.i18n.setLang(this.lang() as Lang, false);
    this.seo.set(`${BRAND_NAME} · ${this.i18n.t('site.tagline')}`, this.i18n.t('site.intro'), '', this.lang());
    const done = this.tasks.add();
    try {
      const slugs = await this.site.model('cities', async () => citiesWithData(await this.site.json<IndexFile>('v1/index.json')).map((c) => c.slug));
      this.cities.set(slugs.map(citySlug).filter((c): c is City => !!c));
    } finally { done(); }
  }

  /** Reading position → hour of the day: each part owns an hour, and the sun travels between them. */
  private read(): void {
    const mid = innerHeight * 0.6, tops = this.parts().map((p) => p.nativeElement.getBoundingClientRect().top);
    const i = Math.max(0, tops.filter((t) => t <= mid).length - 1);
    const next = tops[i + 1];
    // the page may end before the last part reaches the reading line
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const p = end ? tops.length - 1 : next === undefined || scrollY < 4 ? i : i + Math.max(0, Math.min(1, (mid - tops[i]) / (next - tops[i])));
    this.step.set(Math.min(i, this.modes.length));
    const at = momentAt(p);
    if (at.getTime() === this.at().getTime()) return;
    this.at.set(at);
    this.themes.moment.set({ at, place: this.place, ownSun: true });
  }

  protected go(m: Mode): void {
    const el = this.parts()[this.modes.indexOf(m) + 1]?.nativeElement;
    el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
}
