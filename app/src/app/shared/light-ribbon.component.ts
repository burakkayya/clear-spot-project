import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** The signature move: the stay as 15-minute cells lit by probability (sun yellow, or turquoise depth for sea). */
@Component({
  selector: 'cs-light-ribbon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="cells" role="img" [attr.aria-label]="label()">
    @for (c of cells(); track $index) { <span class="cell" [style.--p]="c"></span> }
  </div>`,
  styles: `
    :host { display: block; }
    .cells { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 3px; height: 14px; }
    .cell { border-radius: 4px; background: color-mix(in oklab, var(--lit) calc(var(--p) * 100%), var(--unlit)); }
    :host { --lit: var(--cs-sun); --unlit: #e6dccb; }
    :host(.sea) { --lit: var(--cs-sea); --unlit: #dfe7e2; }
    :host(.night) { --lit: var(--cs-night); --unlit: #dcd8e6; }
    :host(.shade) { --lit: var(--cs-shade); --unlit: #e3e4d2; }
    :host(.wind) { --lit: var(--cs-wind); --unlit: #eadccf; }
    :host-context([data-theme='dark']) { --unlit: #3a342a; }
    :host-context([dir='rtl']) .cells { direction: rtl; }
  `,
  host: { '[class]': 'mode()' },
})
export class LightRibbonComponent {
  readonly probs = input<number[]>([]);
  readonly mode = input<'sun' | 'shade' | 'sea' | 'wind' | 'night'>('sun');
  readonly label = input('');
  protected readonly cells = computed(() => this.probs().map((p) => Math.max(0, Math.min(1, p))));
}
