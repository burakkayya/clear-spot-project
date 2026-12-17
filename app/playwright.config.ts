import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 }, // software WebGL + the map make first paint 3–9 s on a loaded machine
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4300', trace: 'retain-on-failure', ...devices['Pixel 7'] },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: { command: 'node e2e/serve.mjs dist/app/browser 4300', port: 4300, reuseExistingServer: true },
});
