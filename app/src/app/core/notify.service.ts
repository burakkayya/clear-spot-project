import { isPlatformBrowser } from '@angular/common';
import { effect, inject, Injectable, PLATFORM_ID } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { appConfig } from './config';
import { I18nService } from './i18n.service';
import { SavedStore } from './saved.store';
import { RUNNER_LABEL, runnerState } from '../../runner/runner-lib';

/**
 * Saved-place notifications. All decisions run in the background runner (`src/runner/background.ts`, shared logic in
 * notify.core): the app hands it the saved places and the texts, and asks for a check on start and resume; Android also
 * runs it about hourly while the app is closed. The server never learns which places are saved.
 */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private readonly i18n = inject(I18nService);
  private readonly saved = inject(SavedStore);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private installed = false;

  constructor() {
    // Keep the runner's copy current whenever places, plans or the language change.
    effect(() => { this.saved.places(); this.saved.plans(); this.i18n.lang(); if (this.installed) void this.sync(); });
  }

  install(): void {
    if (!this.browser || !Capacitor.isNativePlatform()) return;
    this.installed = true;
    void import('@capacitor/app').then(({ App }) => App.addListener('resume', () => void this.check()));
    void this.check();
  }

  private enabled(): boolean {
    try { return localStorage.getItem('cs.notify') !== '0'; } catch { return true; }
  }

  async sync(): Promise<void> {
    if (!this.installed) return;
    await this.saved.load();
    const { BackgroundRunner } = await import('@capacitor/background-runner');
    const { dict, en } = this.i18n.dicts();
    await BackgroundRunner.dispatchEvent({ label: RUNNER_LABEL, event: 'syncState', details: runnerState({
      baseUrl: appConfig().dataBaseUrl, enabled: this.enabled(), locale: this.i18n.locale(), lang: this.i18n.lang(),
      places: this.saved.places(), plans: this.saved.plans(), dict, en }) as any });
  }

  /** Sync the runner and run one check now; returns how many notifications were raised. */
  async check(): Promise<number> {
    await this.sync();
    if (!this.enabled() || !this.saved.places().length) return 0;
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted' && (await LocalNotifications.requestPermissions()).display !== 'granted') return 0;
    const { BackgroundRunner } = await import('@capacitor/background-runner');
    const res = await BackgroundRunner.dispatchEvent<{ count: number }>({ label: RUNNER_LABEL, event: 'checkSaved', details: {} });
    return res?.count ?? 0;
  }
}
