import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BRAND_NAME } from '../core/brand';
import { I18nService, LANG_NAMES, LANGS } from '../core/i18n.service';

/** Header/footer for the public site pages (same world as the app, reading layout). */
@Component({
  selector: 'cs-site-shell',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="bar"><a class="brand" [routerLink]="['/', lang()]">{{ brand }}</a>
      <a class="app" routerLink="/">{{ i18n.t('site.openMap') }}</a></header>
    <main class="site"><ng-content /></main>
    <footer class="foot">
      <nav class="langs" [attr.aria-label]="i18n.t('settings.lang')">
        @for (l of langs; track l) { <a [routerLink]="['/', l].concat(rest())" [attr.hreflang]="l" [attr.lang]="l" [class.on]="l === lang()">{{ names[l] }}</a> }
      </nav>
      <p>{{ i18n.t('footer.estimate') }} · <a routerLink="/sources">{{ i18n.t('footer.sources') }}</a></p>
    </footer>
  `,
  styles: `
    :host { display: block; min-height: 100dvh; background: var(--cs-ground); }
    .bar { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; max-width: 760px; margin-inline: auto; }
    .brand { font-family: var(--cs-display); font-weight: 700; font-size: var(--cs-t-lg); color: var(--cs-ink); text-decoration: none; }
    .app { display: inline-flex; align-items: center; min-height: 40px; padding-inline: 14px; border-radius: var(--cs-r-pill); background: var(--cs-sun); color: var(--cs-ink); font-weight: 700; text-decoration: none; }
    .site { max-width: 760px; margin-inline: auto; padding: 8px 20px 32px; display: grid; gap: var(--cs-gap-5); }
    .foot { max-width: 760px; margin-inline: auto; padding: 16px 20px 32px; color: var(--cs-ink-3); font-size: var(--cs-t-xs); display: grid; gap: 10px; border-block-start: 1px solid var(--cs-line); }
    .langs { display: flex; flex-wrap: wrap; gap: 6px 12px; } .langs a { color: var(--cs-ink-2); } .langs a.on { font-weight: 700; color: var(--cs-ink); }
    .foot a { color: inherit; }
  `,
})
export class SiteShellComponent {
  protected readonly i18n = inject(I18nService);
  readonly lang = input.required<string>();
  readonly rest = input<string[]>([]);
  protected readonly brand = BRAND_NAME;
  protected readonly langs = LANGS;
  protected readonly names = LANG_NAMES;
}
