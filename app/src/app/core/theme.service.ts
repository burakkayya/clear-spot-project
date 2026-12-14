import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { sunPosition } from '@clearspot/engine';
import { LocationService } from './location.service';

export type Theme = 'light' | 'dark';
const ANKARA = { lat: 39.925, lon: 32.837 };
/** Apparent sunrise/sunset: the sun's centre 0.833° below the horizon. */
const HORIZON = -0.833;

/** Light from sunrise to sunset at the place, dark otherwise (the user's choice: no manual override). */
export function themeFor(now: Date, at: { lat: number; lon: number }): Theme {
  return sunPosition(now, at.lat, at.lon).elevation > HORIZON ? 'light' : 'dark';
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly location = inject(LocationService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly theme = signal<Theme>('light');

  install(): void {
    if (!this.browser) return;
    const apply = () => {
      const t = themeFor(new Date(), this.location.current() ?? ANKARA);
      this.theme.set(t);
      document.documentElement.setAttribute('data-theme', t);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#1c1914' : '#f6f0e3');
    };
    apply();
    setInterval(apply, 60_000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') apply(); });
    // re-check as soon as the real location is known
    const check = setInterval(() => { if (this.location.current()) { apply(); clearInterval(check); } }, 500);
  }
}
