import { expect, seedSave, test } from './fixtures';
import { createGameState } from '../../src/core/state';
import { beginEvening } from '../../src/core/day';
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

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  test(`late game evening report and pause fit at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    const state = createGameState(1);
    Object.assign(state, { day: 40, cashMinor: 1_000_000, arrivals: [],
      story: { learned: [...strips.map(x => x.id), ...lessons.map(x => x.id), ...explanations.map(x => x.id)], hints: false } });
    state.ledger.openingMinor = state.cashMinor;
    beginEvening(state, []);
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    const pause = page.getByRole('dialog', { name: 'Пауза' });
    await expect(pause).toBeVisible();
    await page.addStyleTag({ content: '.dev-panel { display: none; }' });

    // Every control is reachable by scrolling the dialog, including the graphics settings.
    await pause.getByRole('button', { name: 'Графіка' }).tap();
    for (const control of await pause.locator('button, select, label:has(input)').all()) {
      await control.scrollIntoViewIfNeeded();
      await expect(control).toBeInViewport({ ratio: 1 });
      const box = await control.boundingBox();
      expect(box && [box.width >= 44, box.height >= 44]).toEqual([true, true]);
    }
    await pause.getByRole('button', { name: 'Графіка' }).tap();
    for (const button of await pause.locator('button').all()) {
      await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = await button.boundingBox();
      expect(box && [box.width >= 44, box.height >= 44]).toEqual([true, true]);
    }
    await pause.getByRole('button', { name: 'Перший тиждень' }).evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: test.info().outputPath('late-pause.png') });
    await pause.getByRole('button', { name: 'Продовжити' }).tap();
    const note = page.getByRole('note').getByRole('button', { name: 'Зрозуміло' });
    if (await note.isVisible()) await note.tap();
    const report = page.locator('.strategy-screen');
    await expect(report.getByRole('heading', { name: 'Вечір · День 40' })).toBeVisible();
    await report.getByRole('button', { name: 'Останні дні' }).tap();
    for (const button of await report.locator('button').all()) {
      await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = await button.boundingBox();
      expect(box && [box.width >= 44, box.height >= 44]).toEqual([true, true]);
    }
    const layoutProblems = await report.locator('button, dt, dd').evaluateAll(elements => elements.flatMap(el => {
      const r = el.getBoundingClientRect();
      const sibling = el.tagName === 'DT' ? el.nextElementSibling?.getBoundingClientRect() : null;
      return el.scrollWidth > el.clientWidth + 1 || (sibling && r.right > sibling.left) ? [el.textContent?.trim()] : [];
    }));
    expect(layoutProblems).toEqual([]);
    expect(await report.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    expect(await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0, 0]);
    await report.getByRole('heading', { name: 'Підсумок дня' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('late-evening.png') });
    await report.getByRole('button', { name: 'До ночі' }).tap();
    await expect(page.getByRole('heading', { name: 'Ніч · День 40' })).toBeVisible();
  });
}
