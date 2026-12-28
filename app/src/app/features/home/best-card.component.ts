import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatLocal, starWorth, sunPosition, weatherAt, type LiveData, type Mode, type Recommendation } from '@clearspot/engine';
import { weatherIcon, weatherLine } from '../../core/weather-text';
import { directionsUrl } from '../../core/deeplink';
import { FeedbackService } from '../../core/feedback.service';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../../shared/icon.component';
import { SunArcComponent } from '../../shared/sun-arc.component';

@Component({
  selector: 'cs-best-card',
  imports: [RouterLink, IconComponent, SunArcComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = rec();
    <h1 class="headline">{{ parts()[0] }}<b class="num">{{ parts()[1] }}</b>{{ parts()[2] }}</h1>
    <a class="place" [routerLink]="['/place', r.spot.id]" (click)="enter($event)">
      <h2>{{ name() }}</h2>
      <span class="meta">{{ i18n.t('kind.' + r.spot.kind) }} · <span class="num">{{ i18n.t('home.travel', { range: i18n.range(r.travelMin[0], r.travelMin[1]) }) }}</span>
        @if (r.reach !== 'car') { · <span class="reach"><cs-icon [name]="r.reach === 'boat' ? 'boat' : 'walk'" [size]="15" />{{ i18n.t('reach.' + r.reach) }}</span> }
        @else if (r.spot.accessWalkMin) { · {{ i18n.t('access.walk', { min: r.spot.accessWalkMin }) }} }</span>
    </a>
    <cs-sun-arc [place]="r.spot" [at]="r.arrival" [span]="stay()" [mode]="mode()" [strength]="strength()" [label]="windowText()" />
    <p class="facts">
      @if (mode() === 'night' && r.night; as n) { <span class="num prob">{{ i18n.t('home.stars', { n: n.stars }) }}</span> · {{ skyExtra() }} · <span class="num">{{ i18n.t('home.nightClear', { p: pct() }) }}</span> }
      @else if (mode() === 'sea' && r.sea) { {{ seaLine() }} }
      @else if (mode() === 'shade') { <span class="num prob">{{ i18n.t('shade.cover', { p: r.spot.shade ?? 0 }) }}</span> · {{ i18n.t('comfort.label', { c: i18n.t('comfort.' + r.comfortClass) }) }} }
      @else if (mode() === 'wind') { <span class="num prob">{{ windText() }}</span> } @else {
        <span class="num prob">{{ i18n.t('home.prob', { p: pct() }) }}</span> · {{ i18n.t('comfort.label', { c: i18n.t('comfort.' + r.comfortClass) }) }}
        @if (r.aboveFog) { · <span class="prob">{{ i18n.t('home.aboveFog') }}</span> }
      }
    </p>
    @if (weather(); as w) { <p class="wx" data-testid="weather"><cs-icon [name]="w.icon" [size]="17" /><span class="num">{{ w.text }}</span></p> }
    <a class="go" [href]="go()" target="_blank" rel="noopener" (click)="feedback.remember(r.spot.id, r.spot.lat, r.spot.lon)"><cs-icon name="navigation" [size]="20" />{{ i18n.t('home.go') }}</a>
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--cs-gap-2); }
    .headline { font-size: var(--cs-t-2xl); }
    .place { display: grid; gap: 2px; text-decoration: none; }
    .place h2 { font-size: var(--cs-t-lg); font-weight: 600; letter-spacing: -0.015em; line-height: 1.25; }
    .place:hover h2 { text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px; }
    .meta, .wx { font-size: var(--cs-t-sm); color: var(--cs-ink-2); }
    cs-sun-arc { margin-block: 2px 4px; }
    .facts { line-height: 1.4; }
    .prob { font-weight: 700; }
    .reach { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; color: var(--cs-ink); }
    .wx { display: flex; align-items: center; gap: 8px; }
    .go { margin-block-start: var(--cs-gap-2); display: flex; justify-content: center; align-items: center; gap: 10px; min-height: 60px; border-radius: var(--cs-r-pill);
      background: var(--cs-pill); color: var(--cs-on-pill); font-weight: 700; font-size: 1.125rem; text-decoration: none; transition: background-color 160ms, transform 200ms var(--cs-ease); }
    .go:hover { background: var(--cs-pill-2); }
    .go:hover cs-icon { translate: 3px -3px; }
    .go:active { transform: scale(0.98); }
    .go cs-icon { transition: translate 240ms var(--cs-ease); }
    :host-context([dir='rtl']) .go cs-icon { transform: scaleX(-1); }
    @media (min-width: 900px) { :host { gap: var(--cs-gap-3); } .headline { font-size: 2.5rem; } }
  `,
})
export class BestCardComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly feedback = inject(FeedbackService);
  readonly rec = input.required<Recommendation>();
  readonly mode = input<Mode>('sun');
  readonly minutes = input<number | null>(null);
  readonly live = input<LiveData | null>(null);
  readonly openPlace = output<string>();

  /** Weather at the place on arrival, in one line. */
  protected readonly weather = computed(() => {
    const l = this.live(), r = this.rec();
    if (!l) return null;
    const w = weatherAt(l, r.spot.lat, r.spot.lon, r.arrival);
    const night = sunPosition(r.arrival, r.spot.lat, r.spot.lon).elevation < 0;
    return { icon: weatherIcon(w, night), text: weatherLine(w, (k, p) => this.i18n.t(k, p)) };
  });
  protected readonly windText = computed(() => {
    const r = this.rec(), l = this.live();
    const open = l ? weatherAt(l, r.spot.lat, r.spot.lon, r.arrival).windMs : r.windLocal / 0.7;
    return this.i18n.t('wind.here', { v: r.windLocal.toFixed(1), w: (open * 0.7).toFixed(1) });
  });

  protected readonly name = computed(() => {
    const n = this.rec().spot.name as Record<string, string | undefined>;
    const l = this.i18n.lang();
    return n[l === 'zh-Hans' ? 'zh' : l] ?? n['default']!;
  });
  protected readonly pct = computed(() => Math.round(this.rec().prob * 100));
  /** The lit part of the arc: the sunny window, or the whole 90-minute stay in the other modes. */
  protected readonly stay = computed<[Date, Date]>(() => {
    const r = this.rec(), from = r.night?.from ?? r.arrival;
    return this.mode() === 'sun' && r.window ? [r.window[0], r.window[1]] : [from, new Date(from.getTime() + 90 * 60_000)];
  });
  protected readonly strength = computed(() => {
    const r = this.rec();
    switch (this.mode()) {
      case 'sea': return r.sea ? r.sea.clarity / 100 : 0;
      case 'shade': return (r.spot.shade ?? 0) / 100;
      case 'wind': return r.windRegime === 'shelter' ? Math.max(0, 1 - r.windLocal / 6) : Math.max(0, 1 - Math.abs(r.windLocal - 4) / 4);
      case 'night': return r.night ? starWorth(r.night) : 0;
      default: return r.prob;
    }
  });
  /** The headline around its number: before, minutes, after. */
  protected readonly parts = computed(() => {
    const m = this.minutes() ?? Math.round((this.rec().travelMin[0] + this.rec().travelMin[1]) / 2);
    const r = this.rec();
    const key = { sun: 'home.sunAway', shade: 'home.shadeAway', sea: r.sea?.lineKeys[0] === 'sea.clarity.clear' ? 'home.seaAway' : 'home.seaNear', night: 'home.nightAway',
      wind: r.windRegime === 'shelter' ? 'home.shelterAway' : 'home.breezeAway' }[this.mode()];
    return this.i18n.t(key, { min: '\u0000' }).split('\u0000').flatMap((x, i) => (i ? [this.i18n.num(m), x] : [x]));
  });
  protected readonly windowText = computed(() => {
    const r = this.rec();
    const loc = this.i18n.locale();
    if (r.night && r.night.from > r.arrival) return this.i18n.t('home.starsFrom', { time: formatLocal(r.night.from, loc) });
    if (this.mode() !== 'sun') return this.i18n.t('home.arrive', { time: formatLocal(r.arrival, loc) });
    return r.window ? this.i18n.t('home.window', { span: this.i18n.range(formatLocal(r.window[0], loc), formatLocal(r.window[1], loc)) }) : this.i18n.t('home.noWindow');
  });
  protected readonly seaLine = computed(() => {
    const s = this.rec().sea!;
    return [this.i18n.t(s.lineKeys[0]), this.i18n.t('sea.waveH', { h: s.hs.toFixed(1) }) + ' (' + this.i18n.t(s.lineKeys[1]) + ')', this.i18n.t(s.lineKeys[2])].join(' · ');
  });
  /** The Milky Way when it shows, else what the moon is up to. */
  protected readonly skyExtra = computed(() => {
    const n = this.rec().night!;
    return n.milkyWay ? this.i18n.t('home.milkyWay') : n.moonUp ? this.i18n.t('home.moon', { m: Math.round(n.moonLit * 100) }) : this.i18n.t('home.moonDown');
  });
  /** A plain click flies down on the map first; modified clicks keep the browser's own behaviour. */
  protected enter(e: MouseEvent): void {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    this.openPlace.emit(this.rec().spot.id);
  }
  protected readonly go = computed(() => directionsUrl(this.rec().spot.lat, this.rec().spot.lon));
}
