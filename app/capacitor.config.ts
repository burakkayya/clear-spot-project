import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Release builds load the app over https and only talk to https endpoints. `CS_DEV=1 npx cap sync` allows the plain-http
 * local data server (http://10.0.2.2:8787 on the emulator) for development and test recordings.
 */
const dev = process.env['CS_DEV'] === '1';

const config: CapacitorConfig = {
  appId: 'app.clearspot',
  appName: 'ClearSpot',
  webDir: 'dist/app/browser',
  server: dev ? { androidScheme: 'http', cleartext: true } : { androidScheme: 'https' },
  android: { allowMixedContent: dev },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat_sun', iconColor: '#E0A400' },
    // Saved-place checks while the app is closed (Android WorkManager, ~hourly; iOS BGTask when allowed).
    BackgroundRunner: { label: 'app.clearspot.check', src: 'runners/background.js', event: 'checkSaved', repeat: true, interval: 60, autoStart: true },
  },
};

export default config;
