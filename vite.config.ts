import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { gitCommit } from './scripts/harness-tools.mjs';
import { offlinePlugin } from './scripts/sw-plugin.ts';

const stress = 'tests/unit/stress.test.ts';

export default defineConfig(({ mode }) => {
  const harness = mode === 'harness';
  return {
    base: './',
    plugins: [react(), offlinePlugin()],
    define: {
      __HARNESS__: JSON.stringify(harness),
      __BUILD_COMMIT__: JSON.stringify(harness ? gitCommit() : 'unknown'),
    },
    build: { outDir: harness ? 'dist-harness' : 'dist' },
    test: {
      projects: [
        // Playwright owns tests/e2e.
        { extends: true, test: { name: 'unit', exclude: [...configDefaults.exclude, '.claude/**', 'tests/e2e/**', stress], maxWorkers: 4, sequence: { groupOrder: 0 } } },
        // Its wall-clock check must not compete with other test workers, so it runs after them.
        { extends: true, test: { name: 'stress', include: [stress], maxWorkers: 1, sequence: { groupOrder: 1 } } },
      ],
    },
  };
});
