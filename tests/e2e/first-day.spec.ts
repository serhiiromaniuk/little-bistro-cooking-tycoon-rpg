// Day 1 of a new game, from the title to the evening, by taps alone: the test only reads the game and
// hurries its clock. A lesson card is followed when it is up; otherwise the next move is what the
// cards would say to a player who had learned nothing.
import type { Page } from '@playwright/test';
import { expect, savedSlots, targetPoint, test } from './fixtures';
import { findDish } from '../../src/content/dishes';
import { explanations, lessons } from '../../src/content/story';
import type { GameState } from '../../src/core/state';
import { hintOf, type Hint } from '../../src/core/story';
import { waresWhole } from '../../src/core/wares';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page) => (await savedSlots(page)).primary?.state;
const moveHints: readonly string[] = lessons.map(({ id }) => id);

/** The game and the card on screen at one moment. */
const look = (page: Page) => page.evaluate(() => {
  const cards = [...document.querySelectorAll<HTMLElement>('.hint-card')];
  return {
    state: window.__bistro!.state!(), stalled: window.__bistro!.session!().paused,
    cards: cards.map(card => ({ lesson: card.dataset.lesson!, title: card.querySelector('strong')!.textContent!,
      cut: [card, card.querySelector<HTMLElement>('.hint-text')!].some(el => el.scrollHeight > el.clientHeight + 1) })),
    working: [...document.querySelectorAll('button')].some(button => button.textContent === 'Хай робить сам'),
  };
});

const hurry = (page: Page, ticks: number) => page.evaluate(ticks => window.__bistro!.advanceFrames!(ticks), ticks);

/** On a busy machine a frame may come half a second late, and the game pauses for it: a player goes on. */
async function resumeAfterStall(page: Page) {
  const goOn = page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' });
  if (await goOn.isVisible()) await goOn.tap();
}

/** Picks the hero a move is for, then taps the place it names, or «Викинути». */
async function make(page: Page, { characterId, targetId }: Hint, active: string) {
  if (!characterId) return button(page, 'Відкрити').tap();
  if (characterId !== active) await page.getByRole('button', { name: characterId === 'hero-1' ? /^Лев,/ : /^Міра,/ }).tap();
  if (!targetId) return page.getByRole('button', { name: /^Викинути з рук/ }).tap();
  const point = await targetPoint(page, targetId);
  await page.touchscreen.tap(point.x, point.y);
}

async function readComic(page: Page, title: string) {
  const comic = page.getByRole('dialog', { name: title });
  await expect(comic).toBeVisible();
  const next = comic.getByRole('button', { name: 'Далі' });
  while (await next.count()) await next.tap();
  await comic.getByRole('button', { name: 'Зрозуміло' }).tap();
  await expect(comic).toHaveCount(0);
}

/** No fullscreen here, so the Home Screen note comes up as on an iPhone; a player puts it away. */
const dismissNote = (page: Page) => page.locator('.fullscreen-note button').tap();

async function reloadAndContinue(page: Page) {
  await page.reload();
  await button(page, 'Продовжити').tap();
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await dismissNote(page);
}

test('day 1 is played to the evening by taps, each lesson coming when the story first needs it', async ({ page }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(10_000);
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas');
  await button(page, 'Грати').tap();
  await readComic(page, 'Як усе почалося');
  await dismissNote(page);

  /** Every card in the order it first came up, with the game as it was then. */
  const shown = new Map<string, { title: string; state: GameState }>();
  let opened = 0, paidAt = 0, reloaded = false;
  const taps: string[] = [];
  for (let turn = 0; ; turn += 1) {
    expect(turn, `the day does not end: ${taps.slice(-12).join(', ')}`).toBeLessThan(3000);
    await resumeAfterStall(page);
    const { state, stalled, cards, working } = await look(page);
    if (state.phase === 'evening') break;
    if (stalled) continue;
    // One lesson at a time.
    expect(cards.length, cards.map(card => card.lesson).join()).toBeLessThanOrEqual(1);
    expect(waresWhole(state)).toBe(true);
    const card = cards[0];
    // The column takes a frame to fit a card that has just come.
    if (card?.cut) await expect.poll(async () => (await look(page)).cards.some(({ cut }) => cut), { message: `${card.lesson} is cut off` }).toBe(false);
    if (card && !shown.has(card.lesson)) {
      shown.set(card.lesson, { ...card, state });
      await page.screenshot({ path: test.info().outputPath(`${String(shown.size).padStart(2, '0')}-${card.lesson}.png`) });
    }
    if (state.phase === 'service') opened ||= state.tick;
    if (!paidAt && state.tally.paid) paidAt = state.tick;
    // Once, in the middle of the service: what was taught stays taught.
    if (paidAt && !reloaded) {
      reloaded = true;
      await expect(page.locator('.story-lines')).toHaveAttribute('data-scene', 'first-payment');
      await expect.poll(async () => (await saved(page))?.tally.paid).toBe(1);
      const before = (await saved(page))!.story.learned;
      await reloadAndContinue(page);
      expect((await look(page)).state.story.learned).toEqual(expect.arrayContaining(before));
      await expect(page.locator('.story-lines')).toHaveCount(0);
      continue;
    }
    // A player lets the hero go on alone and attends to the next thing.
    if (working) {
      await button(page, 'Хай робить сам').tap();
      continue;
    }
    // A card that only tells is read and put away; the washing one goes by itself.
    if (card && explanations.some(({ id }) => id === card.lesson)) {
      await page.locator('.hint-card').getByRole('button', { name: 'Зрозуміло' }).tap();
      continue;
    }
    const asked = card && moveHints.includes(card.lesson) ? hintOf(state) : null;
    const move = asked ?? hintOf({ ...state, story: { learned: [], opened: [], hints: true } });
    // The washing card asks for no tap.
    if (move && !(move.lessonId === 'wash' && !move.targetId)) {
      taps.push(`${move.lessonId} ${move.targetId ?? ''}`);
      // The stall pause can also come up in the middle of a move; then the turn starts over.
      await make(page, move, state.activeCharacterId).catch(async error => {
        if (!await page.getByRole('dialog', { name: 'Пауза' }).isVisible()) throw error;
      });
      await hurry(page, 2);
    } else {
      const busy = state.characters.some(hero => hero.walk || hero.task) || state.guests.some(guest => guest.phase !== 'eating');
      await hurry(page, busy ? 5 : 40);
    }
  }

  // The first guest is served and charged within 90 s of play after opening (TR «T19 story»).
  expect(paidAt - opened).toBeLessThanOrEqual(900);
  const lessonsShown = [...shown.keys()];
  test.info().annotations.push({ type: 'lessons', description: lessonsShown.join(' ') });
  expect(lessonsShown).toEqual(expect.arrayContaining(['open', 'order', 'tea', 'load', 'take', 'plate', 'pass', 'serve', 'rack', 'pay', 'wash', 'stacking', 'products', 'assemble']));
  const when = (lesson: string) => shown.get(lesson)!.state;
  const dishes = (state: GameState) => state.orders.map(({ dishId }) => dishId);
  // The tea corner comes with the first tea, «Продукти» with the first food, the counter with the first toast.
  expect(dishes(when('tea'))).toEqual(['tea']);
  expect(when('tea').tally.served).toEqual({});
  expect(dishes(when('products')).some(id => id !== 'tea')).toBe(true);
  expect(Object.keys(when('products').tally.served)).toEqual(['tea']);
  expect(dishes(when('assemble')).some(id => findDish(id)!.steps.includes('assemble'))).toBe(true);
  // The rack with the first piece left there, the washing while he is at it, stacking after it.
  expect(when('rack').rack.plate + when('rack').rack.cup).toBe(1);
  expect(when('wash').story.learned).toContain('rack');
  expect(when('wash').story.learned).not.toContain('wash');
  expect(when('stacking').story.learned).toContain('wash');
  expect(shown.get('tea')!.title).toBe('Лев → чай');
  expect(shown.get('rack')!.title).toBe('Лев → брудне');

  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  await readComic(page, 'Перший вечір');
  await expect.poll(async () => (await saved(page))?.story.learned).toContain('first-evening');
  const evening = (await saved(page))!;
  expect(evening.tally.paid).toBeGreaterThanOrEqual(6);
  expect(evening.tally.served.tea).toBeGreaterThan(0);
  expect(evening.tally.served.toast).toBeGreaterThan(0);
  expect(evening.tally.served['fried-eggs']).toBeGreaterThan(0);
  await page.screenshot({ path: test.info().outputPath('first-evening.png') });
  await reloadAndContinue(page);
  await expect(page.getByRole('heading', { name: 'Вечір · День 1' })).toBeVisible();
  await expect(page.locator('.comic, .story-lines')).toHaveCount(0);
});
