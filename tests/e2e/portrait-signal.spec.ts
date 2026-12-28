import { createGameState } from '../../src/core/state';
import { awaitEggs, pan } from '../unit/waiting';
import { expect, seedSave, test } from './fixtures';

test('the other hero shows the urgent stove signal and the other notice remains reachable', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  const state = awaitEggs(createGameState(1), 2);
  Object.assign(state, { phase: 'service', tick: 205, activeCharacterId: 'hero-2' });
  state.items.push('second-burner');
  state.stations.stove = pan(0);
  state.stations.stove2 = pan(100);
  state.tally.served['fried-eggs'] = 5;
  state.tally.lost.queue = 1;
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  const lev = page.getByRole('button', { name: /^Лев,/ });
  await expect(lev.locator('.hero-signal-critical')).toContainText('Зніми зараз');
  await expect(lev).toHaveAccessibleName(/Яєчня перестоює: зніми зараз/);
  await expect(page.locator('.hero-signal')).toHaveCount(1);
  await page.locator('.hud-info').tap();
  const notice = page.locator('.shift-panel');
  await expect(notice).toContainText('5 обслужено');
  await expect(notice).toContainText('1 пішло');
  await expect(notice.locator('.day-notices li')).toHaveCount(2);
  const second = notice.getByText('Яєчня готова: зніми з плити (Плита 2)');
  await expect(second).toBeVisible();
  expect((await second.boundingBox())!.y + (await second.boundingBox())!.height).toBeLessThanOrEqual((await notice.boundingBox())!.y + (await notice.boundingBox())!.height);
  for (const element of [lev, page.locator('.hud-info'), notice, page.getByRole('button', { name: /^Міра,/ }), page.getByRole('button', { name: 'Огляд' })]) {
    const box = (await element.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(667);
    expect(box.y + box.height).toBeLessThanOrEqual(320);
  }
  await page.screenshot({ path: test.info().outputPath('portrait-signal.png') });
});
