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
    <header class="bar" [class.wide]="wide()"><a class="brand" [routerLink]="['/', lang()]">{{ brand }}</a>
      <a class="app" routerLink="/">{{ i18n.t('site.openMap') }}</a></header>
    <main class="site" [class.wide]="wide()"><ng-content /></main>
    <footer class="foot">
      <nav class="langs" [attr.aria-label]="i18n.t('settings.lang')">
        @for (l of langs; track l) { <a [routerLink]="['/', l].concat(rest())" [attr.hreflang]="l" [attr.lang]="l" [class.on]="l === lang()">{{ names[l] }}</a> }
      </nav>
      <p>{{ i18n.t('footer.estimate') }} · <a routerLink="/sources">{{ i18n.t('footer.sources') }}</a></p>
    </footer>
  `,
  styles: `
    :host { display: block; min-height: 100dvh; }
    .bar { position: relative; z-index: 4; display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: calc(env(safe-area-inset-top) + 16px) 24px 16px; max-width: 860px; margin-inline: auto; }
    .bar.wide { position: absolute; inset-inline: 0; top: 0; max-width: min(1400px, 100vw); }
    .brand { display: inline-flex; align-items: center; min-height: 48px; font-weight: 700; font-size: var(--cs-t-lg); letter-spacing: -0.03em; text-decoration: none; }
    .app { display: inline-flex; align-items: center; min-height: 48px; padding-inline: 20px; border-radius: var(--cs-r-pill); background: var(--cs-solid); color: var(--cs-ink); font-weight: 600; text-decoration: none; transition: background-color 160ms; }
    .app:hover { background: var(--cs-solid-2); }
    .site { max-width: 860px; margin-inline: auto; padding: 8px 24px 48px; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--cs-gap-5); }
    .site.wide { max-width: none; padding: 0; gap: 0; display: block; }
    .foot { max-width: 1240px; margin-inline: auto; padding: 24px 24px 40px; color: var(--cs-ink-3); font-size: var(--cs-t-sm); display: grid; gap: 14px; }
    .langs { display: flex; flex-wrap: wrap; gap: 0 18px; } .langs a { display: inline-flex; align-items: center; min-height: 44px; color: var(--cs-ink-2); text-decoration: none; } .langs a:hover { text-decoration: underline; } .langs a.on { font-weight: 700; color: var(--cs-ink); }
    .foot a { color: inherit; }
  `,
})
export class SiteShellComponent {
  protected readonly i18n = inject(I18nService);
  readonly lang = input.required<string>();
  readonly rest = input<string[]>([]);
  /** Full-bleed content that starts behind the header. */
  readonly wide = input(false);
  protected readonly brand = BRAND_NAME;
  protected readonly langs = LANGS;
  protected readonly names = LANG_NAMES;
}
