// Day 1 of a new game, from the title to the evening, by taps alone at both phone sizes. The player reacts
// in 1.5 s, aims at the middle of what is drawn and lets work run alone. A lesson card is followed when it
// is up; otherwise the next move is what the cards would say to a player who had learned nothing.
import type { Page } from '@playwright/test';
import { expect, oneEngine, savedSlots, targetPoint, test } from './fixtures';
import { findDish } from '../../src/content/dishes';
import { explanations, lessons } from '../../src/content/story';
import type { GameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';
import { waresWhole } from '../../src/core/wares';

/** Ticks of a tenth of a second: from seeing a thing to do to the tap, and from a hero's button to the room. */
const REACTION = 15, AFTER_SWITCH = 10;

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const saved = async (page: Page) => (await savedSlots(page)).primary?.state;
const moveHints: readonly string[] = lessons.map(({ id }) => id);
/** One place with two pictures takes a tap on either. */
const placeOf = (id: string) => id === 'dry-shelf' ? 'fridge' : id === 'drainer' ? 'sink' : id;

/** The game and the card on screen at one moment. */
const look = (page: Page) => page.evaluate(() => {
  const cards = [...document.querySelectorAll<HTMLElement>('.hint-card')];
  return {
    state: window.__bistro!.state!(), stalled: window.__bistro!.session!().paused,
    cards: cards.map(card => ({ lesson: card.dataset.lesson!, title: card.querySelector('strong')!.textContent!,
      cut: [card, card.querySelector<HTMLElement>('.hint-text')!].some(el => el.scrollHeight > el.clientHeight + 1) })),
  };
});

/** Ticks the game on without drawing every frame of it, then draws what it came to. */
async function wait(page: Page, ticks: number) {
  await page.evaluate(ticks => window.__bistro!.advanceFrames!(ticks), ticks);
  await page.clock.runFor(50);
}

/** Lets the camera come to rest after a change of view. */
const settle = async (page: Page) => {
  // After a reload the room has to load first.
  for (let i = 0; i < 100 && !await page.evaluate(() => window.__bistro?.camera?.().settled); i++) await page.clock.runFor(100);
};

/**
 * Taps the middle of a place's picture, or what of it is uncovered when a panel lies over the middle.
 * Returns the place the tap went to.
 */
async function tapPlace(page: Page, targetId: string, again: boolean) {
  await settle(page);
  let point = again ? null : await page.evaluate(id => {
    const point = window.__bistro!.picturePoint!(id);
    return point && document.elementFromPoint(point.x, point.y) instanceof HTMLCanvasElement ? point : null;
  }, targetId);
  point ??= await targetPoint(page, targetId);
  await page.touchscreen.tap(point.x, point.y);
  await page.clock.runFor(100);
  return { point, got: await page.evaluate(() => window.__bistro!.tapped) };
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
  // The room loads under the pause, so the day goes on from the same tick on any machine.
  await settle(page);
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await dismissNote(page);
}

// WebKit plays it on the smallest phone only, where a card is cut and a tap goes astray first; touch.spec and
// shift-hud.spec tap its 844×390.
for (const [width, height, engines] of [[844, 390, oneEngine], [667, 320, {}]] as const) test(`${width}×${height}: day 1 is played to the evening by taps, each lesson coming when the story first needs it`, engines, async ({ page }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width, height });
  // The game's time passes only when the player lets it, so a slow machine does not add to taps or waits.
  await page.clock.install({ time: 0 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas&fps=30');
  await page.clock.pauseAt(10_000);
  await button(page, 'Грати').tap();
  await readComic(page, 'Як усе почалося');
  await dismissNote(page);
  await page.clock.runFor(500);

  /** Every card in the order it first came up, with the game as it was then. */
  const shown = new Map<string, { title: string; state: GameState }>();
  let opened = 0, paidAt = 0, reloaded = false, pending = '';
  const taps: string[] = [], wrong: string[] = [], missed = new Set<string>();
  const counts = { room: 0, hero: 0, card: 0, idle: 0 };
  /** Where the idle ticks of the service went. */
  const idleIn = new Map<string, number>();
  /** By guest: the tick of the wish to order and the tick the dish arrived. */
  const orders = new Map<string, { asked: number; served?: number; dish?: string }>();
  for (let turn = 0; ; turn += 1) {
    expect(turn, `the day does not end: ${taps.slice(-12).join(', ')}`).toBeLessThan(3000);
    const { state, stalled, cards } = await look(page);
    if (state.phase === 'evening') break;
    expect(stalled).toBe(false);
    for (const guest of state.guests) {
      if (guest.phase === 'ordering' && !orders.has(guest.id)) orders.set(guest.id, { asked: state.tick });
      const order = orders.get(guest.id);
      if (!order || order.served) continue;
      order.dish ??= state.orders.find(({ guestId }) => guestId === guest.id)?.dishId;
      if (guest.phase === 'eating') order.served = state.tick;
    }
    // One lesson at a time.
    expect(cards.length, cards.map(card => card.lesson).join()).toBeLessThanOrEqual(1);
    expect(waresWhole(state)).toBe(true);
    const card = cards[0];
    // The column takes a frame to fit a card that has just come.
    if (card?.cut) {
      await page.clock.runFor(100);
      expect((await look(page)).cards.filter(({ cut }) => cut), `${card.lesson} is cut off`).toEqual([]);
    }
    if (card && !shown.has(card.lesson)) {
      if (['tea', 'products', 'rack', 'pay'].includes(card.lesson)) {
        await settle(page);
        const covered = await page.evaluate(() => {
          const card = document.querySelector('.hint-card')!.getBoundingClientRect();
          const { boxes, clear } = window.__bistro!.roomSignals!();
          const overlaps = (box: { left: number; right: number; top: number; bottom: number }) =>
            Math.min(card.right, box.right) - Math.max(card.left, box.left) > 1 && Math.min(card.bottom, box.bottom) - Math.max(card.top, box.top) > 1;
          // The other zone's hero, half out of this view, may stand behind the card, which asks for their portrait.
          const away = { kitchen: 'face-hero-2', dining: 'face-hero-1' }[window.__bistro!.camera!().framing];
          return [...Object.entries(clear).filter(([key]) => key.startsWith('face-') && key !== away),
            ...Object.entries(boxes).filter(([key]) => /^(guest-|patience-)/.test(key))].filter(([, box]) => overlaps(box)).map(([key, box]) => ({ key, box, card: { left: card.left, right: card.right, top: card.top, bottom: card.bottom } }));
        });
        expect(covered, `${card.lesson} hides a face or guest mark`).toEqual([]);
      }
      shown.set(card.lesson, { ...card, state });
      await page.screenshot({ path: test.info().outputPath(`${String(shown.size).padStart(2, '0')}-${card.lesson}.png`) });
    }
    if (state.phase === 'service') opened ||= state.tick;
    if (!paidAt && state.tally.paid) paidAt = state.tick;
    // Once, in the middle of the service: what was taught stays taught.
    if (paidAt && !reloaded) {
      reloaded = true;
      await expect(page.locator('.story-lines').first()).toHaveAttribute('data-scene', 'first-payment');
      await expect.poll(async () => { await page.clock.runFor(100); return (await saved(page))?.tally.paid; }).toBe(1);
      const before = (await saved(page))!.story.learned;
      await reloadAndContinue(page);
      expect((await look(page)).state.story.learned).toEqual(expect.arrayContaining(before));
      await expect(page.locator('.story-lines')).toHaveCount(0);
      continue;
    }
    // A card that only tells is read and put away; the washing one goes by itself.
    if (card && explanations.some(({ id }) => id === card.lesson)) {
      await wait(page, REACTION);
      const close = page.locator('.hint-card').getByRole('button', { name: 'Зрозуміло' });
      if (await close.isVisible()) {
        await close.tap();
        counts.card += 1;
      }
      await page.clock.runFor(100);
      continue;
    }
    const asked = card && moveHints.includes(card.lesson) ? hintOf(state) : null;
    const move = asked ?? hintOf({ ...state, story: { learned: [], opened: [], hints: true } });
    // Nothing to tap: the washing card asks for none. A person waits half a second and looks again.
    if (!move || (move.lessonId === 'wash' && !move.targetId)) {
      await wait(page, 5);
      if (state.phase === 'service') {
        counts.idle += 5;
        const [lev] = state.characters;
        const why = lev!.task ? `Lev ${lev!.task.operationId}` : state.characters.some(hero => hero.walk) ? 'walking'
          : Object.values(state.stations).some(Boolean) ? 'heating' : state.guests.some(guest => guest.phase === 'eating') ? 'eating' : 'other';
        idleIn.set(why, (idleIn.get(why) ?? 0) + 0.5);
      }
      pending = '';
      continue;
    }
    const key = `${move.characterId} ${move.targetId} ${move.operationId}`;
    if (key !== pending) {
      pending = key;
      await wait(page, REACTION);
      continue;
    }
    const { characterId, targetId } = move;
    if (!characterId) {
      await button(page, 'Відкрити').tap();
      counts.room += 1;
    } else if (characterId !== state.activeCharacterId) {
      await page.getByRole('button', { name: characterId === 'hero-1' ? /^Лев,/ : /^Міра,/ }).tap();
      counts.hero += 1;
      await wait(page, AFTER_SWITCH);
      continue;
    } else if (!targetId) {
      await page.getByRole('button', { name: /^Викинути з рук/ }).tap();
      counts.room += 1;
    } else {
      taps.push(`${move.lessonId} ${targetId}`);
      const { point, got } = await tapPlace(page, targetId, missed.has(targetId));
      counts.room += 1;
      if (!got || placeOf(got) !== placeOf(targetId)) {
        missed.add(targetId);
        wrong.push(`${targetId} → ${got}`);
        await page.screenshot({ path: test.info().outputPath(`wrong-${wrong.length}-${targetId}-at-${Math.round(point.x)}-${Math.round(point.y)}.png`) });
      }
    }
    await page.clock.runFor(100);
    pending = '';
  }

  const served = [...orders.values()].filter(order => order.served);
  const waits = served.map(({ asked, served }) => (served! - asked) / 10).sort((a, b) => a - b);
  const total = counts.room + counts.hero + counts.card;
  const report = `${width}×${height}: ${served.length} orders, ${(total / served.length).toFixed(1)} taps per order (room ${counts.room}, hero ${counts.hero}, card ${counts.card}), `
    + `wrong ${wrong.length} [${wrong.join(', ')}], order to table ${waits[waits.length >> 1]}/${waits.at(-1)} s median/worst, nothing to tap ${counts.idle / 10} s of service (${[...idleIn].map(([why, s]) => `${why} ${s}`).join(', ')}), `
    + `first payment ${(paidAt - opened) / 10} s after opening`;
  console.log(report);
  test.info().annotations.push({ type: 'taps', description: report });
  // A tap on the middle of a model lands on it, whatever stands beside it.
  expect(wrong).toEqual([]);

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
  await expect.poll(async () => { await page.clock.runFor(100); return (await saved(page))?.story.learned; }).toContain('first-evening');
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
