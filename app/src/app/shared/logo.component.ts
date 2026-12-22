import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BRAND_NAME } from '../core/brand';

/**
 * The ClearSpot logo: a map pin whose shadow makes it a sundial, its twelve rays the hours of a clock face; then the name.
 * The files made from the same drawing (icons, splash, brand/*.svg) come from scripts/brand.mjs.
 */
@Component({
  selector: 'cs-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="12 11 64 82" aria-hidden="true"><path class="shadow" transform="matrix(.27 -.34 .5 .1 50 89)" [attr.d]="pin" /><g transform="translate(50 89) scale(1.08)"><path class="pin" [attr.d]="pin" /><circle class="core" cy="-48" r="9" /><path class="rays" [attr.d]="hours" /></g></svg><span dir="ltr" translate="no">{{ light }}<b>{{ bold }}</b></span>`,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 0.32em; font-weight: 300; letter-spacing: -0.045em; line-height: 1; white-space: nowrap; }
    b { font-weight: 700; }
    svg { flex: none; width: 1.37em; height: 1.76em; }
    .pin { fill: #0b1a35; } .shadow { fill: currentColor; opacity: 0.3; } .core { fill: #ffd53d; }
    .rays { fill: none; stroke: #ffd53d; stroke-width: 2.7; stroke-linecap: round; }
    :host-context([data-theme='dark']) .pin { fill: #3a70e2; }
  `,
})
export class LogoComponent {
  protected readonly pin = 'M0 0C-3.6-13-23-27-23-48A23 23 0 1 1 23-48C23-27 3.6-13 0 0Z';
  protected readonly hours = 'M13.2 -48L17.6 -48M11.43 -41.4L13.34 -40.3M6.6 -36.57L7.7 -34.66M0 -34.8L0 -30.4M-6.6 -36.57L-7.7 -34.66M-11.43 -41.4L-13.34 -40.3M-13.2 -48L-17.6 -48M-11.43 -54.6L-13.34 -55.7M-6.6 -59.43L-7.7 -61.34M0 -61.2L0 -65.6M6.6 -59.43L7.7 -61.34M11.43 -54.6L13.34 -55.7';
  protected readonly light = BRAND_NAME.slice(0, 5);
  protected readonly bold = BRAND_NAME.slice(5);
}
