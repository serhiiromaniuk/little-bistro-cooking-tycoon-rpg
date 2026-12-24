import { defineConfig } from '@playwright/test';

const port = 4318;
const baseURL = `http://127.0.0.1:${port}`;
const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: true,
  reporter: 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', ...phone } },
    { name: 'webkit', use: { browserName: 'webkit', ...phone } },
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
