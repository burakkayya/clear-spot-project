import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { SkyEvent } from '@clearspot/engine';

/** A small true drawing of the event: the sun as the moon will really cut it, streaks for a shower, an empty place for the moon. */
@Component({
  selector: 'cs-sky-glyph',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="-24 -24 48 48" aria-hidden="true">
    @switch (event().kind) {
      @case ('eclipse') { <mask [attr.id]="'bite-' + event().id"><rect x="-24" y="-24" width="48" height="48" fill="#fff" /><circle r="17.4" [attr.cx]="bite() * 0.45" [attr.cy]="bite() * 0.89" fill="#000" /></mask>
        <circle class="sun" r="16.5" [attr.mask]="'url(#bite-' + event().id + ')'" /> }
      @case ('shower') { <path class="streak" d="M-15 14 4-5M-2 17 9 6M-18 1-7-10" /><path class="head" d="M4-5 11-12M9 6l5-5M-7-10l4-4" /> }
      @default { <circle class="gone" r="15" /><g class="stars"><circle cx="-5" cy="-4" r="1.7" /><circle cx="6" cy="3" r="2.2" /><circle cx="-3" cy="7" r="1.2" /><circle cx="5" cy="-8" r="1.2" /></g> }
    }
  </svg>`,
  styles: `
    :host { display: block; width: 52px; height: 52px; } svg { display: block; width: 100%; height: 100%; }
    .sun { fill: var(--cs-sun); stroke: var(--cs-case); stroke-width: 1.5; }
    .streak, .head { fill: none; stroke: var(--cs-ink); stroke-linecap: round; } .streak { stroke-width: 1.5; opacity: 0.45; } .head { stroke-width: 3; }
    .gone { fill: none; stroke: var(--cs-ink); stroke-width: 1.5; stroke-dasharray: 0.1 4.6; stroke-linecap: round; } .stars { fill: var(--cs-ink); }
  `,
})
export class SkyGlyphComponent {
  readonly event = input.required<SkyEvent>();
  /** Distance between the two centres at the peak, in drawing units (the moon passes south of the sun's centre in Turkey). */
  protected readonly bite = computed(() => { const e = this.event(); return e.kind === 'eclipse' ? (1 + 17.4 / 16.5 - 2 * e.magnitude) * 16.5 : 0; });
}
