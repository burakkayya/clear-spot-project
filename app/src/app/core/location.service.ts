import { Injectable, signal } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';

export interface LatLon { lat: number; lon: number }

/** Device location. Stays on the device: it is only passed to the on-device engine. */
@Injectable({ providedIn: 'root' })
export class LocationService {
  readonly current = signal<LatLon | null>(null);
  readonly denied = signal(false);

  async locate(): Promise<LatLon | null> {
    try {
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 });
      const p = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      this.current.set(p);
      return p;
    } catch {
      this.denied.set(true);
      return null;
    }
  }

  set(p: LatLon): void {
    this.current.set(p);
  }
}
