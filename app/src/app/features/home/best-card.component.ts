import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatLocal, moonIllumination, type Mode, type Recommendation } from '@clearspot/engine';
import { directionsUrl } from '../../core/deeplink';
import { FeedbackService } from '../../core/feedback.service';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../../shared/icon.component';
import { LightRibbonComponent } from '../../shared/light-ribbon.component';

@Component({
  selector: 'cs-best-card',
  imports: [RouterLink, IconComponent, LightRibbonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = rec();
    <h1 class="headline">{{ headline() }}</h1>
    <a class="place" [routerLink]="['/place', r.spot.id]">
      <h2>{{ name() }}</h2>
      <span class="meta">{{ i18n.t('kind.' + r.spot.kind) }} · <span class="num">{{ i18n.t('home.travel', { range: i18n.range(r.travelMin[0], r.travelMin[1]) }) }}</span>
        @if (r.spot.access === 'boat') { · {{ i18n.t('access.boat') }} } @else if (r.spot.accessWalkMin) { · {{ i18n.t('access.walk', { min: r.spot.accessWalkMin }) }} }</span>
    </a>
    <cs-light-ribbon [probs]="ribbon()" [mode]="mode()" [label]="windowText()" />
    <p class="window">{{ windowText() }}</p>
    <p class="facts">
      @if (mode() === 'night') { <span class="num prob">{{ i18n.t('home.nightClear', { p: pct() }) }}</span> · {{ i18n.t('home.moon', { m: moon() }) }} }
      @else if (mode() === 'sea' && r.sea) { {{ seaLine() }} } @else {
        <span class="num prob">{{ i18n.t('home.prob', { p: pct() }) }}</span> · {{ i18n.t('comfort.label', { c: i18n.t('comfort.' + r.comfortClass) }) }}
        @if (r.aboveFog) { · <span class="chip">{{ i18n.t('home.aboveFog') }}</span> }
      }
    </p>
    <a class="go" [class.sea]="mode() === 'sea'" [class.night]="mode() === 'night'" [href]="go()" target="_blank" rel="noopener" (click)="feedback.remember(r.spot.id, r.spot.lat, r.spot.lon)"><cs-icon name="navigation" [size]="18" />{{ i18n.t('home.go') }}</a>
  `,
  styles: `
    :host { display: grid; gap: var(--cs-gap-2); }
    .headline { font-size: var(--cs-t-2xl); }
    .place { display: grid; gap: 2px; text-decoration: none; color: inherit; padding-block: var(--cs-gap-1); border-radius: 8px; }
    .place h2 { font-size: var(--cs-t-lg); font-weight: 600; }
    .place:hover h2 { text-decoration: underline; text-underline-offset: 3px; }
    .meta { font-size: var(--cs-t-sm); color: var(--cs-ink-2); }
    cs-light-ribbon { margin-block-start: var(--cs-gap-2); }
    .window { font-size: var(--cs-t-sm); color: var(--cs-ink-2); font-variant-numeric: tabular-nums; }
    .facts { font-size: var(--cs-t-md); }
    .prob { font-weight: 700; }
    .chip { display: inline-block; padding: 1px 8px; border-radius: var(--cs-r-pill); background: var(--cs-sun-soft); color: var(--cs-ink); font-size: var(--cs-t-sm); font-weight: 600; }
    .go { margin-block-start: var(--cs-gap-2); display: inline-flex; justify-content: center; align-items: center; gap: var(--cs-gap-2); min-height: 48px;
      border-radius: var(--cs-r-ctl); background: var(--cs-sun); color: var(--cs-ink); font-weight: 700; font-size: var(--cs-t-md); text-decoration: none;
      box-shadow: 0 1px 0 rgb(0 0 0 / 0.08), 0 4px 14px rgb(170 120 0 / 0.25); transition: transform 150ms var(--cs-ease), box-shadow 150ms var(--cs-ease); }
    .go:hover { box-shadow: 0 1px 0 rgb(0 0 0 / 0.08), 0 6px 18px rgb(170 120 0 / 0.32); }
    .go:active { transform: translateY(1px); }
    .go.sea { background: var(--cs-sea-deep); color: #fff; box-shadow: 0 4px 14px rgb(11 103 100 / 0.3); }
    .go.night { background: var(--cs-night); color: #f4efe2; box-shadow: 0 4px 14px rgb(30 41 66 / 0.35); }
    :host-context([dir='rtl']) .go cs-icon { transform: scaleX(-1); }
  `,
})
export class BestCardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly feedback = inject(FeedbackService);
  readonly rec = input.required<Recommendation>();
  readonly mode = input<Mode>('sun');
  readonly minutes = input<number | null>(null);

  protected readonly name = computed(() => {
    const n = this.rec().spot.name as Record<string, string | undefined>;
    const l = this.i18n.lang();
    return n[l === 'zh-Hans' ? 'zh' : l] ?? n['default']!;
  });
  protected readonly pct = computed(() => Math.round(this.rec().prob * 100));
  protected readonly ribbon = computed(() => {
    const r = this.rec();
    if (this.mode() === 'sea' && r.sea) return new Array(6).fill(r.sea.clarity / 100);
    if (this.mode() === 'night') return new Array(6).fill(r.prob);
    const n = 6;
    return Array.from({ length: n }, (_, k) => {
      const t = r.arrival.getTime() + k * 15 * 60_000;
      return r.window && t >= r.window[0].getTime() && t < r.window[1].getTime() ? 1 : Math.min(0.45, r.sunnyMinutes / 90);
    });
  });
  protected readonly headline = computed(() => {
    const m = this.minutes() ?? Math.round((this.rec().travelMin[0] + this.rec().travelMin[1]) / 2);
    return this.i18n.t(this.mode() === 'sea' ? 'home.seaAway' : this.mode() === 'night' ? 'home.nightAway' : 'home.sunAway', { min: m });
  });
  protected readonly windowText = computed(() => {
    const r = this.rec();
    const loc = this.i18n.locale();
    if (this.mode() === 'sea' || this.mode() === 'night') return this.i18n.t('home.arrive', { time: formatLocal(r.arrival, loc) });
    return r.window ? this.i18n.t('home.window', { span: this.i18n.range(formatLocal(r.window[0], loc), formatLocal(r.window[1], loc)) }) : this.i18n.t('home.noWindow');
  });
  protected readonly seaLine = computed(() => {
    const s = this.rec().sea!;
    return [this.i18n.t(s.lineKeys[0]), this.i18n.t('sea.waveH', { h: s.hs.toFixed(1) }) + ' (' + this.i18n.t(s.lineKeys[1]) + ')', this.i18n.t(s.lineKeys[2])].join(' · ');
  });
  protected readonly moon = computed(() => Math.round(moonIllumination(this.rec().arrival) * 100));
  protected readonly go = computed(() => directionsUrl(this.rec().spot.lat, this.rec().spot.lon));
}
