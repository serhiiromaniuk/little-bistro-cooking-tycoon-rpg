import { expect, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { openRooms } from '../../src/core/works';
import { hireWorker } from '../../src/core/staff';
import { staff } from '../../src/content/staff';
import { skills } from '../../src/content/skills';
import { strips } from '../../src/content/comics';
import { explanations, lessons } from '../../src/content/story';

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  test(`late game night tabs remain usable at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    const state = createGameState(1);
    Object.assign(state, { day: 40, phase: 'night', cashMinor: 1_000_000, batches: [],
      skills: skills.filter(({ id, comingSoon }) => !comingSoon && id !== 'J04' && id !== 'J05').map(({ id }) => id),
      story: { learned: [...strips.map(x => x.id), ...lessons.map(x => x.id), ...explanations.map(x => x.id)], hints: false } });
    state.works = { projectId: 'larger-hall', daysLeft: 0 }; openRooms(state);
    state.wroteOff = true; state.breaks = 3; state.mastery = { toast: 8 };
    state.ledger.openingMinor = state.cashMinor;
    state.lab.book = [{ variantId: 'toast-cheese-mozzarella', name: 'Тепла мрія' }];
    for (const worker of staff) expect(hireWorker(state, worker.id)).toEqual([{ type: 'WORKER_HIRED', workerId: worker.id }]);
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    const note = page.getByRole('note').getByRole('button', { name: 'Зрозуміло' });
    if (await note.isVisible()) await note.tap();
    await page.addStyleTag({ content: '.dev-panel { display: none; }' });
    const tabs = ['Запаси', 'Магазин', 'Меню', 'Персонал', 'Зміна', 'Будівництво', 'Декор', 'Навички', 'Книга', 'Лабораторія'];
    const tabProblems = await page.locator('.night-tabs button').evaluateAll(buttons => buttons.flatMap((button, i) => {
      const r = button.getBoundingClientRect();
      const overlaps = buttons.slice(i + 1).some(other => {
        const b = other.getBoundingClientRect();
        return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
      });
      return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || overlaps || button.scrollWidth > button.clientWidth + 1
        ? [button.textContent?.trim()] : [];
    }));
    expect(tabProblems).toEqual([]);
    for (const name of tabs) {
      const tab = page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name, exact: true });
      await tab.tap();
      await expect(tab).toHaveAttribute('aria-pressed', 'true');
      const problems = await page.locator('.night-head button, .night-body button:not(.skill-node)').evaluateAll(buttons => buttons.flatMap(button => {
        const r = button.getBoundingClientRect();
        if (!r.width || !r.height) return [];
        return r.width < 44 || r.height < 44 ? [`${button.textContent?.trim()}: ${r.width}×${r.height}`] : [];
      }));
      expect(problems, name).toEqual([]);
      expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
    }
    await expect(page.getByRole('region', { name: 'Сімейна лабораторія' })).toContainText('Тепла мрія');
    await page.screenshot({ path: test.info().outputPath('late-night.png') });
  });
}
