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
    :host { display: block; inline-size: 100%; }
    .seg { display: flex; gap: 2px; padding: 5px; border-radius: var(--cs-r-pill); background: var(--cs-solid); box-shadow: var(--cs-float); }
    button { flex: 1 1 52px; min-inline-size: 0; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 52px; padding: 0 10px; border: 0; border-radius: var(--cs-r-pill);
      background: transparent; color: var(--cs-ink-2); font-size: var(--cs-t-sm); font-weight: 600; white-space: nowrap; cursor: pointer; transition: flex-grow 320ms var(--cs-ease), background-color 200ms, color 200ms; }
    button:hover { background: var(--cs-solid-2); color: var(--cs-ink); }
    button.on { flex: 1 0 auto; padding-inline: 18px; background: var(--cs-pill); --a: var(--cs-sun); color: var(--a); }
    button.on.shade { --a: var(--cs-shade); } button.on.sea { --a: var(--cs-sea); } button.on.wind { --a: var(--cs-wind); } button.on.night { --a: var(--cs-night); }
    :host-context([data-theme='dark']) button.on { color: var(--cs-on-pill); }
    /* the chosen mode keeps its word; on a phone the rest stay icons (each still announced by name) */
    @media (max-width: 899px) { button:not(.on) .lbl { display: none; } }
    @media (min-width: 900px) { button { padding-inline: 18px; } }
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
