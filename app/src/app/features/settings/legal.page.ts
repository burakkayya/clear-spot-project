import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../../shared/icon.component';
import { renderMarkdown } from '../../shared/markdown';
import privacyEn from '../../../legal/privacy.en.md';
import privacyTr from '../../../legal/privacy.tr.md';
import termsEn from '../../../legal/terms.en.md';
import termsTr from '../../../legal/terms.tr.md';

const DOCS: Record<string, Record<'tr' | 'en', string>> = { terms: { tr: termsTr, en: termsEn }, privacy: { tr: privacyTr, en: privacyEn } };

/** Legal texts exist in Turkish and English (drafts pending legal review); other languages show English. */
@Component({
  selector: 'cs-legal',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page"><div class="inner">
      <div class="page-head"><a class="back" routerLink="/settings" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a></div>
      <article class="card prose" [attr.lang]="docLang()" [attr.dir]="'ltr'" [innerHTML]="html()"></article>
    </div></main>
  `,
})
export class LegalPage {
  protected readonly i18n = inject(I18nService);
  readonly doc = input<string>('terms');
  protected readonly docLang = computed(() => (this.i18n.lang() === 'tr' ? 'tr' : 'en'));
  protected readonly html = computed(() => renderMarkdown((DOCS[this.doc()] ?? DOCS['terms'])[this.docLang()]));
}
