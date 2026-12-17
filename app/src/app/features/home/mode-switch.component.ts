import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import type { Mode } from '@clearspot/engine';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'cs-mode-switch',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="seg" role="radiogroup" [attr.aria-label]="i18n.t('mode.label')">
    @for (m of modes; track m.id) {
      <button type="button" role="radio" [attr.aria-checked]="mode() === m.id" [attr.aria-label]="i18n.t('mode.' + m.id)" [class.on]="mode() === m.id"
        [class]="m.id" (click)="modeChange.emit(m.id)">
        <cs-icon [name]="m.icon" [size]="18" /><span class="lbl" aria-hidden="true">{{ i18n.t('mode.' + m.id) }}</span>
      </button>
    }
  </div>`,
  styles: `
    :host { display: block; inline-size: 100%; container-type: inline-size; }
    .seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: var(--cs-r-pill); background: var(--cs-card); box-shadow: var(--cs-shadow-sm); max-inline-size: 100%; }
    button { display: inline-flex; align-items: center; gap: 6px; border: 0; background: transparent; padding: 8px 12px; border-radius: var(--cs-r-pill); white-space: nowrap;
      font-size: var(--cs-t-sm); font-weight: 600; color: var(--cs-ink-2); cursor: pointer; transition: background-color 180ms var(--cs-ease), color 180ms var(--cs-ease); min-height: 40px; }
    button:hover { color: var(--cs-ink); background: var(--cs-ground-2); }
    button.on.sun { background: var(--cs-sun); color: #2a241c; }
    button.on.shade { background: var(--cs-shade); color: #fff; }
    button.on.wind { background: var(--cs-wind); color: #fff; }
    /* Five modes on a phone: the chosen one keeps its word, the rest stay as icons (each still announced by name). */
    @container (max-width: 520px) {
      .seg { display: flex; inline-size: 100%; justify-content: space-between; }
      button { padding: 8px 10px; flex: none; }
      button:not(.on) .lbl { display: none; }
    }
    button.on.sea { background: var(--cs-sea); color: #fff; }
    button.on.night { background: var(--cs-night); color: #f4efe2; }
  `,
})
export class ModeSwitchComponent {
  protected readonly i18n = inject(I18nService);
  readonly mode = input.required<Mode>();
  readonly modeChange = output<Mode>();
  protected readonly modes: { id: Mode; icon: string }[] = [
    { id: 'sun', icon: 'sun' }, { id: 'shade', icon: 'tree' }, { id: 'sea', icon: 'waves' }, { id: 'wind', icon: 'wind' }, { id: 'night', icon: 'moon' },
  ];
}
