import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { parseSharedLocation } from './share-intent';

/** Receives text forwarded by MainActivity (Android share / open-with) and opens that point. */
@Injectable({ providedIn: 'root' })
export class ShareHandler {
  private readonly router = inject(Router);

  install(): void {
    (globalThis as any).__csShare = (text: string) => {
      const loc = parseSharedLocation(text);
      if (loc) void this.router.navigate(['/point'], { queryParams: { lat: loc.lat, lon: loc.lon, ...(loc.name ? { name: loc.name } : {}) } });
    };
  }
}
