import { Capacitor } from '@capacitor/core';

/** "Go" opens the platform's own maps app with directions (a link, not an API call). */
export function directionsUrl(lat: number, lon: number, platform = Capacitor.getPlatform()): string {
  const dest = `${lat},${lon}`;
  if (platform === 'android') return `google.navigation:q=${dest}`;
  if (platform === 'ios') return `maps://?daddr=${dest}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
}
