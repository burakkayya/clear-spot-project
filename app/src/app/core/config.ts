import { Capacitor } from '@capacitor/core';

/** Endpoints. On the Android emulator the host machine is 10.0.2.2. Override with window.__CLEARSPOT_CONFIG__. */
export interface AppConfig { dataBaseUrl: string; photonUrl: string; apiBaseUrl: string; /** Where shared links open. */ siteUrl: string }

export function appConfig(): AppConfig {
  const override = (globalThis as any).__CLEARSPOT_CONFIG__ as Partial<AppConfig> | undefined;
  const host = Capacitor.getPlatform() === 'android' ? '10.0.2.2' : 'localhost';
  return {
    dataBaseUrl: `http://${host}:8787`,
    photonUrl: `http://${host}:2322`,
    apiBaseUrl: `http://${host}:8788`,
    siteUrl: Capacitor.isNativePlatform() ? 'https://clearspot.example' : (globalThis.location?.origin ?? 'https://clearspot.example'),
    ...override,
  };
}
