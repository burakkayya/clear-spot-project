import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** The next hours as 15-minute columns, filled by the probability of light. */
@Component({
  selector: 'cs-light-ribbon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="cells" role="img" [attr.aria-label]="label()">
    @for (c of cells(); track $index) { <span class="cell" [style.--p]="c"></span> }
  </div>`,
  styles: `
    :host { display: block; --lit: var(--cs-sun); }
    :host(.sea) { --lit: var(--cs-sea); } :host(.night) { --lit: var(--cs-night); } :host(.shade) { --lit: var(--cs-shade); } :host(.wind) { --lit: var(--cs-wind); }
    .cells { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; align-items: end; gap: 3px; height: 64px; }
    /* each quarter hour stands as tall as its chance of light; the fill rises inside a full-height track */
    .cell { height: 100%; border-radius: 6px; background: linear-gradient(to top, var(--lit) calc(var(--p) * 100%), var(--cs-track) calc(var(--p) * 100%)); }
  `,
  host: { '[class]': 'mode()' },
})
export class LightRibbonComponent {
  readonly probs = input<number[]>([]);
  readonly mode = input<'sun' | 'shade' | 'sea' | 'wind' | 'night'>('sun');
  readonly label = input('');
  protected readonly cells = computed(() => this.probs().map((p) => Math.max(0, Math.min(1, p))));
}
