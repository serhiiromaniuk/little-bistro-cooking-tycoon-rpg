import { defineConfig } from '@playwright/test';

// Agents working side by side set E2E_PORT; the harness build takes the port after it.
const plainPort = Number(process.env.E2E_PORT ?? 4317);
const port = plainPort + 1;
const baseURL = `http://127.0.0.1:${port}`;
const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };
const timing = /@timing/;
// Specs about game rules played through the UI run in Chromium alone: WebKit would only repeat them. Specs
// about the engine's own work (layout, touch areas, storage, offline, pause and page life, focus, drawing
// art) run in both. A spec goes on this list whole; one rules test in a mixed spec is tagged `oneEngine`.
const rulesOnly = ['assistant-room', 'auto-stop-list', 'breakdowns', 'cook', 'critic', 'departures', 'district',
  'hall-team', 'keeping', 'keystones', 'new-recipe', 'one-food', 'passing', 'radar', 'recipe-basket', 'regular',
  'service', 'shelf', 'staff', 'suppliers', 'temporary-repair', 'traditions', 'ware-round', 'worker-priorities'];

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: true,
  // Concurrent software renderers can stall the frame loop long enough to pause a shift.
  workers: 4,
  reporter: 'list',
  use: {
    baseURL,
    // Every other spec tests the fresh build; offline.spec turns workers on.
    serviceWorkers: 'block',
    // Recording a trace of every test took a quarter of the run; rerun a failed spec with `--trace on`.
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', grepInvert: timing, use: { browserName: 'chromium', ...phone } },
    { name: 'webkit', grepInvert: [timing, /@chromium/], testIgnore: rulesOnly.map(name => `**/${name}.spec.ts`), use: { browserName: 'webkit', ...phone } },
    // Frame-rate measurements and software WebGL need the machine to themselves: after the rest, one at a time.
    { name: 'chromium-timing', grep: timing, workers: 1, dependencies: ['chromium', 'webkit'], use: { browserName: 'chromium', ...phone } },
    { name: 'webkit-timing', grep: timing, workers: 1, dependencies: ['chromium-timing'], use: { browserName: 'webkit', ...phone } },
  ],
  webServer: [
    {
      command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${plainPort} --strictPort`,
      url: `http://127.0.0.1:${plainPort}`,
      reuseExistingServer: false,
    },
    {
      command: `npm run build:harness && npm run preview -- --mode harness --host 127.0.0.1 --port ${port} --strictPort`,
      url: baseURL,
      reuseExistingServer: false,
    },
  ],
});
