import { ChangeDetectionStrategy, Component, inject, input, OnInit, PendingTasks, signal } from '@angular/core';
import type { IndexFile } from '@clearspot/engine';
import { RouterLink } from '@angular/router';
import { BRAND_NAME } from '../core/brand';
import { I18nService, LANGS, type Lang } from '../core/i18n.service';
import { citiesWithData, citySlug, cityName, type City } from './cities';
import { SiteDataService } from './site-data.service';
import { Seo } from './seo';
import { SiteShellComponent } from './site-shell.component';

@Component({
  selector: 'cs-landing',
  imports: [RouterLink, SiteShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <cs-site-shell [lang]="lang()">
      <header class="hero"><h1>{{ i18n.t('site.tagline') }}</h1><p class="lead">{{ i18n.t('site.intro') }}</p>
        <p class="cta"><a class="btn primary" routerLink="/">{{ i18n.t('site.openMap') }}</a></p></header>
      <section><h2>{{ i18n.t('site.cities') }}</h2>
        <ul class="cities">@for (c of cities(); track c.slug) { <li><a [routerLink]="['/', lang(), c.slug]">{{ name(c) }}</a></li> }</ul>
      </section>
    </cs-site-shell>
  `,
  styleUrl: './site.scss',
})
export class LandingPage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(Seo);
  readonly lang = input<string>('tr');
  private readonly site = inject(SiteDataService);
  private readonly tasks = inject(PendingTasks);
  protected readonly cities = signal<City[]>([]);
  protected readonly name = (c: City) => cityName(c, this.lang());
  async ngOnInit(): Promise<void> {
    if ((LANGS as readonly string[]).includes(this.lang())) this.i18n.setLang(this.lang() as Lang, false);
    this.seo.set(`${BRAND_NAME} · ${this.i18n.t('site.tagline')}`, this.i18n.t('site.intro'), '', this.lang());
    const done = this.tasks.add();
    try {
      const slugs = await this.site.model('cities', async () => citiesWithData(await this.site.json<IndexFile>('v1/index.json')).map((c) => c.slug));
      this.cities.set(slugs.map(citySlug).filter((c): c is City => !!c));
    } finally { done(); }
  }
}
