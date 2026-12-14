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
      <button type="button" role="radio" [attr.aria-checked]="mode() === m.id" [class.on]="mode() === m.id" [class]="m.id" (click)="modeChange.emit(m.id)">
        <cs-icon [name]="m.icon" [size]="18" /><span>{{ i18n.t('mode.' + m.id) }}</span>
      </button>
    }
  </div>`,
  styles: `
    .seg { display: inline-grid; grid-auto-flow: column; gap: 2px; padding: 3px; border-radius: var(--cs-r-pill); background: var(--cs-card); box-shadow: var(--cs-shadow-sm); }
    button { display: inline-flex; align-items: center; gap: 6px; border: 0; background: transparent; padding: 8px 14px; border-radius: var(--cs-r-pill);
      font-size: var(--cs-t-sm); font-weight: 600; color: var(--cs-ink-2); cursor: pointer; transition: background-color 180ms var(--cs-ease), color 180ms var(--cs-ease); min-height: 40px; }
    button:hover { color: var(--cs-ink); background: var(--cs-ground-2); }
    button.on.sun { background: var(--cs-sun); color: var(--cs-ink); }
    button.on.sea { background: var(--cs-sea); color: #fff; }
    button.on.night { background: var(--cs-night); color: #f4efe2; }
  `,
})
export class ModeSwitchComponent {
  protected readonly i18n = inject(I18nService);
  readonly mode = input.required<Mode>();
  readonly modeChange = output<Mode>();
  protected readonly modes: { id: Mode; icon: string }[] = [{ id: 'sun', icon: 'sun' }, { id: 'sea', icon: 'waves' }, { id: 'night', icon: 'moon' }];
}
