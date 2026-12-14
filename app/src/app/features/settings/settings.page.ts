import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService, LANG_NAMES, LANGS, type Lang } from '../../core/i18n.service';
import { NotifyService } from '../../core/notify.service';
import { FooterNoteComponent } from '../../shared/footer-note.component';
import { IconComponent } from '../../shared/icon.component';

const read = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

@Component({
  selector: 'cs-settings',
  imports: [RouterLink, IconComponent, FooterNoteComponent],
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
        <label class="toggle"><input type="checkbox" [checked]="notify()" (change)="setNotify($any($event.target).checked)" />{{ i18n.t('settings.notify') }}</label>
        <p class="muted">{{ i18n.t('settings.notifyHint') }}</p>
      </section>
      <section class="card">
        <ul class="rows links">
          <li><a routerLink="/sources">{{ i18n.t('footer.sources') }}</a></li>
          <li><a routerLink="/legal/terms">{{ i18n.t('legal.terms') }}</a></li>
          <li><a routerLink="/legal/privacy">{{ i18n.t('legal.privacy') }}</a></li>
        </ul>
      </section>
      <cs-footer-note />
    </div></main>
  `,
  styles: `
    .toggle { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 600; }
    .toggle input { width: 22px; height: 22px; accent-color: var(--cs-sea-deep); }
    .links a { display: block; padding-block: 12px; color: inherit; font-weight: 600; text-decoration: none; }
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
  private readonly notifier = inject(NotifyService);
  protected setNotify(on: boolean): void { this.notify.set(on); write('cs.notify', on ? '1' : '0'); void this.notifier.sync(); }
}
