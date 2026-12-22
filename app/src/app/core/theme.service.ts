import { isPlatformBrowser } from '@angular/common';
import { computed, effect, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { sunPosition } from '@clearspot/engine';
import { LocationService } from './location.service';
import { HORIZON, skyFor, sunOnScreen } from './sky';

export type Theme = 'light' | 'dark';
type Place = { lat: number; lon: number };
const ANKARA: Place = { lat: 39.925, lon: 32.837 };

/** Light from sunrise to sunset at the place, dark otherwise (the user's choice: no manual override). */
export function themeFor(now: Date, at: Place): Theme {
  return sunPosition(now, at.lat, at.lon).elevation > HORIZON ? 'light' : 'dark';
}

/** Paints the real sky of the user's place (or of a scrubbed moment) into the CSS variables every screen stands on. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly location = inject(LocationService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly now = signal(new Date());
  private readonly here = signal<Place>(ANKARA);
  /** Cloud cover 0–1 over the user, from the forecast. */
  readonly cloud = signal(0);
  /** A moment (and place) being looked at instead of now: dragging the day, scrolling the site. */
  readonly moment = signal<{ at: Date; place: Place; ownSun?: boolean } | null>(null);
  readonly elevation = computed(() => { const m = this.moment(), p = m?.place ?? this.here(); return sunPosition(m?.at ?? this.now(), p.lat, p.lon).elevation; });
  readonly theme = computed<Theme>(() => (this.elevation() > HORIZON ? 'light' : 'dark'));
  readonly sky = computed(() => skyFor(this.elevation(), this.moment() ? 0 : this.cloud()));

  constructor() {
    if (!this.browser) return;
    effect(() => {
      const root = document.documentElement, s = this.sky(), m = this.moment();
      const sun = sunOnScreen(m?.at ?? this.now(), m?.place ?? this.here());
      root.setAttribute('data-theme', this.theme());
      root.toggleAttribute('data-scrub', !!m);
      s.stops.forEach((c, i) => root.style.setProperty(`--sky-${i + 1}`, c));
      root.style.setProperty('--stars', s.stars.toFixed(2));
      root.style.setProperty('--glow', m?.ownSun ? '0' : s.glow.toFixed(2)); // some screens draw the sun themselves
      const high = Math.max(0, Math.min(1, (this.elevation() - 6) / 14)); // gold near the horizon, white above
      root.style.setProperty('--glow-c', `255 ${Math.round(232 + 21 * high)} ${Math.round(168 + 80 * high)}`);
      root.style.setProperty('--sun-x', `${sun.x.toFixed(2)}%`);
      root.style.setProperty('--sun-y', `${sun.y.toFixed(2)}%`);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.stops[0]);
    });
  }

  install(): void {
    if (!this.browser) return;
    const apply = () => { this.now.set(new Date()); this.here.set(this.location.current() ?? ANKARA); };
    apply();
    setInterval(apply, 60_000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') apply(); });
    // re-check as soon as the real location is known
    const check = setInterval(() => { if (this.location.current()) { apply(); clearInterval(check); } }, 500);
  }
}
