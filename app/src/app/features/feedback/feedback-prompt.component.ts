import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { FeedbackService } from '../../core/feedback.service';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'cs-feedback-prompt',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (fb.pending()) {
    <div class="fb" role="group" [attr.aria-label]="i18n.t('feedback.q')">
      <p>{{ i18n.t('feedback.q') }}</p>
      <button type="button" (click)="fb.answer('up')" [attr.aria-label]="i18n.t('feedback.yes')"><cs-icon name="thumbUp" /><span>{{ i18n.t('feedback.yes') }}</span></button>
      <button type="button" (click)="fb.answer('down')" [attr.aria-label]="i18n.t('feedback.no')"><cs-icon name="thumbDown" /><span>{{ i18n.t('feedback.no') }}</span></button>
    </div>
  }`,
  styles: `
    .fb { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 8px 8px 18px; border-radius: var(--cs-r-card); background: var(--cs-veil-2); }
    p { flex: 1; font-weight: 600; font-size: var(--cs-t-sm); }
    button { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding-inline: 12px; border-radius: var(--cs-r-pill); border: 0; background: var(--cs-solid); cursor: pointer; font-weight: 600; font-size: var(--cs-t-sm); }
    button:hover { background: var(--cs-solid-2); }
  `,
})
export class FeedbackPromptComponent implements OnInit {
  protected readonly fb = inject(FeedbackService);
  protected readonly i18n = inject(I18nService);
  ngOnInit(): void { this.fb.check(); }
}
