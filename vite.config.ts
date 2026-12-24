import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { gitCommit } from './scripts/harness-tools.mjs';

export default defineConfig(({ mode }) => {
  const harness = mode === 'harness';
  return {
    base: './',
    plugins: [react()],
    define: {
      __HARNESS__: JSON.stringify(harness),
      __BUILD_COMMIT__: JSON.stringify(harness ? gitCommit() : 'unknown'),
    },
    build: { outDir: harness ? 'dist-harness' : 'dist' },
    test: {
      // Playwright owns tests/e2e.
      exclude: [...configDefaults.exclude, 'tests/e2e/**'],
    },
  };
});
