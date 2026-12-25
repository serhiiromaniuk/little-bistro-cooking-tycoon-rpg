import { filesContaining, gitCommit } from '../../scripts/harness-tools.mjs';
import { expect, test } from './fixtures';

test('harness exposes build metadata', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => window.__bistro)).toEqual({
    commit: gitCommit(),
    mode: 'harness',
    renderer: null,
    games: 0,
    selected: null,
    actorCount: 0,
  });
});

test('production files contain no harness code', () => {
  // The global, the start screen and the result screen.
  expect(filesContaining('dist', '__bistro')).toEqual([]);
  for (const text of ['harness-group', 'bistro-run.json']) {
    expect(filesContaining('dist', text).filter(path => !path.endsWith('.css'))).toEqual([]);
  }
});
