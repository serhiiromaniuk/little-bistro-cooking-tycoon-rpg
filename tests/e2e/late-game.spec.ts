import { busyEvening, checkMenuScroll, fullNight } from './late-game-fixture';
import type { Page } from '@playwright/test';
import { faults } from './access-audit';
import { expect, seedSave, test } from './fixtures';
import { createGameState, type GameState } from '../../src/core/state';
import { LOAN_MINOR } from '../../src/core/ledger';
import { findSkill } from '../../src/content/skills';
import { strips } from '../../src/content/comics';
import { explanations, lessons } from '../../src/content/story';

const sizes = [{ width: 667, height: 320 }, { width: 844, height: 390 }];
const allSizes = [...sizes, { width: 926, height: 428 }, { width: 915, height: 412 }];
const everyNote = [...strips.map(x => x.id), ...lessons.map(x => x.id), ...explanations.map(x => x.id)];

/** Little money, no food and no staff, with works under way: the night's help cards and refusals. */
function shortNight(help: 'loan' | 'supplies'): GameState {
  const state = createGameState(1);
  const learned = new Set<string>();
  const learn = (id: string) => { findSkill(id)!.prerequisites.forEach(learn); learned.add(id); };
  ['F07', 'D06', 'D08', 'D09', 'D11', 'D12'].forEach(learn);
  Object.assign(state, { day: 40, phase: 'night', cashMinor: 500, batches: [], shiftHours: 15, skills: [...learned], wroteOff: true, breaks: 3, mastery: { toast: 100 },
    story: { learned: everyNote.filter(id => id !== 'works'), opened: [], hints: true } });
  state.works = { projectId: 'larger-hall', daysLeft: 3 };
  if (help === 'supplies') state.loan = { borrowedDay: 38, owedMinor: LOAN_MINOR, repaidDay: null };
  state.ledger.openingMinor = state.cashMinor;
  return state;
}

/**
 * Everything on the night screen that is under 44 px, cut, lying over something else or scrolling
 * sideways. The skill map pans, so what it has out of view is not cut.
 */
function layoutProblems(page: Page, selector = '.night-screen') {
  return page.evaluate((selector) => {
    const problems: string[] = [];
    const screen = document.querySelector(selector)!;
    type Box = { left: number; top: number; right: number; bottom: number };
    type Piece = { el: Element; name: string; rect: Box; seen: Box | null; scroller: Element | null; control: Element | null };
    const overflows = (el: Element) => { const { overflowX, overflowY } = getComputedStyle(el); return overflowX !== 'visible' || overflowY !== 'visible'; };
    const piece = (el: Element, name: string, rect: Box, control: Element | null): Piece => {
      let seen: Box | null = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }, scroller: Element | null = null;
      for (let up = el === control ? el.parentElement : el; up && up !== document.body; up = up.parentElement) {
        if (!overflows(up)) continue;
        scroller ??= up;
        const clip: DOMRect = up.getBoundingClientRect();
        if (seen) seen = { left: Math.max(seen.left, clip.left), top: Math.max(seen.top, clip.top), right: Math.min(seen.right, clip.right), bottom: Math.min(seen.bottom, clip.bottom) };
        if (seen && (seen.right <= seen.left || seen.bottom <= seen.top)) seen = null;
      }
      return { el, name, rect, seen, scroller, control };
    };
    const label = (el: Element) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40);
    const controls = [...screen.querySelectorAll('button, select, input, summary'), ...document.querySelectorAll('.back-button, .fullscreen-note button')]
      .filter(el => el.checkVisibility()).map(el => piece(el, label(el), el.getBoundingClientRect(), el));
    for (const { el, name, rect } of controls) {
      const width = rect.right - rect.left, height = rect.bottom - rect.top;
      if (width < 43.9 || height < 43.9) problems.push(`small: ${name} ${Math.round(width)}×${Math.round(height)}`);
      if (el instanceof HTMLSelectElement || el instanceof HTMLInputElement) {
        const style = getComputedStyle(el), pen = document.createElement('canvas').getContext('2d')!;
        pen.font = `${style.fontSize} ${style.fontFamily}`;
        const text = el instanceof HTMLSelectElement ? el.selectedOptions[0]?.textContent ?? '' : el.value || el.placeholder;
        const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - (el instanceof HTMLSelectElement ? 18 : 0);
        if (pen.measureText(text).width > room + 1) problems.push(`cut field: ${text}`);
      }
    }
    const texts: Piece[] = [];
    const nodes: Node[] = [];
    for (const root of [screen, ...document.querySelectorAll('.fullscreen-note')]) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
    }
    for (const node of nodes) {
      const el = node.parentElement!;
      if (!node.textContent!.trim() || el.closest('option, svg') || !el.checkVisibility()) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      const control = el.closest('button, summary');
      for (const rect of range.getClientRects()) if (rect.width > 1) texts.push(piece(el, node.textContent!.trim().slice(0, 40), rect, control));
    }
    for (const { el, name, rect, control } of texts) {
      if (control) {
        const box = control.getBoundingClientRect();
        if (rect.left < box.left - 1 || rect.right > box.right + 1 || rect.top < box.top - 2 || rect.bottom > box.bottom + 2) problems.push(`spills out of its button: ${name}`);
      }
      if (el.closest('.skill-map')) continue;
      let left = 0, right = innerWidth;
      for (let up: Element | null = el; up; up = up.parentElement) if (overflows(up)) {
        const clip = up.getBoundingClientRect(); left = Math.max(left, clip.left); right = Math.min(right, clip.right);
      }
      if (rect.left < left - 1 || rect.right > right + 1) problems.push(`cut sideways: ${name}`);
    }
    const pieces = [...controls, ...texts];
    pieces.forEach((a, i) => pieces.slice(i + 1).forEach(b => {
      if (a.control && a.control === b.control || a.control?.contains(b.el) || b.control?.contains(a.el)) return;
      // Within one scrolling box the layout itself counts; across boxes only what is in view.
      const one = a.scroller === b.scroller ? a.rect : a.seen, two = a.scroller === b.scroller ? b.rect : b.seen;
      if (!one || !two) return;
      const x = Math.min(one.right, two.right) - Math.max(one.left, two.left), y = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
      // Neighbouring lines of text share a few pixels of their boxes.
      if (x > 1 && y > (a.control === a.el || b.control === b.el ? 1 : 4)) problems.push(`overlap: ${a.name} × ${b.name}`);
    }));
    for (const el of screen.querySelectorAll('*')) {
      if (!el.checkVisibility() || el.closest('svg') || el.matches('input, select, .skill-map')) continue;
      const style = getComputedStyle(el);
      const sideways = style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1;
      const hidden = style.overflowY === 'hidden' && el !== screen && el.scrollHeight > el.clientHeight + 1;
      if (sideways || hidden) problems.push(`cut box: ${el.className || el.tagName}`);
    }
    const root = document.documentElement;
    if (scrollX || scrollY || root.scrollWidth > innerWidth || root.scrollHeight > innerHeight) problems.push('the page scrolls');
    return [...new Set(problems)];
  }, selector);
}

async function openNight(page: Page, size: { width: number; height: number }, state: GameState) {
  await page.setViewportSize(size);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await seedSave(page, state);
  await page.reload();
  await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await expect(page.locator('.night-screen')).toBeVisible();
  // Without fullscreen, as on an iPhone, a note stands at the right edge until it is closed.
  await expect(page.locator('.fullscreen-note')).toBeVisible();
  await page.addStyleTag({ content: '.dev-panel { display: none; }' });
}

async function closeNote(page: Page) {
  await page.locator('.fullscreen-note button').tap();
  await expect(page.locator('.fullscreen-note')).toHaveCount(0);
}

for (const size of allSizes) for (const large of [false, true]) test(`night keyboard focus wraps around visible controls at ${size.width}, large text ${large}`, async ({ page }) => {
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  await openNight(page, size, fullNight());
  const screen = page.locator('.night-screen');
  const first = screen.getByRole('button', { name: 'Перейти до ранку' });
  // The note remains reachable, while closed stock cards are skipped.
  const last = page.locator('.fullscreen-note button');
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await last.tap();
  const back = page.locator('.back-button');
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(back).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await page.screenshot({ path: test.info().outputPath('night-focus.png') });
});

/** Opens each tab, unfolds what folds, checks it and then its far end. */
async function auditTabs(page: Page, tabs: readonly string[], size: { width: number; height: number }, capture = false) {
  const found: Record<string, string[]> = {};
  for (const name of tabs) {
    const tab = page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name, exact: true });
    await tab.tap();
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    for (const summary of await page.locator('.night-body summary').all()) await summary.tap();
    const problems = await layoutProblems(page);
    const body = page.locator('.night-body');
    await body.evaluate(el => el.scrollTo(0, el.scrollHeight));
    problems.push(...(await layoutProblems(page)).filter(problem => !problems.includes(problem)));
    if (problems.length) found[name] = problems;
    if (capture || problems.length) await page.screenshot({ path: test.info().outputPath(`${name}-${size.width}-end.png`) });
    await body.evaluate(el => el.scrollTo(0, 0));
    if (capture || problems.length) await page.screenshot({ path: test.info().outputPath(`${name}-${size.width}.png`) });
  }
  return found;
}

const tabs = ['Запаси', 'Магазин', 'Меню', 'Персонал', 'Зміна', 'Будівництво', 'Декор', 'Герої', 'Книга'];

for (const size of allSizes) for (const large of [false, true]) test(`skill confirmation and close return keyboard focus at ${size.width}, large text ${large}`, async ({ page }) => {
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  await openNight(page, size, fullNight());
  await closeNote(page);
  const heroes = page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name: 'Герої', exact: true });
  await heroes.focus();
  await page.keyboard.press('Enter');
  let found = false;
  for (const node of await page.locator('.skill-node').all()) {
    await node.focus();
    await page.keyboard.press('Enter');
    const action = page.locator('.skill-learn');
    if (await action.isEnabled()) {
      await action.focus();
      await page.keyboard.press('Enter');
      if (await page.locator('.skill-confirm').count()) {
        await expect(action).toBeFocused();
        await page.keyboard.press('Tab');
        const no = page.getByRole('button', { name: 'Ні', exact: true });
        await expect(no).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(action).toBeFocused();
        const close = page.getByRole('button', { name: 'Закрити', exact: true });
        await close.focus();
        await page.keyboard.press('Enter');
        await expect(node).toBeFocused();
        found = true;
        break;
      }
    }
  }
  expect(found).toBe(true);
});

for (const size of allSizes) for (const large of [false, true]) test(`night sections and cards follow keyboard order at ${size.width}, large text ${large}`, async ({ page }) => {
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  await openNight(page, size, fullNight());
  await closeNote(page);
  const rail = page.getByRole('navigation', { name: 'Ніч' });
  const buttons = rail.getByRole('button');
  for (let i = 0; i < await buttons.count(); i++) {
    const tab = buttons.nth(i);
    await tab.focus();
    if (i + 1 < await buttons.count()) {
      await page.keyboard.press('Tab');
      await expect(buttons.nth(i + 1)).toBeFocused();
      await tab.focus();
    }
    await page.keyboard.press('Enter');
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    await expect(tab).toBeFocused();
    const card = page.locator('.night-body details').filter({ has: page.locator('button:not(:disabled), select:not(:disabled), input:not(:disabled)') }).first();
    if (await card.count()) {
      const summary = card.locator('summary').first();
      await summary.focus();
      await page.keyboard.press('Enter');
      await expect(card).toHaveAttribute('open', '');
      const first = card.locator('button:not(:disabled), select:not(:disabled), input:not(:disabled)').first();
      await page.keyboard.press('Tab');
      await expect(first).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(summary).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(card).not.toHaveAttribute('open', '');
      await page.keyboard.press('Tab');
      await expect(first).not.toBeFocused();
    }
  }
});

for (const size of allSizes) for (const large of [false, true]) test(`night hint dismissal returns keyboard focus at ${size.width}, large text ${large}`, async ({ page }) => {
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  await openNight(page, size, shortNight('supplies'));
  await closeNote(page);
  const hint = page.locator('.night-body .hint-card');
  await expect(hint).toBeVisible();
  await hint.getByRole('button', { name: 'Зрозуміло' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.night-tabs button[aria-pressed="true"]')).toBeFocused();
});

for (const size of allSizes) for (const large of [false, true]) test(`night Ukrainian text at ${size.width}, large text ${large}`, async ({ page }) => {
  test.slow();
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  for (const [night, names] of [[shortNight('supplies'), tabs], [fullNight(), ['Лабораторія']]] as const) {
    await openNight(page, size, night);
    await closeNote(page);
    for (const name of names) {
      await page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name, exact: true }).tap();
      for (const summary of await page.locator('.night-body summary').all()) await summary.tap();
      const english = await page.locator('.night-screen').evaluate(root => {
        const found: string[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement!;
          if (parent.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !parent.closest('option, svg') && /[A-Za-z]/.test(node.textContent ?? '')) found.push(node.textContent!.trim());
        }
        for (const el of root.querySelectorAll('[aria-label], [placeholder], option:checked')) {
          if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
          for (const value of [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.matches('option') ? el.textContent : null]) if (value && /[A-Za-z]/.test(value)) found.push(value);
        }
        return found;
      });
      expect.soft(english, name).toEqual([]);
      if (size.width === 844) await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
    }
  }
});

for (const size of allSizes) for (const large of [false, true]) test(`night controls have accessible names at ${size.width}, large text ${large}`, async ({ page }) => {
  test.slow();
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  // The short night shows the hint card; only the full one has the laboratory.
  for (const [night, names] of [[shortNight('supplies'), tabs], [fullNight(), ['Лабораторія']]] as const) {
  await openNight(page, size, night);
  await closeNote(page);
  if (names === tabs) await expect(page.locator('.night-body .hint-card')).toBeVisible();
  for (const name of names) {
    await page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name, exact: true }).tap();
    for (const summary of await page.locator('.night-body summary').all()) await summary.tap();
    for (const control of await page.locator('.night-screen button, .night-screen select, .night-screen input, .night-screen summary').all()) {
      if (await control.isVisible()) await expect(control, `${name}: ${await control.evaluate(el => el.outerHTML.slice(0, 250))}`).toHaveAccessibleName(/\S/);
    }
  }
  }
});

/** Contrast and names only: the shared audit's layout and safe edges have their own checks. */
async function readingFaults(page: Page) {
  return (await faults(page.locator('.night-screen'))).filter(fault => /^(contrast|edge under|meter under|no spoken|picture without|not Ukrainian)/.test(fault));
}

/** Controls that sound alike in one section cannot be told apart by ear. */
async function sameNames(page: Page) {
  const names = (await page.locator('.night-body').ariaSnapshot()).split('\n')
    .flatMap(line => line.match(/^\s*- (?:button|combobox|searchbox|textbox|checkbox) "(?:[^"\\]|\\.)*"/)?.[0].trim() ?? []);
  return [...new Set(names.filter((name, i) => names.indexOf(name) !== i))];
}

/**
 * Every night section with its cards opened, every skill's details and question, and the three nights
 * that differ: emergency food with a hint, the loan, and a full bistro.
 */
async function walkNight(page: Page, size: { width: number; height: number }, check: (name: string) => Promise<void>, section: (name: string) => Promise<void> = async () => {}, prepare: () => Promise<unknown> = async () => {}) {
  for (const [night, names] of [[shortNight('supplies'), tabs], [shortNight('loan'), ['Запаси']], [fullNight(), [...tabs, 'Лабораторія']]] as const) {
    await openNight(page, size, night);
    await prepare();
    await check('with the note');
    await closeNote(page);
    for (const name of names) {
      await page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name, exact: true }).tap();
      for (const summary of await page.locator('.night-body summary').all()) await summary.tap();
      await check(name);
      await section(name);
      await page.locator('.night-body').evaluate(el => el.scrollTo(0, 0));
      if (size.width === 844) await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
    }
    if (!(names as readonly string[]).includes('Герої')) continue;
    await page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name: 'Герої', exact: true }).tap();
    for (const node of await page.locator('.skill-node').all()) {
      await node.evaluate(el => (el as HTMLElement).click());
      const name = (await page.locator('.skill-details h3').textContent())!;
      await check(name);
      const action = page.locator('.skill-learn');
      if (await action.isEnabled()) {
        await action.tap();
        if (await page.locator('.skill-confirm').count()) {
          await check(`${name}, confirm`);
          await page.getByRole('button', { name: 'Ні', exact: true }).tap();
        }
      }
    }
    await page.getByRole('button', { name: 'Закрити' }).tap();
    await check('map');
  }
}

for (const size of allSizes) for (const large of [false, true]) test(`night contrast and labels at ${size.width}, large text ${large}`, async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  const found: Record<string, string[]> = {};
  await walkNight(page, size, async name => {
    const problems = await readingFaults(page);
    if (problems.length) { found[name] = problems; await page.screenshot({ path: test.info().outputPath(`${name}.png`) }); }
  }, async name => {
    const same = await sameNames(page);
    if (same.length) found[`${name}, same names`] = same;
  });
  expect(found).toEqual({});
});

/** Controls and words the audit finds past the safe edge, and the fixed pieces that never scroll. */
async function edgeFaults(page: Page) {
  const problems = (await faults(page.locator('.night-screen'))).filter(fault => /safe edge/.test(fault));
  const fixed = await page.locator('.night-paper, .night-head, .night-tabs, .night-body, .back-button, .fullscreen-note').evaluateAll(boxes => boxes.flatMap(el => {
    const r = el.getBoundingClientRect();
    return r.left < 19 || r.top < 19 || r.right > innerWidth - 19 || r.bottom > innerHeight - 19 ? [`past the safe edge: ${el.className}`] : [];
  }));
  return [...problems, ...fixed];
}

for (const size of allSizes) for (const large of [false, true]) test(`night safe edges at ${size.width}, large text ${large}`, async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  const found: Record<string, string[]> = {};
  await walkNight(page, size, async name => {
    const problems = await edgeFaults(page);
    if (problems.length) { found[name] = problems; await page.screenshot({ path: test.info().outputPath(`${name}-edge.png`) }); }
  }, async () => {}, () => page.addStyleTag({ content: '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important }' }));
  expect(found).toEqual({});
});

for (const size of sizes) for (const large of [false, true]) test(`staff and shift cards fit beside the note at ${size.width}, large text ${large}`, async ({ page }) => {
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  await openNight(page, size, fullNight());
  for (const noteOpen of [true, false]) {
    if (!noteOpen) await closeNote(page);
    expect(await auditTabs(page, ['Персонал', 'Зміна'], size)).toEqual({});
    await page.getByRole('region', { name: 'Зміна 6 год' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath(`shift-note-${noteOpen}.png`) });
    await page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name: 'Персонал' }).tap();
    const assistant = page.getByRole('region', { name: 'Оля' });
    await assistant.locator('summary').tap();
    await expect(assistant.getByLabel('Страва', { exact: false })).toHaveValue('salad');
    await expect(assistant.getByText('Поза меню')).toBeVisible();
  }
});

for (const size of sizes) for (const large of [false, true]) test(`closed construction cards show progress at ${size.width}, large text ${large}`, async ({ page }) => {
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  await openNight(page, size, shortNight('loan'));
  await page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name: 'Будівництво' }).tap();
  const hall = page.getByRole('group', { name: 'Більша зала' });
  await expect(hall.locator('summary')).toContainText('Роботи: ще');
  await expect(hall).not.toHaveAttribute('open');
  await hall.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('construction-cards.png') });
});

test('closed construction cards identify completed projects', async ({ page }) => {
  await openNight(page, sizes[1]!, fullNight());
  await page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name: 'Будівництво' }).tap();
  const hall = page.getByRole('group', { name: 'Більша зала' });
  await expect(hall.locator('summary')).toContainText('Збудовано');
  await expect(hall).not.toHaveAttribute('open');
});

for (const size of allSizes) for (const large of [false, true]) test(`keyboard focus stays on a fitting card after changing it at ${size.width}, large text ${large}`, async ({ page }) => {
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  await openNight(page, size, fullNight());
  await page.getByRole('navigation', { name: 'Ніч' }).getByRole('button', { name: 'Будівництво' }).tap();
  const stove = page.getByRole('region', { name: 'Плита', exact: true });
  const fitting = stove.locator('details').filter({ hasText: 'Турбопальник' });
  const summary = fitting.locator('summary');
  await summary.tap();
  await fitting.getByRole('button', { name: 'Зняти: Турбопальник' }).focus();
  await page.keyboard.press('Enter');
  await expect(summary).toBeFocused();
  const install = fitting.getByRole('button', { name: 'Встановити: Турбопальник' });
  await expect(install).toBeEnabled();
  await install.focus();
  await page.keyboard.press('Enter');
  await expect(summary).toBeFocused();
  await expect(fitting.getByRole('button', { name: 'Зняти: Турбопальник' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('fitting-focus.png') });
});

for (const size of allSizes) {
  for (const large of [false, true]) test(`late game night tabs and skill details fit at ${size.width}×${size.height}, large text ${large}`, async ({ page }) => {
    await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
    test.slow();
    await openNight(page, size, fullNight());
    expect(await auditTabs(page, [...tabs, 'Лабораторія'], size), 'with the note').toEqual({});
    await closeNote(page);
    expect(await auditTabs(page, [...tabs, 'Лабораторія'], size, true)).toEqual({});
    await page.getByRole('button', { name: 'Меню', exact: true }).tap();
    await checkMenuScroll(page, large);
    await page.getByRole('button', { name: 'Лабораторія', exact: true }).tap();
    await expect(page.getByRole('region', { name: 'Сімейна лабораторія' })).toContainText('Тепла мрія');
    await page.getByRole('button', { name: 'Герої', exact: true }).tap();
    await page.locator('.skill-tab').scrollIntoViewIfNeeded();
    const found: Record<string, string[]> = {};
    const check = async (name: string) => { const problems = await layoutProblems(page); if (problems.length) found[name] = problems; };
    for (const node of await page.locator('.skill-node').all()) {
      await node.evaluate(el => (el as HTMLElement).click());
      const name = (await page.locator('.skill-details h3').textContent())!;
      await check(name);
      const action = page.locator('.skill-learn');
      if (await action.isEnabled()) {
        await action.tap();
        if (await page.locator('.skill-confirm').count()) {
          await expect(page.locator('.skill-text .skill-confirm')).toBeVisible();
          await check(`${name}, confirm`);
          await page.getByRole('button', { name: 'Ні', exact: true }).tap();
        }
      }
    }
    await page.screenshot({ path: test.info().outputPath('skill-details.png') });
    await page.getByRole('button', { name: 'Закрити' }).tap();
    await page.getByRole('searchbox', { name: 'Пошук навички' }).fill('а');
    await check('search');
    expect(found).toEqual({});
  });
}

for (const size of sizes) {
  for (const help of ['loan', 'supplies'] as const) {
    test(`a short late night with the ${help} card fits at ${size.width}×${size.height}`, async ({ page }) => {
      test.slow();
      await openNight(page, size, shortNight(help));
      await expect(page.getByRole('region', { name: help === 'loan' ? 'Нічна позика' : 'Аварійне меню' })).toBeVisible();
      expect(await layoutProblems(page), 'with the note').toEqual([]);
      // The night's card waits for the note to be closed.
      await closeNote(page);
      await expect(page.locator('.night-body .hint-card')).toBeVisible();
      expect(await auditTabs(page, tabs, size)).toEqual({});
    });
  }
}

for (const size of sizes) for (const large of [false, true]) test(`the folded bulletin leaves the first shop card reachable at ${size.width}, large text ${large}`, async ({ page }) => {
  await page.addInitScript(largeText => localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText })), large);
  // With this seed tomorrow brings a long headline and a breakdown.
  const state = fullNight();
  state.seed = 67;
  await openNight(page, size, state);
  const bulletin = page.getByRole('region', { name: 'Районний вісник' });
  const row = bulletin.locator('summary');
  const forecast = bulletin.getByText('Завтра конференція: в обід наринуть офісні гості.');
  for (const noteOpen of [true, false]) {
    if (!noteOpen) await closeNote(page);
    // Each opening of the tab starts with the row folded and at its top.
    await page.getByRole('button', { name: 'Запаси', exact: true }).tap();
    await page.getByRole('button', { name: 'Магазин', exact: true }).tap();
    const first = page.locator('.night-body .night-item-card').first();
    const summary = first.locator('summary');
    await expect(summary.locator('strong')).toBeInViewport({ ratio: 1 });
    await summary.tap();
    await expect(first.locator('.item-details')).toBeVisible();
    await summary.tap();
    expect((await row.boundingBox())!.height, `note open: ${noteOpen}`).toBeCloseTo(44, 0);
    await expect(row).toContainText('Поломка: Затупився ніж і хитається дошка');
    await expect(row).toContainText('У бізнес-центрі велика конференція');
    await expect(forecast).toBeHidden();
    await page.screenshot({ path: test.info().outputPath(`shop-folded-${noteOpen}.png`) });
  }
  await row.tap();
  await expect(forecast).toBeVisible();
  await expect(row.getByText(/Затупився ніж/)).toBeVisible();
  await expect(bulletin).toContainText('Нарізати можна, тільки повільніше.');
  expect(await layoutProblems(page)).toEqual([]);
});

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  test(`late game evening report and pause fit at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
    const state = busyEvening();
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    const pause = page.getByRole('dialog', { name: 'Пауза' });
    await expect(pause).toBeVisible();
    await page.addStyleTag({ content: '.dev-panel { display: none; } .game-screen { --safe-top: 8px; --safe-right: 24px; --safe-bottom: 8px; --safe-left: 24px; }' });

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
    const report = page.locator('.strategy-screen');
    await expect(report.getByRole('heading', { name: 'Вечір · День 40' })).toBeVisible();
    await expect(page.locator('.fullscreen-note')).toBeVisible();
    await report.locator('.report-details summary').tap();
    await expect(report.locator('.report-critic')).toContainText('Бабусина затишна мрія');
    await expect(report.locator('.report-helper').filter({ hasText: 'приготував страв: 8' })).toBeVisible();
    await expect(report.getByText('Зарплата', { exact: true }).first()).toBeVisible();
    await expect(report.getByText('Бракувало: Бабусина затишна мрія')).toBeVisible();
    await report.getByRole('button', { name: 'Останні дні' }).tap();
    const history = report.getByRole('region', { name: 'Останні дні' });
    await expect(history.getByText('Днів у підсумку: 7')).toBeVisible();
    await expect(history.getByText('Бабусина затишна мрія').first()).toBeVisible();
    for (const noteOpen of [true, false]) {
      if (!noteOpen) await closeNote(page);
      // Check the full scrollable layout and the visible fixed controls at both ends.
      for (const position of ['top', 'bottom'] as const) {
        await report.evaluate((el, position) => el.scrollTo(0, position === 'top' ? 0 : el.scrollHeight), position);
        expect(await layoutProblems(page, '.strategy-screen'), `${position}, note open: ${noteOpen}`).toEqual([]);
      }
      for (const button of await report.locator('button').all()) {
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport({ ratio: 1 });
      }
      await report.getByRole('heading', { name: 'Підсумок дня' }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath(`late-evening-${noteOpen}.png`) });
    }
    await report.getByRole('button', { name: 'До ночі' }).tap();
    await expect(page.getByRole('heading', { name: 'Ніч · День 40' })).toBeVisible();
  });
}
