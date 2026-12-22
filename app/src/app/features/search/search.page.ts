import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n.service';
import { PhotonService, type Place } from '../../core/photon.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'cs-search',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page"><div class="inner">
      <div class="bar">
        <a class="back" routerLink="/" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a>
        <label class="box"><cs-icon name="search" /><span class="visually-hidden">{{ i18n.t('search.placeholder') }}</span>
          <input type="search" autofocus [placeholder]="i18n.t('search.placeholder')" (input)="onInput($any($event.target).value)" autocomplete="off" enterkeyhint="search" />
        </label>
      </div>
      @if (error()) { <p class="say">{{ i18n.t('search.error') }}</p> }
      @if (results().length) {
        <ul class="rows">
          @for (r of results(); track $index) {
            <li><a class="hit" [routerLink]="['/point']" [queryParams]="{ lat: r.lat, lon: r.lon, name: r.name }">
              <cs-icon name="pin" /><span><b>{{ r.name }}</b>@if (r.detail) { <small>{{ r.detail }}</small> }</span></a></li>
          }
        </ul>
      } @else if (!query()) {
        <p class="say">{{ i18n.t('search.hint') }}</p>
      } @else if (!busy()) {
        <p class="say">{{ i18n.t('search.none') }}</p>
      }
    </div></main>
  `,
  styles: `
    .bar { display: flex; align-items: center; gap: 10px; }
    .box { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; min-height: 56px; padding-inline: 20px; border-radius: var(--cs-r-pill); background: var(--cs-solid); box-shadow: var(--cs-float); color: var(--cs-ink-2); }
    .box input { flex: 1; min-width: 0; border: 0; background: transparent; font-size: 1.0625rem; outline: none; color: var(--cs-ink); }
    .box input::placeholder { color: var(--cs-ink-2); opacity: 1; }
    .box:focus-within { outline: 3px solid var(--cs-focus); outline-offset: 2px; }
    .hit { display: flex; gap: 16px; align-items: center; min-height: 72px; text-decoration: none; transition: padding 220ms var(--cs-ease); }
    .hit:hover { padding-inline-start: 8px; }
    .hit span { display: grid; min-width: 0; } .hit b { font-size: var(--cs-t-lg); font-weight: 400; letter-spacing: -0.02em; overflow-wrap: anywhere; } .hit small { color: var(--cs-ink-2); font-size: var(--cs-t-sm); }
    .say { font-size: var(--cs-t-lg); line-height: 1.45; max-width: 34ch; margin-block-start: var(--cs-gap-4); }
  `,
})
export class SearchPage {
  protected readonly i18n = inject(I18nService);
  private readonly photon = inject(PhotonService);
  protected readonly results = signal<Place[]>([]);
  protected readonly query = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ctrl: AbortController | null = null;

  protected onInput(q: string): void {
    this.query.set(q.trim());
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(q), 250);
  }

  private async run(q: string): Promise<void> {
    this.ctrl?.abort();
    this.ctrl = new AbortController();
    this.busy.set(true);
    this.error.set(false);
    try {
      this.results.set(await this.photon.search(q, this.i18n.lang(), this.ctrl.signal));
    } catch (e) {
      if ((e as Error).name !== 'AbortError') { this.error.set(true); this.results.set([]); }
    } finally {
      this.busy.set(false);
    }
  }
}
