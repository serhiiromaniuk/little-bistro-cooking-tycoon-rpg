// Day 1 of a new game, from the title to the evening, by taps alone at both phone sizes. The player reacts
// in 1.5 s, aims at the middle of what is drawn and lets work run alone. A lesson card is followed when it
// is up; otherwise the next move is what the cards would say to a player who had learned nothing.
import type { CDPSession, Page } from '@playwright/test';
import { money } from '../../src/content/money';
import { apart, expect, oneEngine, savedSlots, seedSave, targetPoint, test } from './fixtures';
import { findDish } from '../../src/content/dishes';
import { explanations, lessons } from '../../src/content/story';
import type { GameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';
import { todayRecord } from '../../src/core/day';
import { mealTicks } from '../../src/core/guests';
import { orderTickets } from '../../src/core/orders';
import { waresWhole } from '../../src/core/wares';
import { fullNight } from './late-game-fixture';
import { startNextDay } from '../../src/core/day';
import { planDay } from '../../src/core/guests';
import { ingredients } from '../../src/content/ingredients';
import { project, view as iso } from '../../src/scene/iso';
import { atTable, seats } from '../../src/scene/seats';
import { lookOf } from '../../src/content/looks';
import { standApart } from '../../src/core/movement';
import { stoveSign } from '../../src/core/heat';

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

/** Lets the game run by its own loop, as it does while a player looks: no harness command moves it. */
const live = (page: Page, ticks: number) => page.clock.runFor(ticks * 100);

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
  // Distinguish a touch that never reached the room from a hit on the previous place.
  await page.evaluate(() => { window.__bistro!.tapped = undefined; });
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

async function newGame(page: Page) {
  // The game's time passes only when the player lets it, so a slow machine does not add to taps or waits.
  await page.clock.install({ time: 0 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas&fps=30');
  await page.clock.pauseAt(10_000);
  await button(page, 'Грати').tap();
  await readComic(page, 'Як усе почалося');
  await dismissNote(page);
  await page.clock.runFor(500);
}

// WebKit plays it on the smallest phone only, where a card is cut and a tap goes astray first; touch.spec and
// shift-hud.spec tap its 844×390. The 844×390 day runs by the game's own loop, with no harness command, which
// takes minutes of drawing; the other skips its waits.
for (const [width, height, engines] of [[844, 390, oneEngine], [667, 320, {}]] as const) test(`${width}×${height}: day 1 is played by taps to the next morning, each lesson coming when the story first needs it`, engines, async ({ page }) => {
  const pass = width === 844 ? live : wait;
  test.setTimeout(900_000);
  page.setDefaultTimeout(10_000);
  await page.setViewportSize({ width, height });
  await newGame(page);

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
      await pass(page, REACTION);
      // Only the card that was read: another may have taken its place meanwhile.
      const close = page.locator(`.hint-card[data-lesson="${card.lesson}"]`).getByRole('button', { name: 'Зрозуміло' });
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
      await pass(page, 5);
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
      await pass(page, REACTION);
      continue;
    }
    const { characterId, targetId } = move;
    if (!characterId) {
      await button(page, 'Відкрити').tap();
      counts.room += 1;
    } else if (characterId !== state.activeCharacterId) {
      await page.getByRole('button', { name: characterId === 'hero-1' ? /^Лев,/ : /^Міра,/ }).tap();
      counts.hero += 1;
      await pass(page, AFTER_SWITCH);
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

  // The rest of the day: the night, and the way out of it.
  await button(page, 'До ночі').tap();
  await expect(page.getByRole('heading', { name: /^Ніч · День 1/ })).toBeVisible();
  await button(page, 'Перейти до ранку').tap();
  await expect(button(page, 'Відкрити')).toBeVisible();
  await expect.poll(async () => { await page.clock.runFor(100); return (await saved(page))?.day; }).toBe(2);
});

// T62. Read the same words and pictures a player gets. Keep the clock and the measurements
// separate from the choice of move: no peeking at a guest's order, a walk or a pan's timer.
async function view(page: Page) {
  return page.evaluate(() => {
    const game = window.__bistro!;
    const get = (selector: string) => document.querySelector<HTMLElement>(selector);
    const portrait = (index: number) => {
      const button = get(`.hero:nth-child(${index}) button`)!;
      const words = button.getAttribute('aria-label')!.split(', ')[1]!;
      return { words, active: button.getAttribute('aria-pressed') === 'true' };
    };
    const marks = game.marks!();
    const { boxes, shown } = game.roomSignals!();
    const tables = Object.keys(game.state!().tableWares);
    const centre = (r: { left: number; top: number; right: number; bottom: number }) =>
      [(r.left + r.right) / 2, (r.top + r.bottom) / 2] as const;
    // The guest with a question bubble is sitting beside one of the numbered tables.
    const asks = Object.keys(boxes).filter(key => key.startsWith('bubble-') && !marks.some(m => m.key === key.replace('bubble-', 'guest-')))
      .map(key => {
        const [x, y] = centre(game.targetRect!(key.slice(7))!);
        const distance = (table: string) => {
          const [tx, ty] = centre(game.targetRect!(table)!);
          return Math.hypot(x - tx, y - ty);
        };
        return [...tables].sort((a, b) => distance(a) - distance(b))[0]!;
      });
    return {
      lev: portrait(1), mira: portrait(2), asks, marks, shown,
      ware: Object.keys(game.ware!().shown), food: game.food!(),
      ticket: get('.ticket-next')?.innerText ?? '',
      pad: get('.task-pad')?.innerText ?? '',
      card: get('.hint-card')?.dataset.lesson,
      open: !!get('.open-bistro'), rejection: get('.order-rejection')?.innerText,
    };
  });
}

type View = Awaited<ReturnType<typeof view>>;
function choose({ lev, mira, asks, marks, shown, ware, food, ticket, pad, card, open }: View) {
  if (open) return 'open';
  if (card && explanations.some(e => e.id === card)) return 'card';
  if (pad) return 'stroke';
  const held = (id: string) => food.find(f => f.at === id)?.frame;
  const dirty = ware.find(key => key.startsWith('dirty-table-'));
  const rack = ware.some(key => key.startsWith('rack-'));
  const freeMira = /^(готова|Віднеси|Подай)/.test(mira.words);
  const freeLev = /^(готовий|Візьми|Постав|Збери|Виклади|Налий|Наріж|Зачекай|Зніми|Немає|Руки|Плита|Видача)/.test(lev.words);
  const call = lev.words === 'готовий' ? ticket : lev.words;
  const hot = shown.some(s => /^heat-(ready|overcooking|burnt)$/.test(s));
  if (freeLev && hot && !held('hero-1')) return 'stove';
  if (freeMira) {
    if (held('hero-2')) {
      const table = marks.find(m => m.key.startsWith('table-table-'));
      if (table) return table.key.slice(6);
      if (marks.some(m => m.key === 'pass')) return 'pass';
    } else if (asks.length) return asks[0];
    else if (marks.some(m => m.key.startsWith('guest-') && m.text.includes('₴'))) return 'cash-desk';
    else if (marks.some(m => m.key === 'pass')) return 'pass';
    else if (dirty) return dirty.slice(6);
  }
  if (!freeLev) return;
  if (call.startsWith('Постав на видачу')) return 'pass';
  if (call.startsWith('Постав на плиту')) return 'stove';
  if (call.startsWith('Наріж')) return 'cutting-board';
  if (/^(Збери|Виклади|Налий)/.test(call)) return 'counter';
  if (call.startsWith('Візьми') && !shown.some(s => s.startsWith('heat-'))) {
    const source = marks.find(m => m.key.startsWith('station-') && m.text === '1');
    return source?.key.slice(8) ?? (call.includes('чайник') ? 'tea-corner' : 'fridge');
  }
  if (rack && !held('hero-1') && !hot) return 'rack';
}

async function stroke(page: Page, touch: CDPSession) {
  const pad = (await page.locator('.task-pad').boundingBox())!;
  const y = pad.y + pad.height / 2;
  for (const fraction of [0.25, 0.5, 0.75]) {
    const x = pad.x + pad.width * fraction;
    await touch.send('Input.dispatchTouchEvent', { type: fraction === 0.25 ? 'touchStart' : 'touchMove', touchPoints: [{ x, y }] });
    await page.clock.runFor(50);
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

// Only the meter reads the game state. Order and serving ticks are exact. For the other
// waits, count from the first look that sees a change, at most a reaction apart.
function measure(samples: GameState[]) {
  type Visit = { arrived: number; seated?: number; ordered?: number; served?: number; paid?: number; meal: number; dish?: string };
  const visits = new Map<string, Visit>();
  for (const state of samples) {
    for (const guest of state.guests) {
      const visit = visits.get(guest.id) ?? { arrived: guest.tick, meal: mealTicks(guest.type) };
      visits.set(guest.id, visit);
      if (guest.phase === 'ordering') visit.seated ??= state.tick;
      if (guest.phase === 'waiting-food') {
        visit.ordered = guest.sinceTick;
        visit.dish = state.orders.find(o => o.guestId === guest.id)!.dishId;
      }
      if (guest.phase === 'eating') visit.served = guest.sinceTick;
    }
    for (const entry of state.ledger.entries) {
      if (entry.kind === 'sale') visits.get(entry.entityId)!.paid ??= state.tick;
    }
  }
  const waits = [...visits.values()].filter(v => v.served !== undefined).map(v => (v.served! - v.ordered!) / 10).sort((a, b) => a - b);
  const longest = { door: 0, order: 0, pay: 0 };
  for (const v of visits.values()) {
    if (v.seated) longest.door = Math.max(longest.door, v.seated - v.arrived);
    if (v.ordered && v.seated) longest.order = Math.max(longest.order, v.ordered - v.seated);
    if (v.paid && v.served) longest.pay = Math.max(longest.pay, v.paid - v.served - v.meal);
  }
  const delays = new Map<string, Record<string, number>>();
  for (const [i, state] of samples.entries()) {
    if (!state.orders.length || !samples[i + 1]) continue;
    const [lev] = state.characters;
    for (const ticket of orderTickets(state)) {
      if (!ticket.number) continue;
      const visit = visits.get(ticket.id)!;
      const ticks = Math.min(visit.served ?? Infinity, samples[i + 1]!.tick) - state.tick;
      const reason = ticket.state === 'cooking' && state.stations.stove?.food.dishId === ticket.dishId ? 'heating'
        : ticket.state === 'pass' || state.characters[1]!.carrying?.dishId === ticket.dishId ? 'delivery'
        : lev.load || lev.task?.operationId === 'stack' || /Немає чистих/.test(ticket.next) ? 'ware'
        : ticket.number > 1 && ticket.state === 'waiting' ? 'behind another order'
        : lev.walk ? 'walking' : lev.task ? 'work' : 'between moves';
      const spent = delays.get(ticket.id) ?? {};
      spent[reason] = (spent[reason] ?? 0) + ticks;
      delays.set(ticket.id, spent);
    }
  }
  return { waits, longest, visits, delays };
}

async function checkEvening(page: Page, day: number) {
  await expect(page.getByRole('heading', { name: `Вечір · День ${day}` })).toBeVisible();
  await expect.poll(async () => (await saved(page))?.phase).toBe('evening');
  const evening = (await saved(page))!;
  expect(evening.day).toBe(day);
  expect(evening).toEqual(await page.evaluate(() => window.__bistro!.state!()));
  const { tally, closingMinor, revenueMinor } = todayRecord(evening);
  const lost = Object.values(tally.lost).reduce((sum, n) => sum + n, 0);
  expect(tally.paid + lost).toBe(tally.arrived);
  expect(evening.ledger.entries.filter(e => e.kind === 'sale')).toHaveLength(tally.paid);
  expect(tally.paid).toBeGreaterThan(0);
  expect(waresWhole(evening)).toBe(true);
  for (const [name, value] of [
    ['Прийшло', tally.arrived], ['Обслуговано', tally.paid], ['Втрачено', lost],
    ['Виручка', money(revenueMinor)], ['Каса зараз', money(closingMinor)],
  ] as const) {
    await expect(page.locator('dt').filter({ hasText: name }).locator('+ dd')).toHaveText(String(value));
  }
  return evening;
}

// The two overviews are taken between walks. Check the feet against the cell or the chair, and
// count the cup on the table or the rack separately from the two stacks on the counter.
async function checkRoom(page: Page, state: GameState) {
  expect(standApart(state)).toBe(true);
  expect(waresWhole(state)).toBe(true);
  const people = [...state.characters, ...state.guests];
  const room = await page.evaluate(ids => {
    const game = window.__bistro!;
    return {
      people: ids.map(id => ({ foot: game.spritePosition!(id), clip: game.spriteClip!(id) })),
      food: game.food!().filter(({ at }) => !at.startsWith('tag-')),
      ware: game.ware!().shown, marks: game.marks!(), signals: game.roomSignals!(),
      kettle: game.decorProp!('kettle-0')?.frame,
      fridge: game.targetRect!('fridge')!,
    };
  }, people.map(p => p.id));
  for (const [index, person] of people.entries()) {
    const guest = 'phase' in person ? person : null;
    const seated = guest && atTable(guest.phase);
    const foot = seated ? seats.get(guest.tableId!)!.chair : person.cell;
    const { clip, foot: drawn } = room.people[index]!;
    expect(drawn, person.id).toEqual(project(foot, iso));
    const look = guest ? lookOf(guest.type, guest.id) : person.id === 'hero-1' ? 'lev' : 'mira';
    expect(clip).toMatch(new RegExp('^' + look + (seated ? '-(sit|eat|pleased)-' : '(?:-|$)')));
    if (seated) expect(room.signals.boxes['patience-' + person.id]).toBeDefined();
  }
  const pan = state.stations.stove!;
  const stage = stoveSign(pan, state.tick);
  expect(room.signals.shown).toContain('heat-' + stage);
  expect(room.kettle).toBe('kettle');
  const food = [{ at: 'pan-stove', frame: 'food-' + pan.food.dishId + '-' + stage }];
  const ware: Record<string, string> = {
    'clean-plate': 'clean-plates-' + state.wares.plate.clean,
    'clean-cup': 'clean-cups-' + state.wares.cup.clean,
  };
  for (let i = 0; i < state.rack.cup; i++) ware['rack-cup-' + i] = 'dirty-cups-1';
  for (const guest of state.guests) {
    const dish = state.orders.find(o => o.guestId === guest.id)?.dishId;
    const mark = room.marks.find(m => m.key === 'guest-' + guest.id);
    if (guest.phase === 'eating') {
      expect(guest.ware).toBe('cup');
      food.push({ at: 'meal-' + guest.tableId, frame: 'food-' + dish });
    } else if (guest.phase === 'waiting-food') expect(mark?.dish).toBe(dish);
    else if (guest.phase === 'paying') expect(mark?.text).toBe('● ₴');
    else expect(room.signals.boxes['bubble-' + guest.id]).toBeDefined();
  }
  expect(room.ware).toEqual(ware);
  expect(room.food).toEqual(food);
  if (stage === 'burnt') expect(apart(room.signals.boxes['station-fridge']!, room.fridge)).toBe(true);
}

test('844×390: tea, the board beside the hot pan and a minute away', oneEngine, async ({ page }, info) => {
  await newGame(page);
  const shot = async (name: string) => {
    await settle(page);
    await page.screenshot({ path: info.outputPath(name + '.png') });
  };
  const at = async (id: string, ticks = 40) => {
    const { got } = await tapPlace(page, id, false);
    expect(got).toBe(id);
    await wait(page, ticks);
  };
  const switchTo = async (hero: RegExp) => {
    await button(page, hero).tap();
    await wait(page, AFTER_SWITCH);
  };
  await page.clock.runFor(500);
  await button(page, 'Відкрити').tap();
  for (let i = 0; i < 15 && !(await view(page)).asks.length; i++) await wait(page, 10);
  await switchTo(/^Міра,/);
  await at('table-1');
  expect((await look(page)).state.orders[0]?.dishId).toBe('tea');
  await switchTo(/^Лев,/);
  await shot('tea-corner');
  const { tag, kettle, frame } = await page.evaluate(() => {
    const game = window.__bistro!;
    return { tag: game.roomSignals!().boxes['station-tea-corner']!, kettle: game.targetRect!('tea-corner')!, frame: game.decorProp!('kettle-0')?.frame };
  });
  expect(frame).toBe('kettle');
  expect((await view(page)).marks).toContainEqual({ key: 'station-tea-corner', text: '1', dish: 'tea' });
  expect(apart(tag, kettle)).toBe(true);
  // The tag belongs above the kettle, not beside the waste bin at floor level.
  expect(tag.bottom).toBeLessThan(kettle.bottom - 20);
  const beforePan = await page.evaluate(() => window.__bistro!.camera!());
  await page.mouse.move(420, 270);
  await page.mouse.down();
  await page.mouse.move(460, 280, { steps: 5 });
  await page.mouse.up();
  await page.clock.runFor(200);
  const afterPan = await page.evaluate(() => window.__bistro!.camera!());
  expect([afterPan.x, afterPan.y]).not.toEqual([beforePan.x, beforePan.y]);
  const moved = await page.evaluate(() => ({ tag: window.__bistro!.roomSignals!().boxes['station-tea-corner'], kettle: window.__bistro!.targetRect!('tea-corner')! }));
  if (moved.tag) {
    expect(moved.tag.bottom).toBeLessThan(moved.kettle.bottom - 20);
    expect(Math.abs((moved.tag.left + moved.tag.right - moved.kettle.left - moved.kettle.right) / 2)).toBeLessThan(100);
  }
  for (const box of await page.locator('.hint-card, .hud-buttons button, .hud-info, .hero button').all()) {
    const rect = await box.boundingBox();
    if (rect && moved.tag) expect(apart(moved.tag, { left: rect.x, top: rect.y, right: rect.x + rect.width, bottom: rect.y + rect.height })).toBe(true);
  }
  if (!moved.tag) {
    const hud = await page.locator('.hint-card, .ticket, .hud-info').all();
    const boxes = await Promise.all(hud.map(box => box.boundingBox()));
    expect(boxes.some(box => box && !apart(moved.kettle, { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height }))).toBe(true);
  }
  await button(page, /^Лев,/).tap();
  await wait(page, AFTER_SWITCH);
  await at('tea-corner');
  expect((await view(page)).food).toContainEqual({ at: 'hero-1', frame: 'food-tea-0' });
  expect(await page.evaluate(() => window.__bistro!.decorProp!('kettle-0'))).toBeNull();
  await shot('kettle');
  await at('stove', 110);
  await at('stove');
  await at('counter', 75);
  await at('pass');
  // Hold the first tea on the pass until the next guest sits down.
  const { state } = await look(page);
  await wait(page, state.arrivals[0]!.tick - state.tick + 60);
  await switchTo(/^Міра,/);
  await at('table-2');
  await at('pass');
  await at('table-1');
  await switchTo(/^Лев,/);
  await at('fridge');
  expect((await look(page)).state.characters[0]!.carrying?.dishId).toBe('toast');
  await at('counter', 75);
  await at('stove', 15);
  await shot('board-and-pan');
  expect((await view(page)).food).toContainEqual({ at: 'pan-stove', frame: 'food-toast-heating' });
  // Lev stands in front of the right edge. Aim at the exposed wood beside him, once.
  const board = await page.evaluate(() => window.__bistro!.targetRect!('cutting-board')!);
  await page.touchscreen.tap(board.left + (board.right - board.left) / 3, (board.top + board.bottom) / 2);
  await wait(page, 20);
  expect(await page.evaluate(() => window.__bistro!.tapped)).toBe('cutting-board');
  await expect(page.getByText('Спершу візьми продукти', { exact: true })).toBeVisible();
  await shot('board');
  await button(page, 'Огляд').tap();
  await page.clock.runFor(500);
  await shot('busy');
  const before = (await look(page)).state;
  expect(before.guests.map(g => g.phase)).toEqual(['eating', 'waiting-food']);
  await checkRoom(page, before);
  // One second at a time, with no input. The drawing clock can also finish a tick.
  let left = 600;
  for (let i = 0; i < 70 && left > 0; i++) {
    await wait(page, Math.min(10, left));
    left = before.tick + 600 - (await look(page)).state.tick;
  }
  await shot('one-minute');
  const after = (await look(page)).state;
  expect(after.tick - before.tick).toBe(600);
  expect(after.guests.map(g => g.phase)).toEqual(['paying', 'waiting-food', 'ordering']);
  await checkRoom(page, after);
  await button(page, 'Пауза').tap();
  await expect.poll(() => saved(page)).toEqual(after);
});

test('844×390: three days from the title by pictures, taps and hand work', oneEngine, async ({ page }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(5000);
  const touch = await page.context().newCDPSession(page);
  await newGame(page);
  for (let day = 1; day <= 3; day++) {
    await expect(page.locator('.open-bistro')).toBeVisible();
    await page.clock.runFor(500);
    await settle(page);
    const wrong: string[] = [], unanswered: string[] = [], missed = new Set<string>();
    const counts = { room: 0, hero: 0, card: 0, stroke: 0 };
    const samples: GameState[] = [];
    const commands: number[] = [];
    let pending = '', next = 0;
    for (let turn = 0; ; turn++) {
      expect(turn).toBeLessThan(3000);
      const { state, paused } = await page.evaluate(() => ({ state: window.__bistro!.state!(), paused: window.__bistro!.session!().paused }));
      samples.push(state);
      const { tick, phase } = state;
      if (phase === 'evening') break;
      expect(paused).toBe(false);
      const screen = await view(page);
      const move = choose(screen);
      if (screen.rejection) console.log(tick, screen.rejection);
      if (!move || move !== pending || tick < next) {
        if (move && move !== pending) next = tick + (move === 'stroke' ? 7 : REACTION);
        pending = move ?? '';
        await wait(page, move ? next - tick : 10);
        continue;
      }
      pending = '';
      if (move === 'open') {
        await button(page, 'Відкрити').tap();
        counts.room++;
      } else if (move === 'card') {
        await page.locator('.hint-card button').tap();
        counts.card++;
      } else if (move === 'stroke') {
        await stroke(page, touch);
        counts.stroke++;
      } else {
        const mira = move.startsWith('table-') || move === 'cash-desk' || move === 'pass' && !screen.food.some(f => f.at === 'hero-1');
        if (mira !== screen.mira.active) {
          await page.locator('.hero button').nth(mira ? 1 : 0).tap();
          counts.hero++;
          await wait(page, AFTER_SWITCH);
          pending = move;
          next = tick + AFTER_SWITCH;
          continue;
        }
        const { got, point } = await tapPlace(page, move, missed.has(move));
        commands.push(tick);
        counts.room++;
        if (!got || placeOf(got) !== move) {
          console.log('miss', day, tick, move, point, got, screen.lev.words);
          await page.screenshot({ path: test.info().outputPath(`miss-${day}-${tick}.png`) });
          missed.add(move);
          if (got === undefined) unanswered.push(move);
          else wrong.push(`${move} → ${got}`);
        }
      }
      await page.clock.runFor(100);
    }
    if (day === 1) await readComic(page, 'Перший вечір');
    const evening = await checkEvening(page, day);
    const { waits, longest, visits, delays } = measure(samples);
    const start = samples.find(s => s.phase === 'service')!.phaseStartTick;
    const busiest = Math.max(...commands.map(t => commands.filter(u => u >= t && u < t + 600).length));
    console.log(day, counts, { wrong, unanswered }, evening.tally, { waits, longest, busiest, minutes: (evening.tick - start) / 600 });
    console.log([...visits].map(([id, v]) => [id, v.dish, v.ordered, v.served, delays.get(id)]));
    expect(waits).toHaveLength(evening.tally.paid);
    expect(wrong).toEqual([]);
    expect(unanswered).toEqual([]);
    await page.screenshot({ path: test.info().outputPath(`evening-${day}.png`) });
    if (day === 3) break;
    await button(page, 'До ночі').tap();
    await expect(page.getByRole('heading', { name: `Ніч · День ${day}` })).toBeVisible();
    await page.clock.runFor(300);
    const add = button(page, /^Додати в меню й до кошика/);
    await add.tap();
    await expect(add).toHaveCount(0);
    const fill = button(page, 'Додати потрібні продукти до кошика');
    await fill.tap();
    await expect(fill).toBeDisabled();
    const buy = button(page, 'Купити запаси');
    await buy.tap();
    await expect(page.getByText(/Кошик: 0 ₴/)).toBeVisible();
    await expect.poll(async () => (await saved(page))?.ledger.entries.some(e => e.kind === 'purchase')).toBe(true);
    await button(page, 'Перейти до ранку').tap();
  }
});


for (const [guests, staffed] of [[12, false], [20, true]] as const) test(`844×390: ${guests} guests ${staffed ? 'with staff' : 'alone'} from a late-game morning`, oneEngine, async ({ page }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(5000);
  const state = fullNight();
  if (!staffed) state.staff = [];
  state.preps = [];
  state.assistantPrep = null;
  state.deliveries = [];
  state.batches = ingredients.map(({ id, unitCostMinor, shelfDays }) => ({ id: `stock-${id}`, ingredientId: id, count: 100, unitCostMinor, expiresDay: shelfDays === null ? null : state.day + shelfDays }));
  expect(startNextDay(state)).toBe(true);
  for (let seed = 1; ; seed++) {
    expect(seed).toBeLessThan(10000);
    state.seed = seed;
    const trial = structuredClone(state);
    planDay(trial);
    if (trial.arrivals.length === guests) break;
  }
  console.log('fixture', state.day, state.seed, state.menu, state.built);
  await page.clock.install({ time: 0 });
  await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
  await page.goto('/?renderer=canvas&fps=30');
  await page.clock.pauseAt(10_000);
  await seedSave(page, state);
  await page.reload();
  await button(page, 'Продовжити').tap();
  await settle(page);
  await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
  await dismissNote(page);
  const touch = await page.context().newCDPSession(page);
  const wrong: string[] = [], unanswered: string[] = [], missed = new Set<string>();
  const counts = { room: 0, hero: 0, card: 0, stroke: 0 };
  const samples: GameState[] = [], commands: number[] = [];
  let pending = '', next = 0;
  for (let turn = 0; ; turn++) {
    expect(turn).toBeLessThan(3000);
    const { state: current, paused } = await page.evaluate(() => ({ state: window.__bistro!.state!(), paused: window.__bistro!.session!().paused }));
    samples.push(current);
    const { tick, phase } = current;
    if (phase === 'evening') break;
    expect(paused).toBe(false);
    const screen = await view(page);
    const move = choose(screen);
    if (!move || move !== pending || tick < next) {
      if (move && move !== pending) next = tick + (move === 'stroke' ? 7 : REACTION);
      pending = move ?? '';
      await wait(page, move ? next - tick : 10);
      continue;
    }
    pending = '';
    if (move === 'open') { await button(page, 'Відкрити').tap(); counts.room++; }
    else if (move === 'card') { await page.locator('.hint-card button').tap(); counts.card++; }
    else if (move === 'stroke') { await stroke(page, touch); counts.stroke++; }
    else {
      const mira = move.startsWith('table-') || move === 'cash-desk' || move === 'pass' && !screen.food.some(f => f.at === 'hero-1');
      if (mira !== screen.mira.active) {
        await page.locator('.hero button').nth(mira ? 1 : 0).tap(); counts.hero++;
        await wait(page, AFTER_SWITCH); pending = move; next = tick + AFTER_SWITCH; continue;
      }
      const { got, point } = await tapPlace(page, move, missed.has(move));
      commands.push(tick); counts.room++;
      if (!got || placeOf(got) !== move) {
        console.log('miss', tick, move, point, got);
        await page.screenshot({ path: test.info().outputPath(`miss-${guests}-${tick}-${move}.png`) });
        missed.add(move);
        if (got === undefined) unanswered.push(move); else wrong.push(`${move} → ${got}`);
      }
    }
    await page.clock.runFor(100);
  }
  const evening = await checkEvening(page, state.day);
  const { waits, longest, visits, delays } = measure(samples);
  const start = samples.find(s => s.phase === 'service')!.phaseStartTick;
  const busiest = Math.max(...commands.map(t => commands.filter(u => u >= t && u < t + 600).length));
  console.log('late', counts, { wrong, unanswered }, evening.tally, { waits, longest, busiest, minutes: (evening.tick - start) / 600 });
  console.log([...visits].map(([id, v]) => [id, v.dish, v.ordered, v.served, delays.get(id)]));
  console.log('staff activity ticks', Object.fromEntries(state.staff.map(worker => [worker.id, samples.slice(0, -1).reduce((totals, sample, i) => {
    const person = sample.staff.find(w => w.id === worker.id)!;
    const kind = person.task ? 'work' : person.walk ? 'walk' : 'idle';
    totals[kind] = (totals[kind] ?? 0) + samples[i + 1]!.tick - sample.tick;
    return totals;
  }, {} as Record<string, number>)])));
  expect(evening.tally.arrived).toBe(guests);
  expect(waits).toHaveLength(evening.tally.paid);
  expect(wrong).toEqual([]);
  expect(unanswered).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('late-evening.png') });
});
