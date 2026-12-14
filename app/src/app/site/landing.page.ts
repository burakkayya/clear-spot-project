import { ChangeDetectionStrategy, Component, inject, input, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BRAND_NAME } from '../core/brand';
import { I18nService, LANGS, type Lang } from '../core/i18n.service';
import { CITIES, cityName } from './cities';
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
        <ul class="cities">@for (c of cities; track c.slug) { <li><a [routerLink]="['/', lang(), c.slug]">{{ name(c) }}</a></li> }</ul>
      </section>
    </cs-site-shell>
  `,
  styleUrl: './site.scss',
})
export class LandingPage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(Seo);
  readonly lang = input<string>('tr');
  protected readonly cities = CITIES;
  protected readonly name = (c: (typeof CITIES)[number]) => cityName(c, this.lang());
  ngOnInit(): void {
    if ((LANGS as readonly string[]).includes(this.lang())) this.i18n.setLang(this.lang() as Lang, false);
    this.seo.set(`${BRAND_NAME} · ${this.i18n.t('site.tagline')}`, this.i18n.t('site.intro'), '', this.lang());
  }
}
