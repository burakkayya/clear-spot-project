import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 }, // software WebGL + the map make first paint 3–9 s on a loaded machine
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4300', trace: 'retain-on-failure', ...devices['Pixel 7'] },
  // CS_GPU=1 draws on the Windows machine's own graphics card: the same tests, several times faster
  projects: [{ name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: process.env['CS_GPU'] ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : [] } } }],
  webServer: { command: 'node e2e/serve.mjs dist/app/browser 4300', port: 4300, reuseExistingServer: true },
});
