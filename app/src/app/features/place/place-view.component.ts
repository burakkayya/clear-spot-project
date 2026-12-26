import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { faintestStar, formatLocal, liveExpired, roundTo15, seaSummary, stepProbability, starsInView, sunPosition, weatherAt, windClass, type Spot } from '@clearspot/engine';
import { weatherIcon } from '../../core/weather-text';
import { dayLabel, formatStamp, longDay, upcomingDays } from '../../core/days';
import { istanbulDate } from '../../core/istanbul';
import { directionsUrl } from '../../core/deeplink';
import { FeedbackService } from '../../core/feedback.service';
import { I18nService } from '../../core/i18n.service';
import { modelValue, type PlaceData } from '../../core/place-data.service';
import { SavedStore } from '../../core/saved.store';
import { IconComponent } from '../../shared/icon.component';
import { LightRibbonComponent } from '../../shared/light-ribbon.component';
import { SunArcComponent } from '../../shared/sun-arc.component';
import type { SceneComponent } from '../../scene/scene.component';
import { MeetService } from '../share/meet.service';

export interface PlaceTarget { id: string; name: string; lat: number; lon: number; spot: Spot | null }

@Component({
  selector: 'cs-place-view',
  imports: [IconComponent, LightRibbonComponent, SunArcComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = target();
    <div class="head">
      <h1>{{ p.name }}</h1>
      @if (p.spot) { <p class="muted">{{ i18n.t('kind.' + p.spot.kind) }}@if (p.spot.ele > 0) { · <span class="num">{{ i18n.t('place.ele', { m: p.spot.ele }) }}</span> }</p> }
    </div>
    <div class="day">
      @if (meet() && day(); as d) { <p class="invited" data-testid="invited"><cs-icon name="share" [size]="18" />{{ i18n.t('share.invited', { time: whenText(d) }) }}</p> }
      <p class="clock"><span>@if (otherDay(); as o) { <small>{{ o }}</small> }<b class="num">{{ clock() }}</b></span>
        @if (moment()) { <button type="button" class="btn small" (click)="momentChange.emit(null)">{{ i18n.t('scrub.now') }}</button> } @else { <span class="muted">{{ i18n.t('scrub.hint') }}</span> }</p>
      <cs-sun-arc [place]="p" [at]="moment() ?? now()" [day]="day() ?? now()" [scrub]="true" (atChange)="momentChange.emit($event)" [mode]="arcMode()" [label]="i18n.t('scrub.label')" />
      <button type="button" class="btn meet" [disabled]="sharing()" (click)="share()"><cs-icon name="share" [size]="18" />{{ i18n.t('share.meet') }} · <span class="num">{{ whenText(meetAt()) }}</span></button>
      <p class="muted copied" role="status">{{ copied() ? i18n.t('share.copied') : '' }}</p>
    </div>
    <div class="actions">
      <a class="btn primary" [href]="go()" target="_blank" rel="noopener" (click)="feedback.remember(p.id, p.lat, p.lon)"><cs-icon name="navigation" [size]="18" />{{ i18n.t('home.go') }}</a>
      <button type="button" class="btn" [class.on]="saved.isSaved(p.id)" (click)="save()"><cs-icon name="bookmark" [size]="18" />{{ i18n.t(saved.isSaved(p.id) ? 'place.saved' : 'place.save') }}</button>
    </div>

    <section class="part">
      <h2>{{ i18n.t('place.next5h') }}</h2>
      <cs-light-ribbon [probs]="timeline()" [label]="i18n.t('place.next5h')" />
      <ol class="ticks" data-testid="timeline">
        @for (c of timelineCells(); track c.t) { <li [attr.aria-label]="c.label"><span [class.hour]="c.hour">{{ c.hour ? c.time : '' }}</span></li> }
      </ol>
      <p class="muted">{{ summary() }}</p>
      @if (dataTime(); as dt) { <p class="muted" data-testid="data-time">{{ i18n.t('place.dataTime', { time: dt }) }}</p> }
    </section>

    @if (hourly().length) {
      <section class="part">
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
      <section class="part">
        <h2>{{ i18n.t('place.sea') }}</h2>
        <p>{{ s }}</p>
      </section>
    }

    @if (stars(); as n) {
      <section class="part" data-testid="night-sky">
        <h2>{{ i18n.t('place.night') }}</h2>
        <p>{{ i18n.t('place.stars', { n }) }}</p>
      </section>
    }

    @if (blocks().length) {
      <section class="part" data-testid="blocks">
        <h2>{{ i18n.t('place.tomorrow') }}</h2>
        <div class="blocks">
          @for (d of blocks(); track d.label) {
            <div class="date"><h3>{{ d.label }}</h3>
              @for (b of d.parts; track b.key) { <p><span>{{ i18n.t('parts.' + b.key) }}</span><b class="num">{{ pct(b.value) }}</b></p> }
            </div>
          }
        </div>
      </section>
    }

    @if (days().length) {
      <section class="part">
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
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--cs-gap-5); }
    .head { display: grid; gap: 8px; }
    .head h1 { font-size: var(--cs-t-2xl); }
    .day { display: grid; gap: 4px; }
    .clock { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; }
    .clock > span:first-child { display: grid; } .clock small { font-size: var(--cs-t-sm); font-weight: 600; }
    .invited { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: var(--cs-t-lg); letter-spacing: -0.015em; }
    .meet { justify-self: start; margin-block-start: var(--cs-gap-2); } .copied:empty { display: none; }
    .clock b { font-size: var(--cs-t-xl); font-weight: 300; letter-spacing: -0.03em; }
    .small { min-height: 44px; padding-inline: 18px; font-size: var(--cs-t-sm); }
    .actions { display: grid; grid-template-columns: 1fr auto; gap: var(--cs-gap-2); position: sticky; bottom: calc(env(safe-area-inset-bottom) + 14px); z-index: 3; }
    .actions .btn { min-height: 60px; font-size: 1.0625rem; font-weight: 700; box-shadow: var(--cs-float); }
    .actions .btn:not(.primary, .on) { background: var(--cs-solid); } .actions .btn:not(.primary, .on):hover { background: var(--cs-solid-2); }
    :host-context([dir='rtl']) .actions .primary cs-icon { transform: scaleX(-1); }
    .part { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--cs-gap-4); padding-block-start: var(--cs-gap-5); border-block-start: 1px solid var(--cs-line); }
    .ticks { list-style: none; margin: -8px 0 0; padding: 0; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; font-size: var(--cs-t-xs); color: var(--cs-ink-2); font-variant-numeric: tabular-nums; }
    .ticks li { min-block-size: 1.2em; min-inline-size: 0; } .ticks .hour { white-space: nowrap; } .ticks li:nth-last-child(-n + 2) { display: flex; justify-content: flex-end; }
    .wx { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, 1fr); text-align: center; }
    .wx li { display: grid; justify-items: center; gap: 8px; padding-block: 14px; border-radius: 22px; }
    .wx li:first-child { background: var(--cs-veil-2); }
    .wx b { font-size: var(--cs-t-lg); font-weight: 400; }
    .wx .t, .wx .w { font-size: var(--cs-t-xs); color: var(--cs-ink-2); }
    .wx .w { display: inline-flex; align-items: center; gap: 3px; }
    .blocks { display: grid; grid-template-columns: 1fr 1fr; gap: var(--cs-gap-5); }
    .date h3 { font-size: var(--cs-t-md); font-weight: 600; letter-spacing: 0; margin-block-end: 8px; }
    .date p { display: flex; justify-content: space-between; gap: 8px; padding-block: 6px; font-size: var(--cs-t-sm); }
    .days li { display: grid; grid-template-columns: 7.5em 1fr 3.2em; align-items: center; gap: var(--cs-gap-3); min-height: 48px; }
    .days b { text-align: end; }
    .bar { block-size: 12px; border-radius: 6px; background: var(--cs-track); overflow: hidden; }
    .bar span { display: block; block-size: 100%; background: var(--cs-sun); border-radius: 6px; }
  `,
})
export class PlaceViewComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly saved = inject(SavedStore);
  protected readonly feedback = inject(FeedbackService);
  readonly target = input.required<PlaceTarget>();
  readonly data = input.required<PlaceData>();
  readonly now = input<Date>(new Date());
  readonly moment = input<Date | null>(null);
  readonly momentChange = output<Date | null>();
  /** The day of the arc when it is not today. */
  readonly day = input<Date | null>(null);
  readonly meet = input(false);
  /** The 3D scene next to this text: it stands in the shared picture. */
  readonly scene = input<SceneComponent | undefined>(undefined);
  private readonly meeting = inject(MeetService);
  protected readonly sharing = signal(false);
  protected readonly copied = signal(false);
  /** The dragged moment, else half an hour from now. */
  protected readonly meetAt = computed(() => this.moment() ? roundTo15(this.moment()!, 'down') : roundTo15(new Date(this.now().getTime() + 30 * 60_000), 'up'));
  private readonly dayName = (d: Date) => {
    const date = istanbulDate(d), days = (Date.parse(date) - Date.parse(istanbulDate(this.now()))) / 86_400_000;
    return days === 0 ? null : days < 7 ? dayLabel(date, this.now(), this.i18n.locale(), (k) => this.i18n.t(k)) : longDay(d, this.i18n.locale());
  };
  protected readonly otherDay = computed(() => { const m = this.moment(); return m && !this.meet() ? this.dayName(m) : null; });
  protected readonly whenText = (d: Date) => [this.dayName(d), formatLocal(d, this.i18n.locale())].filter(Boolean).join(' ');

  protected async share(): Promise<void> {
    this.sharing.set(true);
    const p = this.target(), at = this.meetAt();
    const how = await this.meeting.invite({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, spot: !!p.spot, at, when: this.whenText(at), cityMag: this.data().cityMag, scene: this.scene() });
    this.sharing.set(false);
    if (how === 'copied') { this.copied.set(true); setTimeout(() => this.copied.set(false), 4000); }
  }
  protected readonly clock = computed(() => formatLocal(this.moment() ?? this.now(), this.i18n.locale()));
  protected readonly arcMode = computed(() => (sunPosition(this.now(), this.target().lat, this.target().lon).elevation < -0.833 ? 'night' as const : 'sun' as const));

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

  /** What the place's own sky can show at best: city light is the part that never changes. */
  protected readonly stars = computed(() => { const m = this.data().cityMag; return m == null || Number.isNaN(m) ? 0 : starsInView(faintestStar(m)); });

  protected save(): void {
    const p = this.target();
    if (this.saved.isSaved(p.id)) void this.saved.remove(p.id);
    else void this.saved.add({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, kind: p.spot?.kind });
  }
}
