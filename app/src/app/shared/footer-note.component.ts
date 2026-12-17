import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../core/i18n.service';

/** The single place (besides the terms) where we say the information is a forecast. */
@Component({
  selector: 'cs-footer-note',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p>{{ i18n.t('footer.estimate') }} · <a routerLink="/sources">{{ i18n.t('footer.sources') }}</a></p>`,
  styles: ':host{display:block} p{font-size:var(--cs-t-xs);color:var(--cs-ink-3);padding-block:var(--cs-gap-3) 0} a{color:inherit}',
})
export class FooterNoteComponent {
  protected readonly i18n = inject(I18nService);
}
