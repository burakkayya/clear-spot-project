import { isPlatformBrowser } from '@angular/common';
import { effect, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { AnchorStore } from './anchors.store';
import { appConfig } from './config';
import { I18nService } from './i18n.service';
import { native, onAndroid } from './native';
import { SavedStore } from './saved.store';
import { RUNNER_LABEL, runnerState, STATE_KEY } from '../../runner/runner-lib';

const MORNING_KEY = 'cs.morning', CLOCK_KEY = 'cs.morningAt';
const isClock = (v: string | null): v is string => !!v && /^\d{2}:\d{2}$/.test(v);
function readMorning(): string | null { try { const v = localStorage.getItem(MORNING_KEY); return isClock(v) ? v : null; } catch { return null; } }
/** The time last chosen, 08:30 at first. */
export function morningClock(): string { try { const v = localStorage.getItem(CLOCK_KEY); return isClock(v) ? v : '08:30'; } catch { return '08:30'; } }

/**
 * Saved-place notifications. All decisions run in the background runner (`src/runner/background.ts`, shared logic in
 * notify.core): the app hands it the saved places and the texts, and asks for a check on start and resume; Android also
 * runs it about hourly while the app is closed. The server never learns which places are saved.
 */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private readonly i18n = inject(I18nService);
  private readonly saved = inject(SavedStore);
  private readonly anchors = inject(AnchorStore);
  /** The morning message: off, or its time. */
  readonly morning = signal<string | null>(readMorning());
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private installed = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Keep the runner's copy current whenever places, plans or the language change.
    effect(() => { this.saved.places(); this.saved.plans(); this.i18n.lang(); if (this.installed) void this.sync(); });
    // a new home, work or time: rewrite the morning message and the widget at once
    effect(() => { this.anchors.list(); this.morning(); this.i18n.lang(); if (this.installed) this.soon(); });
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

  /** Give the background check its state and, with `run`, check now. */
  async sync(run = false): Promise<void> {
    if (!this.installed) return;
    await Promise.all([this.saved.load(), this.anchors.load()]);
    const { dict, en } = this.i18n.dicts();
    const state = runnerState({
      baseUrl: appConfig().dataBaseUrl, enabled: this.enabled(), locale: this.i18n.locale(), lang: this.i18n.lang(), platform: Capacitor.getPlatform(),
      anchors: this.anchors.list(), morning: this.morning(),
      places: this.saved.places(), plans: this.saved.plans(), dict, en });
    if (onAndroid()) return native.check({ label: RUNNER_LABEL, key: STATE_KEY, state: JSON.stringify(state), src: 'runners/background.js', event: 'checkSaved', run });
    const { BackgroundRunner } = await import('@capacitor/background-runner');
    await BackgroundRunner.dispatchEvent({ label: RUNNER_LABEL, event: 'syncState', details: state as any });
    if (run) await BackgroundRunner.dispatchEvent({ label: RUNNER_LABEL, event: 'checkSaved', details: {} });
  }

  async check(): Promise<void> {
    await Promise.all([this.saved.load(), this.anchors.load()]);
    if (this.enabled() && this.saved.places().length) await this.permit();
    return this.run();
  }

  async permit(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    const perm = await LocalNotifications.checkPermissions();
    return perm.display === 'granted' || (await LocalNotifications.requestPermissions()).display === 'granted';
  }

  /** Switch the morning message on (at a time) or off. Asks for permission only here. */
  async setMorning(clock: string | null): Promise<boolean> {
    if (clock && !(await this.permit())) return false;
    try { localStorage.setItem(MORNING_KEY, clock ?? 'off'); if (clock) localStorage.setItem(CLOCK_KEY, clock); } catch { /* ignore */ }
    this.morning.set(clock);
    return true;
  }

  /** One run for several changes in a row (the app's start brings three). */
  private soon(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), 1500);
  }

  private run(): Promise<void> {
    clearTimeout(this.timer);
    return this.sync(true);
  }
}
