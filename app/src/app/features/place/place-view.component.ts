import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { formatLocal, liveExpired, roundTo15, seaSummary, stepProbability, sunPosition, weatherAt, windClass, type Spot } from '@clearspot/engine';
import { weatherIcon } from '../../core/weather-text';
import { dayLabel, formatStamp, upcomingDays } from '../../core/days';
import { istanbulDate } from '../../core/istanbul';
import { directionsUrl } from '../../core/deeplink';
import { FeedbackService } from '../../core/feedback.service';
import { I18nService } from '../../core/i18n.service';
import { modelValue, type PlaceData } from '../../core/place-data.service';
import { SavedStore } from '../../core/saved.store';
import { IconComponent } from '../../shared/icon.component';
import { LightRibbonComponent } from '../../shared/light-ribbon.component';

export interface PlaceTarget { id: string; name: string; lat: number; lon: number; spot: Spot | null }

@Component({
  selector: 'cs-place-view',
  imports: [IconComponent, LightRibbonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = target();
    <div class="head">
      <h1>{{ p.name }}</h1>
      @if (p.spot) { <p class="muted">{{ i18n.t('kind.' + p.spot.kind) }}@if (p.spot.ele > 0) { · <span class="num">{{ i18n.t('place.ele', { m: p.spot.ele }) }}</span> }</p> }
    </div>
    <ng-content />
    <div class="actions">
      <a class="btn primary" [href]="go()" target="_blank" rel="noopener" (click)="feedback.remember(p.id, p.lat, p.lon)"><cs-icon name="navigation" [size]="18" />{{ i18n.t('home.go') }}</a>
      <button type="button" class="btn" [class.on]="saved.isSaved(p.id)" (click)="save()"><cs-icon name="bookmark" [size]="18" />{{ i18n.t(saved.isSaved(p.id) ? 'place.saved' : 'place.save') }}</button>
    </div>

    <section class="card">
      <h2>{{ i18n.t('place.next5h') }}</h2>
      <cs-light-ribbon [probs]="timeline()" [label]="i18n.t('place.next5h')" />
      <ol class="ticks" data-testid="timeline">
        @for (c of timelineCells(); track c.t) { <li [attr.aria-label]="c.label"><span [class.hour]="c.hour">{{ c.hour ? c.time : '' }}</span></li> }
      </ol>
      <p class="muted">{{ summary() }}</p>
      @if (dataTime(); as dt) { <p class="muted" data-testid="data-time">{{ i18n.t('place.dataTime', { time: dt }) }}</p> }
    </section>

    @if (hourly().length) {
      <section class="card">
        <h2>{{ i18n.t('place.weather') }}</h2>
        <ol class="wx" data-testid="weather-strip">
          @for (h of hourly(); track h.time) {
            <li [attr.aria-label]="h.label">
              <span class="t num">{{ h.time }}</span>
              <cs-icon [name]="h.icon" [size]="22" />
              <b class="num">{{ h.temp }}</b>
              <span class="w num"><cs-icon class="arrow" name="arrowUp" [size]="12" [style.rotate.deg]="h.windTo" />{{ h.wind }}</span>
            </li>
          }
        </ol>
      </section>
    }

    @if (sea(); as s) {
      <section class="card">
        <h2>{{ i18n.t('place.sea') }}</h2>
        <p>{{ s }}</p>
      </section>
    }

    @if (blocks().length) {
      <section class="card" data-testid="blocks">
        <h2>{{ i18n.t('place.tomorrow') }}</h2>
        <div class="blocks">
          @for (d of blocks(); track d.label) {
            <div class="day"><h3>{{ d.label }}</h3>
              @for (b of d.parts; track b.key) { <p><span>{{ i18n.t('parts.' + b.key) }}</span><b class="num">{{ pct(b.value) }}</b></p> }
            </div>
          }
        </div>
      </section>
    }

    @if (days().length) {
      <section class="card">
        <h2>{{ i18n.t('place.days') }}</h2>
        <ul class="rows days" data-testid="days">
          @for (d of days(); track d.date) {
            <li><span>{{ d.label }}</span><span class="bar"><span [style.inline-size.%]="d.sun"></span></span><b class="num">{{ pct(d.sun) }}</b></li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--cs-gap-4); }
    .head h1 { font-size: var(--cs-t-2xl); }
    .actions { display: grid; grid-template-columns: 1fr auto; gap: var(--cs-gap-2); }
    .ticks { list-style: none; margin: 0; padding: 0; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; font-size: var(--cs-t-xs); color: var(--cs-ink-3); font-variant-numeric: tabular-nums; }
    .wx { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, 1fr); gap: var(--cs-gap-1); text-align: center; }
    .wx li { display: grid; justify-items: center; gap: 4px; padding-block: var(--cs-gap-2); border-radius: var(--cs-r-ctl); }
    .wx li:first-child { background: var(--cs-ground-2); }
    .wx .t, .wx .w { font-size: var(--cs-t-xs); color: var(--cs-ink-2); }
    .wx .w { display: inline-flex; align-items: center; gap: 2px; }
    .ticks li { min-block-size: 1.2em; } .ticks .hour { white-space: nowrap; }
    .blocks { display: grid; grid-template-columns: 1fr 1fr; gap: var(--cs-gap-4); }
    .day h3 { font-family: var(--cs-ui); font-size: var(--cs-t-sm); color: var(--cs-ink-2); margin-block-end: 4px; }
    .day p { display: flex; justify-content: space-between; padding-block: 4px; border-block-end: 1px dashed var(--cs-line); }
    .days li { display: grid; grid-template-columns: 7.5em 1fr 3.5em; align-items: center; gap: var(--cs-gap-3); padding-block: 10px; }
    .days b { text-align: end; }
    .bar { block-size: 8px; border-radius: 4px; background: #e6dccb; overflow: hidden; }
    .bar span { display: block; block-size: 100%; background: var(--cs-sun); border-radius: 4px; }
  `,
})
export class PlaceViewComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly saved = inject(SavedStore);
  protected readonly feedback = inject(FeedbackService);
  readonly target = input.required<PlaceTarget>();
  readonly data = input.required<PlaceData>();
  readonly now = input<Date>(new Date());

  protected readonly pct = (v: number) => (Number.isFinite(v) && v <= 100 ? this.i18n.t('pct', { p: Math.round(v) }) : '–');
  protected readonly go = computed(() => directionsUrl(this.target().lat, this.target().lon));
  private readonly start = computed(() => roundTo15(this.now(), 'down'));
  protected readonly timeline = computed(() => {
    const live = this.data().live, p = this.target();
    if (!live || liveExpired(live, this.now())) return [];
    return Array.from({ length: 20 }, (_, k) => stepProbability(live, p.lat, p.lon, new Date(this.start().getTime() + (k * 15 + 7.5) * 60_000), p.spot?.horizon));
  });
  protected readonly timelineCells = computed(() => {
    const probs = this.timeline();
    return Array.from({ length: 20 }, (_, k) => {
      const t = new Date(this.start().getTime() + k * 15 * 60_000);
      const time = formatLocal(t, this.i18n.locale());
      return { t: t.getTime(), time, hour: time.endsWith(':00'), label: `${time} ${this.pct((probs[k] ?? 0) * 100)}` };
    });
  });
  protected readonly summary = computed(() => {
    const probs = this.timeline();
    if (!probs.length) return this.i18n.t('place.noLive');
    const minutes = Math.round(probs.reduce((a, b) => a + b, 0) * 15);
    return this.i18n.t('place.sunMinutes', { min: minutes });
  });
  /** Now and the next five hours at the place: icon, temperature, wind speed and where it blows to. */
  protected readonly hourly = computed(() => {
    const live = this.data().live, p = this.target();
    if (!live || liveExpired(live, this.now())) return [];
    const loc = this.i18n.locale();
    const t0 = new Date(Math.floor(this.now().getTime() / 3_600_000) * 3_600_000);
    return Array.from({ length: 6 }, (_, k) => {
      const t = new Date(t0.getTime() + k * 3_600_000 + 30 * 60_000);
      const w = weatherAt(live, p.lat, p.lon, t);
      const night = sunPosition(t, p.lat, p.lon).elevation < 0;
      const sky = this.i18n.t(w.precip !== 'none' ? `weather.${w.precip}` : `weather.${w.sky}`);
      const temp = w.tempC !== null ? this.i18n.t('weather.temp', { t: w.tempC }) : '–';
      return { time: formatLocal(new Date(t0.getTime() + k * 3_600_000), loc), icon: weatherIcon(w, night), temp,
        wind: w.windMs.toFixed(0), windTo: (w.windFromDeg + 180) % 360, label: `${temp}, ${sky}, ${this.i18n.t('wind.' + windClass(w.windMs))}` };
    });
  });
  protected readonly dataTime = computed(() => {
    const t = this.data().live?.issuedAt;
    if (!t) return null;
    return istanbulDate(t) === istanbulDate(this.now()) ? formatLocal(t, this.i18n.locale()) : formatStamp(t, this.i18n.locale());
  });
  protected readonly blocks = computed(() => {
    const m = this.data().model, p = this.target();
    if (!m) return [];
    // label by the Istanbul calendar: before the morning run lands, the first block is today, not tomorrow
    return upcomingDays(m.blocks.dates, this.now()).map((di) => ({
      label: dayLabel(m.blocks.dates[di]!, this.now(), this.i18n.locale(), (k) => this.i18n.t(k)),
      parts: (['morning', 'noon', 'afternoon'] as const).map((key, pi) => ({ key, value: modelValue(m, 'blocks', 'sunProb', di * 3 + pi, p.lat, p.lon) })),
    }));
  });
  protected readonly days = computed(() => {
    const m = this.data().model, p = this.target();
    if (!m) return [];
    const fmt = new Intl.DateTimeFormat(this.i18n.locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' });
    const today = istanbulDate(this.now());
    return upcomingDays(m.daily.dates, this.now()).filter((k) => m.daily.dates[k]! > today).slice(0, 7)
      .map((k) => ({ date: m.daily.dates[k]!, label: fmt.format(new Date(`${m.daily.dates[k]}T12:00:00Z`)), sun: modelValue(m, 'daily', 'sunProb', k, p.lat, p.lon) }));
  });
  protected readonly sea = computed(() => {
    const s = this.data().sea, p = this.target();
    const spotSea = s?.spots[p.id];
    if (!s || !spotSea) return null;
    const sum = seaSummary(spotSea, s.hours, this.now());
    return [this.i18n.t(sum.lineKeys[0]), this.i18n.t('sea.waveH', { h: sum.hs.toFixed(1) }) + ` (${this.i18n.t(sum.lineKeys[1])})`, this.i18n.t(sum.lineKeys[2])].join(' · ');
  });

  protected save(): void {
    const p = this.target();
    if (this.saved.isSaved(p.id)) void this.saved.remove(p.id);
    else void this.saved.add({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, kind: p.spot?.kind });
  }
}
