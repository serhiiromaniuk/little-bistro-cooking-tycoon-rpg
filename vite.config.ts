import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    // Playwright owns tests/e2e.
    exclude: [...configDefaults.exclude, 'tests/e2e/**'],
  },
});
