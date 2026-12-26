import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { I18nService, LANG_NAMES, LANGS, type Lang } from '../../core/i18n.service';
import { CountService } from '../../core/count.service';
import { morningClock, NotifyService } from '../../core/notify.service';
import { FooterNoteComponent } from '../../shared/footer-note.component';
import { IconComponent } from '../../shared/icon.component';
import { LogoComponent } from '../../shared/logo.component';

const read = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

@Component({
  selector: 'cs-settings',
  imports: [RouterLink, IconComponent, FooterNoteComponent, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page"><div class="inner">
      <div class="page-head"><a class="back" routerLink="/" [attr.aria-label]="i18n.t('nav.back')"><cs-icon name="back" /></a><h1>{{ i18n.t('nav.settings') }}</h1></div>
      <section class="card">
        <label class="field">{{ i18n.t('settings.lang') }}
          <select (change)="setLang($any($event.target).value)">
            @for (l of langs; track l) { <option [value]="l" [selected]="l === i18n.lang()" [attr.lang]="l">{{ names[l] }}</option> }
          </select>
        </label>
        <label class="field">{{ i18n.t('settings.quality') }}
          <select (change)="setQuality($any($event.target).value)">
            @for (q of qualities; track q) { <option [value]="q" [selected]="q === quality()">{{ i18n.t('quality.' + q) }}</option> }
          </select>
        </label>
        <label class="toggle"><input type="checkbox" role="switch" [checked]="notify()" (change)="setNotify($any($event.target).checked)" />{{ i18n.t('settings.notify') }}</label>
        <p class="muted">{{ i18n.t('settings.notifyHint') }}</p>
        @if (native) {
          <label class="toggle"><input type="checkbox" role="switch" [checked]="!!notifier.morning()" (change)="setMorning($any($event.target))" />{{ i18n.t('settings.morning') }}</label>
          @if (notifier.morning(); as m) { <label class="field clock">{{ i18n.t('settings.morningTime') }}<input type="time" [value]="m" (change)="setClock($any($event.target).value)" /></label> }
          <p class="muted">{{ i18n.t('settings.morningHint') }}</p>
        }
        <label class="toggle"><input type="checkbox" role="switch" [checked]="counter.on()" (change)="counter.set($any($event.target).checked)" />{{ i18n.t('settings.count') }}</label>
        <p class="muted">{{ i18n.t('settings.countHint') }}</p>
      </section>
      <section>
        <ul class="rows links">
          <li><a routerLink="/sources">{{ i18n.t('footer.sources') }}</a></li>
          <li><a routerLink="/legal/terms">{{ i18n.t('legal.terms') }}</a></li>
          <li><a routerLink="/legal/privacy">{{ i18n.t('legal.privacy') }}</a></li>
        </ul>
      </section>
      <cs-logo class="brand" />
      <cs-footer-note />
    </div></main>
  `,
  styles: `
    .brand { font-size: 1.75rem; }
    .toggle { display: flex; flex-direction: row-reverse; justify-content: space-between; align-items: center; gap: 14px; min-height: 48px; font-weight: 600; }
    .toggle input { appearance: none; flex: none; position: relative; width: 60px; height: 36px; margin: 0; border-radius: 18px; background: var(--cs-track); cursor: pointer; transition: background-color 200ms; }
    .toggle input::after { content: ''; position: absolute; top: 5px; inset-inline-start: 5px; width: 26px; height: 26px; border-radius: 50%; background: var(--cs-ink); transition: inset-inline-start 260ms var(--cs-ease), background-color 200ms; }
    .toggle input:checked { background: var(--cs-pill); } .toggle input:checked::after { inset-inline-start: 29px; background: var(--cs-sun); }
    :host-context([data-theme='dark']) .toggle input:checked::after { background: var(--cs-on-pill); }
    .links a { display: flex; align-items: center; min-height: 60px; font-size: var(--cs-t-lg); letter-spacing: -0.02em; text-decoration: none; }
    .links a:hover { text-decoration: underline; text-underline-offset: 3px; }
  `,
})
export class SettingsPage {
  protected readonly i18n = inject(I18nService);
  protected readonly langs = LANGS;
  protected readonly names = LANG_NAMES;
  protected readonly qualities = ['auto', 'low', 'mid', 'high', '2d'];
  protected readonly quality = signal(read('cs.quality', 'auto'));
  protected readonly notify = signal(read('cs.notify', '1') === '1');
  protected setLang(l: Lang): void { this.i18n.setLang(l); }
  protected setQuality(q: string): void { this.quality.set(q); write('cs.quality', q); }
  protected readonly notifier = inject(NotifyService);
  protected readonly counter = inject(CountService);
  protected readonly native = Capacitor.isNativePlatform();
  protected async setMorning(box: HTMLInputElement): Promise<void> { if (!(await this.notifier.setMorning(box.checked ? morningClock() : null))) box.checked = false; }
  protected setClock(v: string): void { if (v) void this.notifier.setMorning(v); }
  protected setNotify(on: boolean): void { this.notify.set(on); write('cs.notify', on ? '1' : '0'); void this.notifier.sync(); }
}
