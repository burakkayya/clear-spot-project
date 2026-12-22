import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { formatLocal, sunPosition, type Mode } from '@clearspot/engine';
import { I18nService } from '../core/i18n.service';
import { sunDay } from '../core/sky';

const W = 340, H = 118, PAD = 14, BASE = 84, TOP = 16;

/**
 * The signature: today's real sun path at the place (its true height for the season), with your stay lit on it. After sunset it is
 * the night from sunset to sunrise. With `scrub` it becomes a slider over the day.
 */
@Component({
  selector: 'cs-sun-arc',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 ' + top() + ' ' + W + ' ' + (H - top())" role="img" [attr.aria-label]="label()">
      <path class="path" [attr.d]="path()" />
      @if (stay(); as s) {
        <path class="case" [attr.d]="s.d" /><path class="lit" [attr.d]="s.d" [style.opacity]="0.45 + strength() * 0.55" />
        <text class="num" [attr.x]="s.x0" [attr.y]="H - 6" [attr.text-anchor]="s.a0">{{ s.from }}</text>
        <text class="num" [attr.x]="s.x1" [attr.y]="H - 6" [attr.text-anchor]="s.a1">{{ s.to }}</text>
      } @else if (!bare()) {
        <text class="num" [attr.x]="ends().x0" [attr.y]="H - 6" [attr.text-anchor]="rtl() ? 'end' : 'start'">{{ ends().from }}</text>
        <text class="num" [attr.x]="ends().x1" [attr.y]="H - 6" [attr.text-anchor]="rtl() ? 'start' : 'end'">{{ ends().to }}</text>
      }
      <g [attr.transform]="'translate(' + dot().x + ' ' + dot().y + ')'"><circle class="halo" [attr.r]="bare() ? 27 : 17" /><circle class="disc" [attr.r]="bare() ? 15 : 9" /></g>
    </svg>
    @if (scrub()) {
      <input type="range" min="0" max="1000" step="5" [value]="value()" (input)="move($any($event.target).value)" [attr.aria-label]="i18n.t('scrub.label')" [attr.aria-valuetext]="time(at())" />
    }
  `,
  styles: `
    :host { display: block; position: relative; --lit: var(--cs-sun); }
    :host(.shade) { --lit: var(--cs-shade); } :host(.sea) { --lit: var(--cs-sea); } :host(.wind) { --lit: var(--cs-wind); } :host(.night) { --lit: var(--cs-night); }
    svg { direction: ltr; display: block; width: 100%; height: auto; overflow: visible; }
    path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .path { stroke: var(--cs-ink); stroke-width: 2; stroke-dasharray: 0.1 6.5; opacity: 0.6; }
    .case { stroke: var(--cs-case); stroke-width: 13; }
    .lit { stroke: var(--lit); stroke-width: 9; }
    .halo { fill: var(--lit); opacity: 0.35; }
    .disc { fill: var(--lit); stroke: var(--cs-case); stroke-width: 2.5; }
    :host(.bare) .disc { stroke: none; } :host(.bare) .path { stroke-width: 1.2; stroke-dasharray: 0.1 4.5; }
    text { fill: var(--cs-ink); font-size: 13px; font-weight: 600; }
    input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: grab; touch-action: pan-y; }
    input:active { cursor: grabbing; }
    :host:has(input:focus-visible) { outline: 3px solid var(--cs-focus); outline-offset: 6px; border-radius: 12px; }
  `,
  host: { '[class]': 'mode()', '[class.bare]': 'bare()' },
})
export class SunArcComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly W = W;
  protected readonly H = H;
  readonly place = input.required<{ lat: number; lon: number }>();
  /** Where the disc stands: arrival, or the scrubbed moment. */
  readonly at = input.required<Date>();
  readonly span = input<[Date, Date] | null>(null);
  readonly mode = input<Mode>('sun');
  readonly strength = input(1);
  readonly label = input('');
  readonly scrub = input(false);
  /** Part of a picture: large sun, no times, never mirrored (it must agree with the scene under it). */
  readonly bare = input(false);
  /** Keep the arc on this day while scrubbing. */
  readonly day = input<Date | null>(null);
  readonly atChange = output<Date>();

  protected readonly rtl = computed(() => this.i18n.dir() === 'rtl' && !this.bare());
  private readonly range = computed(() => {
    const p = this.place(), d = this.day() ?? this.at();
    let s = sunDay(d, p.lat, p.lon);
    if (d < s.rise) { const y = sunDay(new Date(d.getTime() - 86_400_000), p.lat, p.lon); return { from: y.set, to: y.next, night: true }; }
    return d <= s.set ? { from: s.rise, to: s.set, night: false } : { from: s.set, to: s.next, night: true };
  });
  private readonly peak = computed(() => {
    const r = this.range(), p = this.place();
    return Math.max(8, sunPosition(new Date((r.from.getTime() + r.to.getTime()) / 2), p.lat, p.lon).elevation);
  });
  private readonly point = (ms: number) => {
    const r = this.range(), p = this.place(), a = r.from.getTime(), b = r.to.getTime();
    const f = Math.max(0, Math.min(1, (ms - a) / (b - a)));
    // the arc is as tall as the season: a low winter sun draws a low arc
    const rise = r.night ? Math.sin(f * Math.PI) * 0.62 : Math.max(0, sunPosition(new Date(a + f * (b - a)), p.lat, p.lon).elevation / this.peak()) * (0.6 + 0.4 * Math.min(1, this.peak() / 72));
    const x = PAD + f * (W - 2 * PAD);
    return { x: +(this.rtl() ? W - x : x).toFixed(1), y: +(BASE - rise * (BASE - TOP)).toFixed(1) };
  };
  private line(a: number, b: number, n: number): string {
    return Array.from({ length: n + 1 }, (_, i) => this.point(a + ((b - a) * i) / n)).map((q, i) => `${i ? 'L' : 'M'}${q.x} ${q.y}`).join('');
  }
  protected readonly time = (d: Date) => formatLocal(d, this.i18n.locale());
  /** A low winter arc takes less room: crop the empty sky above it. */
  protected readonly top = computed(() => { const r = this.range(); return Math.max(0, Math.round(this.point((r.from.getTime() + r.to.getTime()) / 2).y - 20)); });
  protected readonly path = computed(() => { const r = this.range(); return this.line(r.from.getTime(), r.to.getTime(), 48); });
  protected readonly ends = computed(() => { const r = this.range(); return { x0: this.point(r.from.getTime()).x, x1: this.point(r.to.getTime()).x, from: this.time(r.from), to: this.time(r.to) }; });
  protected readonly stay = computed(() => {
    const s = this.span();
    if (!s) return null;
    const a = this.point(s[0].getTime()), b = this.point(s[1].getTime());
    // keep the two times apart when the stay is short
    const near = Math.abs(b.x - a.x) < 92, left = this.rtl() ? 'start' : 'end', right = this.rtl() ? 'end' : 'start', sign = this.rtl() ? -1 : 1;
    const edge = 44, mid = (a.x + b.x) / 2, x0 = near ? Math.max(edge, Math.min(W - edge, mid)) : a.x;
    return { d: this.line(s[0].getTime(), s[1].getTime(), 14), from: this.time(s[0]), to: this.time(s[1]), a0: near ? left : 'middle', a1: near ? right : 'middle',
      x0: near ? x0 - 5 * sign : Math.max(20, Math.min(W - 20, a.x)), x1: near ? x0 + 5 * sign : Math.max(20, Math.min(W - 20, b.x)) };
  });
  protected readonly dot = computed(() => this.point(this.at().getTime()));
  protected readonly value = computed(() => { const r = this.range(); return Math.round(((this.at().getTime() - r.from.getTime()) / (r.to.getTime() - r.from.getTime())) * 1000); });
  protected move(v: string): void {
    const r = this.range();
    this.atChange.emit(new Date(r.from.getTime() + (Number(v) / 1000) * (r.to.getTime() - r.from.getTime())));
  }
}
