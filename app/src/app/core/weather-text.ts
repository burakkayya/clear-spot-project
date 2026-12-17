import { windClass, type Weather } from '@clearspot/engine';

/** "9° · açık · hafif rüzgâr" — a reading, not a forecast table. */
export function weatherLine(w: Weather, t: (k: string, p?: Record<string, string | number>) => string): string {
  const sky = w.precip !== 'none' ? t(`weather.${w.precip}`) : t(`weather.${w.sky}`);
  return [w.tempC !== null ? t('weather.temp', { t: w.tempC }) : null, sky, t(`wind.${windClass(w.windMs)}`)].filter(Boolean).join(' · ');
}

/** Icon for a reading (night clear → moon). */
export function weatherIcon(w: Weather, night: boolean): string {
  if (w.precip === 'snow') return 'snow';
  if (w.precip !== 'none') return 'cloudRain';
  if (w.sky === 'cloudy') return 'cloud';
  if (w.sky === 'partly') return 'cloudSun';
  return night ? 'moon' : 'sun';
}
