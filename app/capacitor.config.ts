import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.clearspot',
  appName: 'ClearSpot',
  webDir: 'dist/app/browser',
  server: { androidScheme: 'http', cleartext: true },
  android: { allowMixedContent: true },
  plugins: { LocalNotifications: { smallIcon: 'ic_stat_sun', iconColor: '#E0A400' } },
};

export default config;
