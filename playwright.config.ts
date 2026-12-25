import { defineConfig } from '@playwright/test';

const port = 4318;
const baseURL = `http://127.0.0.1:${port}`;
const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };
const timing = /@timing/;

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: true,
  reporter: 'list',
  use: {
    baseURL,
    // Every other spec tests the fresh build; offline.spec turns workers on.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', grepInvert: timing, use: { browserName: 'chromium', ...phone } },
    { name: 'webkit', grepInvert: timing, use: { browserName: 'webkit', ...phone } },
    // Frame-rate measurements need the machine to themselves: after the rest, one at a time.
    { name: 'chromium-timing', grep: timing, dependencies: ['chromium', 'webkit'], use: { browserName: 'chromium', ...phone } },
    { name: 'webkit-timing', grep: timing, dependencies: ['chromium-timing'], use: { browserName: 'webkit', ...phone } },
  ],
  webServer: [
    {
      command: `npm run build && npm run preview -- --host 127.0.0.1 --port 4317 --strictPort`,
      url: 'http://127.0.0.1:4317',
      reuseExistingServer: false,
    },
    {
      command: `npm run build:harness && npm run preview -- --mode harness --host 127.0.0.1 --port ${port} --strictPort`,
      url: baseURL,
      reuseExistingServer: false,
    },
  ],
});
