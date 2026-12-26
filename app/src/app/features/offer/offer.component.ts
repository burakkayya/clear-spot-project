import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { AnchorStore } from '../../core/anchors.store';
import { I18nService } from '../../core/i18n.service';
import { native, onAndroid } from '../../core/native';
import { morningClock, NotifyService } from '../../core/notify.service';
import { IconComponent } from '../../shared/icon.component';

const KEY = 'cs.offered';

/** Asked once, after the first everyday place is kept: should the answer come by itself, each morning or on the home screen? */
@Component({
  selector: 'cs-offer',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (open()) {
    <div class="offer" role="group" [attr.aria-label]="i18n.t('offer.q')" data-testid="offer">
      <p>{{ i18n.t('offer.q') }}</p>
      <button type="button" class="x" (click)="close()" [attr.aria-label]="i18n.t('offer.close')"><cs-icon name="close" [size]="16" /></button>
      <div class="ways">
        @if (!notify.morning()) { <button type="button" (click)="morning()"><cs-icon name="bell" [size]="18" />{{ i18n.t('offer.morning', { time: clock }) }}</button> }
        @if (canPin && !pinned()) { <button type="button" (click)="pin()"><cs-icon name="widget" [size]="18" />{{ i18n.t('offer.widget') }}</button> }
      </div>
    </div>
  }`,
  styles: `
    .offer { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 4px 8px; padding: 6px 8px 12px 18px; border-radius: var(--cs-r-card); background: var(--cs-veil-2); }
    :host-context([dir='rtl']) .offer { padding: 6px 18px 12px 8px; }
    p { font-weight: 600; font-size: var(--cs-t-sm); }
    .ways { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; padding-inline-end: 10px; }
    button { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding-inline: 16px; border-radius: var(--cs-r-pill); border: 0; background: var(--cs-solid); cursor: pointer; font-weight: 600; font-size: var(--cs-t-sm); }
    button:hover { background: var(--cs-solid-2); }
    .x { width: 44px; min-height: 44px; padding: 0; justify-content: center; background: none; }
  `,
})
export class OfferComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly notify = inject(NotifyService);
  private readonly anchors = inject(AnchorStore);
  protected readonly clock = morningClock();
  protected readonly canPin = onAndroid();
  protected readonly pinned = signal(false);
  private readonly done = signal(read());
  protected readonly open = computed(() => Capacitor.isNativePlatform() && !this.done() && this.anchors.list().length > 0 && !(this.notify.morning() && (this.pinned() || !this.canPin)));

  protected async morning(): Promise<void> { if (!(await this.notify.setMorning(this.clock))) this.close(); }
  protected async pin(): Promise<void> { this.pinned.set(true); await native.pinWidget().catch(() => undefined); }
  protected close(): void {
    this.done.set(true);
    try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
  }
}
function read(): boolean { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }
