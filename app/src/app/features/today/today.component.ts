import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatLocal } from '@clearspot/engine';
import { spotName } from '../../core/day-plan';
import { I18nService } from '../../core/i18n.service';
import { istanbulStamp } from '../../core/istanbul';
import { TodayService } from '../../core/today.service';
import { IconComponent } from '../../shared/icon.component';

/** When to go out near home and work: a time, a place, how to get there. */
@Component({
  selector: 'cs-today',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ul [attr.aria-label]="i18n.t('day.best')" data-testid="today">
    @for (l of lines(); track l.role) {
      <li><a [routerLink]="['/place', l.id]" [queryParams]="{ at: l.at }">
        <span class="when">{{ l.day }} <b class="num">{{ l.span }}</b></span>
        <span class="where">@if (l.role !== 'here') { <cs-icon [name]="l.role" [size]="15" /><span class="visually-hidden">{{ i18n.t('anchor.' + l.role) }}</span> }<span class="name">{{ l.place }}</span></span>
        <span class="way"><cs-icon [name]="l.reach" [size]="15" /><span class="num">{{ l.way }}</span></span>
      </a></li>
    }
  </ul>`,
  styles: `
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: var(--cs-gap-2); }
    a { display: grid; gap: 1px; padding: 10px 16px 11px; border-radius: 22px; background: var(--cs-veil); text-decoration: none; transition: background-color 160ms var(--cs-ease); }
    a:hover { background: var(--cs-veil-2); }
    .when { font-size: var(--cs-t-sm); white-space: nowrap; } .when b { font-size: var(--cs-t-md); letter-spacing: -0.015em; }
    .where, .way { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: var(--cs-t-sm); color: var(--cs-ink-2); }
    .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .way { font-size: var(--cs-t-xs); white-space: nowrap; }
    /* a single place has room for one row of facts */
    li:only-child a { grid-template-columns: 1fr auto; column-gap: 12px; } li:only-child .when { grid-column: 1 / -1; }
  `,
})
export class TodayComponent {
  protected readonly i18n = inject(I18nService);
  private readonly today = inject(TodayService);
  protected readonly lines = computed(() => {
    const loc = this.i18n.locale();
    return this.today.next().map((p) => ({
      role: p.anchor.role, id: p.spot.id, at: istanbulStamp(p.from), day: this.i18n.t(`day.${p.day}`), reach: p.reach,
      span: this.i18n.range(formatLocal(p.from, loc), formatLocal(p.to, loc)),
      place: spotName(p.spot.name, this.i18n.lang()), way: this.i18n.t(`day.${p.reach}`, { min: p.minutes }),
    }));
  });
}
