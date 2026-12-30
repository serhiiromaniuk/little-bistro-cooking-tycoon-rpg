import { expect, test, vi } from 'vitest';
import { allDishes } from '../../src/content/dishes';
import { CALL_CUES } from '../../src/content/cues';
import { portraitCues } from '../../src/ui/portraitCues';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Hud } from '../../src/ui/Hud';
import { TicketPanel } from '../../src/ui/OrderTickets';
import { TaskPanel } from '../../src/ui/TaskPanel';
import { NightScreen, type NightData } from '../../src/ui/NightScreen';
import { SkillDetails } from '../../src/ui/SkillTab';
import { BookTab } from '../../src/ui/BookTab';
import { findSkill } from '../../src/content/skills';
import { createSession as createActualSession, SCENE_TICKS, SMILE_TICKS, type Kitchen } from '../../src/app/session';
import { createGameState } from '../../src/core/state';
import { fullPatience, planDay } from '../../src/core/guests';
import { harnessSeed } from '../../src/app/harness';
import type { SaveEnvelope } from '../../src/platform/snapshot';
import { createSaveWriter } from '../../src/platform/writer';
import { raw, awaitEggs, awaitToast, pan, plated, takeWares } from './waiting';
import { heatNotices } from '../../src/ui/notices';
import { HintCard } from '../../src/ui/HintCard';
import { PauseOverlay } from '../../src/ui/PauseOverlay';
import { explanations, lessons, type Lesson } from '../../src/content/story';
import type { Hint } from '../../src/core/story';
import { expiryOf } from '../../src/core/stock';

// These tests start after the comics; their behavior has its own session tests.
function createSession(onMinute: Parameters<typeof createActualSession>[0], options: Parameters<typeof createActualSession>[1] = {}) {
  const state = structuredClone(options.state ?? createGameState(options.seed ?? 0));
  for (const id of ['intro', 'first-evening', 'first-helper', 'first-week'] as const) {
    if (!state.story.learned.includes(id)) state.story.learned.push(id);
  }
  return createActualSession(onMinute, { ...options, state });
}

test('session publishes minutes through the morning and into service', () => {
  const minutes: number[] = [];
  const session = createSession(minute => minutes.push(minute));
  session.frame(0);
  for (let now = 100; now <= 1900; now += 100) session.frame(now);
  expect(session.snapshot().tick).toBe(19);
  expect(minutes).toEqual([]);
  session.frame(2000);
  expect(session.snapshot()).toEqual({ tick: 20, phase: 'morning', paused: false, reasons: [] });
  expect(minutes).toEqual([1]);
  // Frames may contain multiple steps; the boundary must hold within a frame.
  for (let now = 2250; now <= 62500; now += 250) session.frame(now);
  expect(session.snapshot()).toMatchObject({ tick: 625, phase: 'service', paused: false });
  expect(minutes.at(-1)).toBe(31);
  const hud = renderToStaticMarkup(createElement(Hud, { minute: minutes.at(-1)!, clock: { day: 1, phase: 'morning', minute: 510 + minutes.at(-1)! }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '' }));
  expect(hud).toContain('09:01');
  expect(createSession(() => {}).snapshot().tick).toBe(0);
});

test('a long gap latches pause without advancing the session', () => {
  const session = createSession(() => {});
  session.frame(0);
  session.frame(100);
  session.frame(300_100);
  expect(session.snapshot()).toEqual({ tick: 1, phase: 'morning', paused: true, reasons: ['unexpected-gap'] });
});

test('pause and resume tell subscribers once and add no ticks for the time between', () => {
  const session = createSession(() => {});
  const changes: boolean[] = [];
  const unsubscribe = session.subscribe(() => changes.push(session.paused()));
  session.frame(0);
  session.frame(150);
  session.pause();
  session.pause();
  session.frame(10_000);
  session.resume();
  session.resume();
  // The first resumed frame is a new baseline, and the 50 ms remainder is gone.
  session.frame(20_000);
  session.frame(20_050);
  expect(session.snapshot()).toEqual({ tick: 1, phase: 'morning', paused: false, reasons: [] });
  expect(changes).toEqual([true, false]);
  unsubscribe();
  session.pause();
  expect(changes).toEqual([true, false]);
});

test('subscribers hear of a gap pause within the frame', () => {
  const session = createSession(() => {});
  let calls = 0;
  session.subscribe(() => calls++);
  session.frame(0);
  session.frame(50);
  session.frame(650);
  expect(session.paused()).toBe(true);
  expect(calls).toBe(1);
});

test('overlapping interruptions clear only their own reason and add no ticks', () => {
  const session = createSession(() => {});
  session.clear('portrait');
  session.frame(0);
  session.frame(150);
  session.interrupt('hidden');
  session.interrupt('blur');
  session.interrupt('portrait');
  session.clear('blur');
  session.resume();
  expect(session.snapshot()).toMatchObject({ paused: true, reasons: ['hidden', 'portrait'] });
  session.clear('portrait');
  session.clear('hidden');
  // Every condition is over, and still only the user resumes.
  expect(session.snapshot()).toMatchObject({ paused: true, reasons: [] });
  session.frame(60_000);
  session.resume();
  session.frame(70_000);
  session.frame(70_050);
  expect(session.snapshot()).toEqual({ tick: 1, phase: 'morning', paused: false, reasons: [] });
});

test('starting in portrait waits for landscape without asking to resume, but only the first time', () => {
  const session = createSession(() => {});
  session.interrupt('portrait');
  // A second report of the same orientation, as a repeated resize gives.
  session.interrupt('portrait');
  expect(session.paused()).toBe(true);
  session.clear('portrait');
  expect(session.paused()).toBe(false);
  session.interrupt('portrait');
  session.clear('portrait');
  expect(session.snapshot()).toMatchObject({ paused: true, reasons: [] });
});

test.each(['hidden', 'blur', 'display-change'] as const)('a %s signal while starting in portrait needs a resume', (reason) => {
  const session = createSession(() => {});
  session.interrupt('portrait');
  session.interrupt(reason);
  session.clear(reason);
  session.clear('portrait');
  expect(session.paused()).toBe(true);
});

test('a manual pause before a portrait report keeps the latch', () => {
  const session = createSession(() => {});
  session.pause();
  session.interrupt('portrait');
  session.clear('portrait');
  expect(session.snapshot()).toMatchObject({ paused: true, reasons: ['manual'] });
});

test('pause listeners hear every new reason, also while already paused, for checkpoints', () => {
  const session = createSession(() => {});
  const reasons: string[] = [];
  const stop = session.onPause((reason) => reasons.push(reason));
  session.pause();
  session.interrupt('hidden');
  session.interrupt('hidden');
  session.clear('hidden');
  session.interrupt('hidden');
  session.resume();
  session.clear('hidden');
  session.resume();
  session.frame(0);
  session.frame(50);
  session.frame(650);
  expect(reasons).toEqual(['manual', 'hidden', 'hidden', 'unexpected-gap']);
  stop();
  session.interrupt('blur');
  expect(reasons).toHaveLength(4);
});

test('a restored game stays paused at its saved tick until the user resumes', () => {
  const state = { ...createGameState(0), tick: 47 };
  const session = createSession(() => {}, { state, restored: true });
  const reasons: string[] = [];
  session.onPause((reason) => reasons.push(reason));
  // Neither frames nor an upright start resume it.
  session.interrupt('portrait');
  session.clear('portrait');
  session.frame(0);
  session.frame(100);
  expect(session.snapshot()).toEqual({ tick: 47, phase: 'morning', paused: true, reasons: ['restored'] });
  expect(reasons).toEqual(['portrait']);
  session.resume();
  session.frame(1000);
  session.frame(1100);
  expect(session.snapshot()).toEqual({ tick: 48, phase: 'morning', paused: false, reasons: [] });
});

test('overview and portrait taps tell subscribers, and pause ignores them', () => {
  const session = createSession(() => {});
  const seen: [boolean, string][] = [];
  session.subscribe(() => seen.push([session.overview(), session.framing()]));
  session.toggleOverview();
  session.selectHero('hero-1');
  session.selectHero('hero-1');
  session.selectHero('hero-2');
  expect(seen).toEqual([[true, 'overview'], [false, 'kitchen'], [false, 'dining']]);
  session.pause();
  session.toggleOverview();
  expect(session.overview()).toBe(false);
});

test('camera requests include same-hero resets and rapid accepted switches', () => {
  const session = createSession(() => {});
  const seen: string[] = [];
  const stop = session.onCameraRequest(() => seen.push(session.framing()));
  session.selectHero('hero-1');
  session.selectHero('hero-2');
  session.selectHero('hero-1');
  session.toggleOverview();
  session.selectHero('hero-1');
  session.selectHero('missing');
  session.pause();
  session.selectHero('hero-2');
  session.toggleOverview();
  expect(seen).toEqual(['kitchen', 'dining', 'kitchen', 'overview', 'kitchen']);
  stop();
  session.resume();
  session.selectHero('hero-2');
  expect(seen).toHaveLength(5);
});

test('counter assignment, handoff and passive completion publish each status once and save task changes', () => {
  const saves: ReturnType<typeof createGameState>[] = [];
  const writer = {
    autosave: (state: ReturnType<typeof createGameState>) => { saves.push(structuredClone(state)); return Promise.resolve(); },
    drain: () => Promise.resolve(),
  } as unknown as import('../../src/platform/writer').SaveWriter;
  const state = awaitToast(createGameState(0));
  state.characters[0]!.carrying = raw('toast');
  const session = createSession(() => {}, { writer, state });
  const statuses: string[] = [];
  session.subscribe(() => statuses.push(session.status()));
  session.frame(0);
  session.walkTo('counter');
  expect(session.heroes()[0]!.task).toMatchObject({ operationId: 'assemble', stage: 'walking' });
  expect(saves.at(-1)!.characters[0]!.task?.stage).toBe('walking');
  let now = 0;
  while (session.heroes()[0]!.task?.stage === 'walking') session.frame(now += 100);
  expect(session.heroes()[0]!.task?.mode).toBe('manual');
  expect(saves.at(-1)!.characters[0]!.task?.mode).toBe('manual');
  const hud = renderToStaticMarkup(createElement(Hud, { minute: 0, clock: { day: 1, phase: 'morning', minute: 510 }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: session.walking(), status: session.status() }));
  expect(hud).toContain('Збирає');
  session.selectHero('hero-2');
  expect(saves.at(-1)!.characters[0]!.task?.mode).toBe('passive');
  session.walkTo('table-1');
  for (let i = 0; i < 80; i++) session.frame(now += 100);
  expect(session.heroes()[0]!.task).toBeNull();
  expect(saves.at(-1)!.characters[0]!.task).toBeNull();
  expect(statuses.filter((s, i) => i === 0 || s !== statuses[i - 1])).toEqual([
    'hero-1:walking,hero-2:idle', 'hero-1:assemble,hero-2:idle',
    'hero-1:assemble,hero-2:walking', 'hero-1:assemble,hero-2:idle', 'hero-1:idle,hero-2:idle',
  ]);
  expect(statuses.filter(s => s === 'hero-1:walking,hero-2:idle')).toHaveLength(1);
  expect(statuses.filter(s => s === 'hero-1:idle,hero-2:idle')).toHaveLength(1);
});

test('the cutting board asks for ingredients before moving Lev', () => {
  const session = createSession(() => {});
  session.frame(0);
  session.walkTo('cutting-board');
  expect(session.rejection()).toBe('Спершу візьми продукти');
  expect(session.heroes()[0]).toMatchObject({ task: null, walk: null, cell: { x: 2, y: 3 } });
  expect(session.manualProgress()).toBeNull();
});

test('the scene is told the ware counts and what lies on each table', () => {
  const state = awaitEggs(createGameState(0), 2);
  state.guests[0]!.phase = 'eating';
  state.guests[0]!.ware = 'plate';
  state.guests.pop();
  state.orders.pop();
  state.tableWares['table-2'] = 'cup';
  state.wares.cup = { clean: 1, dirty: 1 };
  const session = createSession(() => {}, { state: takeWares(state) });
  expect(session.wares()).toMatchObject({ plate: { clean: 5, dirty: 0, rack: 0, drainer: 0 }, cup: { clean: 0, dirty: 1, rack: 0, drainer: 0 }, washing: null, held: null });
  expect(session.tables()).toEqual([
    { id: 'table-1', dirty: null, eating: 'fried-eggs' },
    { id: 'table-2', dirty: 'cup', eating: null },
  ]);
});

test('a rack tap sends Lev for the dirty ware, says so and shows no piece less', () => {
  const state = createGameState(0);
  state.rack = { plate: 4, cup: 0 };
  const session = createSession(() => {}, { state: takeWares(state) });
  const step = () => JSON.parse(session.kitchenSnapshot()).step;
  session.walkTo('rack');
  expect([session.message(), step()]).not.toContain('Гості лишають тут посуд');
  expect(step()).toBe('іде по брудний посуд');
  let now = 0;
  while (session.walking() !== '') session.frame(now += 100);
  // He goes straight on to the sink, washes what he holds and stacks it.
  expect(step()).toBe('миє посуд');
  // Three are in his hands or in the basin, and the fourth waits on the rack.
  const { plate, washing } = session.wares();
  expect(plate).toMatchObject({ clean: 2, rack: 1 });
  expect(plate.dirty + session.heroes()[0]!.load.length + (washing === 'plate' ? 1 : 0)).toBe(3);
  const until = (said: string | null) => { for (let i = 0; step() !== said; i++) { if (i > 400) throw new Error(`never ${said}`); session.frame(now += 100); } };
  until('іде складати посуд');
  until('складає посуд');
  until(null);
  expect(session.wares().plate).toEqual({ clean: 5, dirty: 0, rack: 1, drainer: 0 });
});

test('rejected orders explain the reason until the next accepted order', () => {
  const state = createGameState(0);
  state.stations.stove = pan(0);
  const session = createSession(() => {}, { state });
  session.walkTo('stove');
  expect(session.rejection()).toBe('Яєчня ще готується · ще 12 с');
  session.selectHero('hero-2');
  session.walkTo('table-1');
  expect(session.rejection()).toBeNull();
  expect(session.heroes()[1]!.walk?.targetId).toBe('table-1');
});

test('a refusal gives way to news and goes away by itself', () => {
  const state = createGameState(0);
  state.tick = 110;
  state.items = ['second-burner'];
  state.stations = { stove: pan(0), stove2: pan(105) };
  const session = createSession(() => {}, { state });
  const shown: (string | null)[] = [];
  session.subscribe(() => shown.push(session.rejection()));
  let now = 0;
  session.frame(now);
  session.walkTo('stove');
  expect(session.rejection()).toBe('Яєчня ще готується · ще 1 с');
  while (session.stoveStage() !== 'ready') session.frame(now += 100);
  expect(session.message()).toBe('Яєчня готова до зняття');
  expect(session.rejection()).toBeNull();
  expect(shown).toEqual(['Яєчня ще готується · ще 1 с', null]);

  session.walkTo('stove2');
  expect(session.rejection()).toBe('Яєчня ще готується · ще 11 с');
  for (let i = 0; i < 39; i++) session.frame(now += 100);
  expect(session.rejection()).toBe('Яєчня ще готується · ще 11 с');
  session.frame(now += 100);
  expect(session.rejection()).toBeNull();
  expect(shown.at(-1)).toBeNull();
});

test('stove messages follow loading, leaving, readiness and taking the eggs off', () => {
  const saves: ReturnType<typeof createGameState>[] = [];
  const writer = {
    autosave: (state: ReturnType<typeof createGameState>) => { saves.push(structuredClone(state)); return Promise.resolve(); },
    drain: () => Promise.resolve(),
  } as unknown as import('../../src/platform/writer').SaveWriter;
  const session = createSession(() => {}, { writer, state: awaitEggs(createGameState(0)) });
  const messages: (string | null)[] = [];
  session.subscribe(() => { if (messages.at(-1) !== session.message()) messages.push(session.message()); });
  let now = 0;
  session.frame(now);
  session.walkTo('fridge');
  while (session.heroes()[0]!.task) session.frame(now += 100);
  session.walkTo('stove');
  while (session.heroes()[0]!.walk) session.frame(now += 100);
  expect(session.message()).toBe('Яєчня на плиті');
  expect(saves.at(-1)!.stations.stove).not.toBeNull();
  session.walkTo('stove');
  expect(session.rejection()).toBe('Яєчня ще готується · ще 12 с');
  session.walkTo('fridge');
  expect(session.rejection()).toBe('Немає що готувати');
  while (session.stoveStage() !== 'ready') session.frame(now += 100);
  expect(session.message()).toBe('Яєчня готова до зняття');
  session.walkTo('stove');
  while (session.heroes()[0]!.walk) session.frame(now += 100);
  expect(session.message()).toBe('Яєчня готова · 100');
  expect(session.stoveStage()).toBeNull();
  expect(saves.at(-1)!.stations.stove).toBeNull();
  expect(messages.filter(Boolean)).toEqual(['Яєчня на плиті', 'Яєчня готова до зняття', 'Яєчня готова · 100']);
});

test('F04 warns 20 ticks before the eggs are ready, and a reload keeps the warning without repeating the message', () => {
  const state = createGameState(0);
  state.skills = ['F01', 'F02', 'F03', 'F04'];
  state.tick = 90;
  state.stations.stove = pan(0);
  state.activeCharacterId = 'hero-2';
  const session = createSession(() => {}, { state });
  expect([session.swipePx('assemble'), session.swipePx('chop')]).toEqual([32, 40]);
  let now = 0;
  session.frame(now);
  while (session.snapshot().tick < 99) session.frame(now += 100);
  expect([session.stoveStage(), session.message()]).toEqual(['heating', null]);
  session.frame(now += 100);
  expect([session.stoveStage(), session.message()]).toEqual(['soon', 'Яєчня ось-ось буде готова']);
  session.sight(['stove']);
  expect(JSON.parse(session.noticeSnapshot())).toMatchObject([{ urgency: 'info' }]);
  const restored = createSession(() => {}, { state: { ...state, tick: 110 }, restored: true });
  expect([restored.stoveStage(), restored.message()]).toEqual(['soon', null]);
  while (session.snapshot().tick < 120) session.frame(now += 100);
  expect([session.stoveStage(), session.message()]).toEqual(['ready', 'Яєчня готова до зняття']);
});

test('a burnt dish is discarded and the stove can be loaded again', () => {
  const state = awaitEggs(createGameState(0));
  state.tick = 280;
  state.stations.stove = pan(0);
  const session = createSession(() => {}, { state });
  let now = 0;
  session.frame(now);
  session.walkTo('stove');
  while (session.heroes()[0]!.walk) session.frame(now += 100);
  expect(session.message()).toBe('Яєчню викинуто · −24 ₴');
  expect(session.stoveStage()).toBeNull();
  session.walkTo('fridge');
  for (let i = 1; i <= 30; i++) session.frame(i * 100);
  session.walkTo('stove');
  for (let i = 31; i <= 40; i++) session.frame(i * 100);
  expect(session.stoveStage()).toBe('heating');
  expect(session.message()).toBe('Яєчня на плиті');
});

test('a guest is followed from the door to the seat on interpolated feet that stand still while paused', () => {
  const state = createGameState(0);
  Object.assign(state, { tick: 619, phase: 'service', phaseStartTick: 600 });
  planDay(state);
  const session = createSession(() => {}, { state });
  expect(session.guests()).toEqual([]);
  let now = 0;
  session.frame(now);
  session.frame(now += 100);
  const [arrived] = session.guests();
  // A free table: the guest heads for it straight from the door.
  expect(arrived).toMatchObject({ id: 'g1-1', phase: 'to-table', tableId: 'table-1', cell: { x: 10, y: 3 } });
  // One tick of the three a cell takes.
  expect(arrived!.foot.y).toBeCloseTo(3 - 1 / 3);
  session.frame(now += 150);
  const walking = session.guests()[0]!;
  // Two ticks and the half of a third that the frames have covered.
  expect(walking.foot.x).toBe(10);
  expect(walking.foot.y).toBeCloseTo(3 - 2.5 / 3);
  expect(walking.cell).toEqual({ x: 10, y: 3 });
  session.pause();
  const paused = session.guests();
  session.frame(now += 100);
  session.frame(now += 10_000);
  expect(session.guests()).toEqual(paused);
  session.resume();
  const feet = [paused[0]!.foot];
  session.frame(now += 100);
  while (session.guests()[0]!.phase === 'to-table') {
    session.frame(now += 50);
    feet.push(session.guests()[0]!.foot);
  }
  // No frame moves the guest by more than the half tick it covers.
  for (let i = 1; i < feet.length; i++) expect(Math.abs(feet[i]!.x - feet[i - 1]!.x) + Math.abs(feet[i]!.y - feet[i - 1]!.y)).toBeLessThanOrEqual(0.5);
  expect(session.guests()[0]).toMatchObject({ phase: 'ordering', cell: { x: 8, y: 1 }, foot: { x: 8, y: 1 } });
  for (let i = 0; i < 10; i++) session.frame(now += 100);
  expect(session.guests()[0]!.patience).toBeLessThan(1);
});

test('a new game takes the seed it is given, and the harness reads it from the address', () => {
  const saved: number[] = [];
  const writer = { autosave: (state: ReturnType<typeof createGameState>) => { saved.push(state.seed); return Promise.resolve(); }, drain: () => Promise.resolve() } as unknown as import('../../src/platform/writer').SaveWriter;
  createSession(() => {}, { seed: 7, writer }).pause();
  expect(saved).toEqual([7]);
  expect([harnessSeed(''), harnessSeed('?seed=42'), harnessSeed('?seed=-1'), harnessSeed('?seed=x')]).toEqual([0, 42, 0, 0]);
});

test('order events show messages and request checkpoints', () => {
  const state = createGameState(1); state.phase = 'service';
  state.activeCharacterId = 'hero-2';
  state.characters[1].cell = { x: 7, y: 2 };
  state.guests = [{ id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 1000,
    phase: 'ordering', tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0, sinceTick: 0, quality: null, ware: null }];
  const saves: ReturnType<typeof createGameState>[] = [];
  const writer = { autosave: (s: typeof state) => { saves.push(structuredClone(s)); return Promise.resolve(); }, drain: () => Promise.resolve() } as unknown as import('../../src/platform/writer').SaveWriter;
  const session = createSession(() => {}, { state, writer });
  session.walkTo('table-1');
  expect(session.message()).toBe('Замовлення прийнято'); expect(saves.at(-1)?.orders).toHaveLength(1);
  session.walkTo('table-1');
  expect(session.message()).toBe('Немає замовлення для подачі'); expect(saves).toHaveLength(2);
  session.refuseOrder('g1-1');
  expect(session.message()).toBe('Замовлення скасовано'); expect(saves.at(-1)?.orders).toEqual([]);
});

/** A guest waiting at the desk, and hero 2 already beside it. */
function paying(): ReturnType<typeof createGameState> {
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { phase: 'service', tick: 10 });
  Object.assign(state.guests[0]!, { phase: 'paying', sinceTick: 5, tableId: null, cell: { x: 9, y: 6 } });
  state.activeCharacterId = 'hero-2';
  state.characters[1]!.cell = { x: 10, y: 5 };
  return state;
}
const settle = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

test('the paid sum and its message appear only after the commit, and a reload pays no second time', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const durable: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { await gate; durable.push(snapshot); } }, null);
  const session = createSession(() => {}, { state: paying(), writer });
  const seen: [number, string | null][] = [];
  session.subscribe(() => seen.push([session.cash(), session.message()]));

  session.walkTo('cash-desk');
  await settle();
  expect([session.cash(), session.message(), session.payment()]).toEqual([90_000, null, null]);
  release();
  await writer.drain();
  await settle();
  expect([session.cash(), session.message(), session.payment()]).toEqual([97_000, 'Оплачено · +70 ₴', 7000]);
  expect(seen.at(-1)).toEqual([97_000, 'Оплачено · +70 ₴']);

  const reloaded = createSession(() => {}, { state: durable.at(-1)!.state, restored: true });
  reloaded.resume();
  expect(reloaded.cash()).toBe(97_000);
  reloaded.walkTo('cash-desk');
  expect(reloaded.cash()).toBe(97_000);
  expect(reloaded.message()).toBeNull();
});

test('a payment whose commit failed is shown only after the retry', async () => {
  let full = true;
  const durable: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { if (full) throw new Error('disk'); durable.push(snapshot); } }, null);
  const session = createSession(() => {}, { state: paying(), writer });
  session.walkTo('cash-desk');
  await settle();
  expect(session.saveFailed()).toBe(true);
  expect([session.cash(), session.message(), session.payment()]).toEqual([90_000, null, null]);
  full = false;
  await session.retrySave();
  expect([session.cash(), session.message(), session.payment()]).toEqual([97_000, 'Оплачено · +70 ₴', 7000]);
  expect(durable.at(-1)!.state.cashMinor).toBe(97_000);
});

test('a purchase whose commit failed shows no new sum until the retry', async () => {
  const state = createGameState(1);
  state.phase = 'night';
  let full = true;
  const durable: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { if (full) throw new Error('disk'); durable.push(snapshot); } }, null);
  const session = createSession(() => {}, { state, writer });
  const seen: number[] = [];
  session.subscribe(() => seen.push(session.cash()));
  session.buyStock([{ ingredientId: 'eggs', count: 5 }]);
  expect(session.cash()).toBe(90_000);
  await settle();
  expect(session.saveFailed()).toBe(true);
  expect(session.cash()).toBe(90_000);
  full = false;
  await session.retrySave();
  expect([session.cash(), session.message()]).toEqual([81_000, null]);
  expect(seen.at(-1)).toBe(81_000);
  expect(durable.at(-1)!.state.cashMinor).toBe(81_000);
  // A committed purchase lowers the sum by itself.
  session.resume();
  session.buyStock([{ ingredientId: 'eggs', count: 5 }]);
  expect(session.cash()).toBe(81_000);
  await settle();
  expect([session.cash(), session.message(), seen.at(-1)]).toEqual([72_000, null, 72_000]);
});

test('a payment made on arrival is committed too, and an unsaved game shows it at once', async () => {
  const state = paying();
  state.characters[1]!.cell = { x: 10, y: 4 };
  const durable: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { durable.push(snapshot); } }, null);
  for (const session of [createSession(() => {}, { state, writer }), createSession(() => {}, { state })]) {
    session.walkTo('cash-desk');
    let now = 0;
    session.frame(now);
    for (let i = 0; i < 3; i++) session.frame(now += 100);
    await settle();
    expect([session.cash(), session.message()]).toEqual([97_000, 'Оплачено · +70 ₴']);
  }
  expect(durable.map(({ state }) => state.cashMinor)).toContain(97_000);
});

test('hands and pass actions say what happened, and refusals say why', () => {
  const state = awaitEggs(createGameState(1));
  state.pass = [1, 2, 3].map(() => plated());
  state.characters[0]!.carrying = plated();
  state.stations.stove = pan(0);
  state.tick = 120;
  const saves: ReturnType<typeof createGameState>[] = [];
  const writer = { autosave: (s: typeof state) => { saves.push(structuredClone(s)); return Promise.resolve(); }, drain: () => Promise.resolve() } as unknown as import('../../src/platform/writer').SaveWriter;
  const session = createSession(() => {}, { state, writer });
  session.walkTo('pass');
  expect(session.rejection()).toBe('Видача заповнена');
  session.walkTo('stove');
  expect(session.rejection()).toBe('Руки зайняті');
  session.discardFood('hero-1');
  expect(session.kitchenSnapshot()).toContain('несе яєчню у смітник');
  let now = 0;
  session.frame(now);
  while (session.walking()) session.frame(now += 100);
  expect([session.message(), session.rejection()]).toEqual(['Яєчню викинуто · −24 ₴', null]);
  expect(saves.at(-1)!.characters[0]!.carrying).toBeNull();
  session.discardFood('hero-1');
  expect(session.rejection()).toBe('У руках нічого немає');
});


test('notices publish at the patience threshold and follow a guest or a stove out of view and back', () => {
  const state = awaitEggs(createGameState(0));
  state.phase = 'service';
  const guest = state.guests[0]!;
  guest.phase = 'ordering';
  state.orders = [];
  guest.patience = Math.ceil(fullPatience(guest.type, state.day) / 4); // One quarter of a student’s Day 1 patience.
  state.stations.stove = pan(-1000);
  const session = createSession(() => {}, { state });
  const seen: string[] = [];
  session.subscribe(() => seen.push(session.noticeSnapshot()));
  expect(JSON.parse(session.noticeSnapshot())).toEqual([]);
  session.sight([guest.id]);
  expect(JSON.parse(seen.at(-1)!)).toMatchObject([{ hero: 'hero-2', urgency: 'warning' }]);
  session.frame(0);
  session.frame(100);
  expect(JSON.parse(seen.at(-1)!)).toMatchObject([{ urgency: 'warning' }, { urgency: 'critical' }]);
  session.sight(['stove']);
  expect(JSON.parse(seen.at(-1)!)).toMatchObject([{ id: 'stove', hero: 'hero-1' }]);
  const published = seen.length;
  session.sight(['stove']);
  expect(seen).toHaveLength(published);
  session.sight([]);
  expect(JSON.parse(seen.at(-1)!)).toEqual([]);
});

test('a ticket follows its order from waiting to paying, and the HUD shows it with hands, pass and cash', () => {
  const state = awaitEggs(createGameState(1), 2);
  state.phase = 'service';
  const session = createSession(() => {}, { state });
  const changes: string[] = [];
  session.subscribe(() => changes.push(session.kitchenSnapshot()));
  const kitchen = () => JSON.parse(session.kitchenSnapshot()) as Kitchen;
  const states = () => kitchen().tickets.map(({ state }) => state);
  let now = 0;
  session.frame(now);
  const run = (ticks: number) => { for (let i = 0; i < ticks; i++) session.frame(now += 100); };
  /** Sends the active hero and waits until the walk is over. */
  const go = (targetId: string) => { session.walkTo(targetId); while (session.walking()) run(1); };

  expect(states()).toEqual(['waiting', 'waiting']);
  expect(kitchen().tickets[0]).toMatchObject({ dishId: 'fried-eggs', tableId: 'table-1' });

  go('fridge');
  while (session.heroes()[0]!.task) run(1);
  go('stove');
  expect(states()).toEqual(['cooking', 'waiting']);
  changes.length = 0;
  run(120);
  // The heat alone changes the ticket, and subscribers hear of it.
  expect(states()).toEqual(['ready', 'waiting']);
  expect(changes.length).toBeGreaterThan(0);

  go('stove');
  expect(states()).toEqual(['ready', 'waiting']);
  expect(kitchen().hands).toEqual(['fried-eggs', null]);
  go('counter');
  while (session.heroes()[0]!.task) run(1);
  expect(session.message()).toBe('Яєчня: викладено');
  go('pass');
  expect(states()).toEqual(['pass', 'waiting']);
  expect(kitchen()).toMatchObject({ hands: [null, null], pass: ['fried-eggs'] });

  session.selectHero('hero-2');
  go('pass');
  go('table-1');
  expect(states()).toEqual(['waiting', 'eating']);
  run(401);
  expect(states()).toEqual(['waiting', 'paying']);
  expect(kitchen().tickets[1]!.tableId).toBeNull();
  run(30);
  go('cash-desk');
  expect(states()).toEqual(['waiting']);
  expect(session.cash()).toBe(97_000);
});

test('a burnt pan covers no ticket, and a refused order leaves the list', () => {
  const state = awaitEggs(createGameState(1));
  state.stations.stove = pan(0);
  state.tick = 280;
  const session = createSession(() => {}, { state });
  expect((JSON.parse(session.kitchenSnapshot()) as Kitchen).tickets[0]!.state).toBe('waiting');
  session.refuseOrder('g1-1');
  expect((JSON.parse(session.kitchenSnapshot()) as Kitchen).tickets).toEqual([]);
});

test('the HUD names every ticket state, offers refusal until serving, and shows hands, pass and cash', () => {
  const states = ['waiting', 'cooking', 'ready', 'pass', 'eating', 'paying'] as const;
  const names = ['Чекає', 'Готується', 'Готова', 'На видачі', 'Їсть', 'Платить'];
  const render = (kitchen: Kitchen) => renderToStaticMarkup(createElement(Hud, { minute: 0, clock: { day: 1, phase: 'morning', minute: 510 }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '', cash: 97_000, kitchen }));
  states.forEach((state, i) => {
    const tableId = state === 'paying' ? null : 'table-2';
    const ticket = { id: 'g1-1', guestType: 'student' as const, dishId: 'fried-eggs', priceMinor: 7000, tableId, state, next: 'Наступний крок', number: i < 4 ? 1 : null, patience: i < 4 ? 100 : null };
    const hud = render({ tickets: [ticket], hands: [null, null], pass: [], step: null, miraStep: null, shelve: null });
    expect(hud).toContain(`Яєчня, ${tableId ? 'стіл 2 · 70 ₴' : '70 ₴'}: ${names[i]}`);
    const panel = renderToStaticMarkup(createElement(TicketPanel, { ticket, close: () => {}, refuse: () => {}, prioritize: () => {}, warn: () => {} }));
    expect(panel).toContain('Студент · 70 ₴');
    expect(panel.includes('>Відмовити<')).toBe(i < 4);
    expect(hud).not.toContain('Викинути');
    expect(hud).not.toContain('Видача');
  });
  const hud = render({ tickets: [], hands: [null, 'fried-eggs'], pass: ['fried-eggs', 'fried-eggs'], step: null, miraStep: null, shelve: null });
  expect(hud).toContain('Каса: 970 ₴');
  expect(hud).not.toContain('Видача 2/3');
  expect(hud).toContain('aria-label="Міра, готова, у руках: Яєчня"');
  expect(hud).toContain('Викинути з рук Міри');
  expect(hud).not.toContain('Викинути з рук Лева');
});

test('Mira’s portrait names carried ware while idle or walking', () => {
  const state = createGameState(0);
  state.phase = 'service';
  state.characters[1]!.load = ['plate'];
  const session = createSession(() => {}, { state });
  const kitchen = JSON.parse(session.kitchenSnapshot()) as Kitchen;
  expect(kitchen.wareHands).toEqual([false, true]);
  const render = (walking: string, step: string | null) => renderToStaticMarkup(createElement(Hud, {
    minute: 0, clock: { day: 1, phase: 'service', minute: 540 }, openBistro: () => {}, viewBistro: () => {}, pause: () => {},
    selectHero: () => {}, activeHero: 'hero-2', toggleOverview: () => {}, overview: false, switchPrompt: null, walking,
    kitchen: { ...kitchen, miraStep: step },
  }));
  expect(render('', kitchen.miraStep)).toContain('у руках: посуд');
  const walking = render('hero-2', null);
  expect(walking).toContain('aria-label="Міра, у дорозі, у руках: посуд"');
  expect(walking).not.toContain('Міра, готова');
  const standing = render('', null);
  expect(standing).toContain('aria-label="Міра, з посудом, у руках: посуд"');
  expect(standing).toContain('З посудом');
});

test('the counter opens its own panel, and messages and the portrait use the names', () => {
  const state = awaitEggs(createGameState(1));
  state.orders[0]!.dishId = 'toast';
  const session = createSession(() => {}, { state });
  let now = 0;
  session.frame(now);
  const run = (done: () => boolean) => { while (!done()) session.frame(now += 100); };

  session.walkTo('fridge');
  run(() => !session.heroes()[0]!.task);
  session.walkTo('counter');
  run(() => session.manualWork() !== null);
  expect(session.manualWork()).toBe('assemble:toast');
  expect(session.status()).toBe('hero-1:assemble,hero-2:idle');
  const hud = renderToStaticMarkup(createElement(Hud, { minute: 0, clock: { day: 1, phase: 'morning', minute: 510 }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '', status: session.status(),
    task: { operationId: 'assemble', dishId: 'toast', progress: 0, swipePx: 40, stroke: () => {}, letWork: () => {}, cancel: () => {} } }));
  expect(hud).toContain('aria-label="Збирання"');
  expect(hud).toContain('Торкайся, щоб збирати: Тост із сиром');
  expect(hud).toContain('Збирає');
  // Putting a dish on its ware is asked for in its own words.
  const plating = (dishId: string) => renderToStaticMarkup(createElement(TaskPanel, { operationId: 'assemble', dishId, plating: true, progress: 0, swipePx: 40, stroke: () => {}, letWork: () => {}, cancel: () => {}, paused: false }));
  expect(plating('tea')).toContain('Торкайся, щоб налити: Чай');
  expect(plating('fried-eggs')).toContain('Торкайся, щоб викласти: Яєчня');
  for (const dishId of ['tea', 'toast', 'fried-eggs']) expect(plating(dishId)).not.toMatch(/збира/i);
  run(() => session.manualWork() === null);
  expect(session.message()).toBe('Тост із сиром: зібрано');
  session.walkTo('pass');
  expect(session.rejection()).toBe('Спершу виклади страву на стільниці');
  session.walkTo('counter');
  expect(session.rejection()).toBe('Спершу приготуй на плиті');
  session.walkTo('stove');
  run(() => session.walking() === '');
  expect([session.message(), session.stoveDish()]).toEqual(['Тост із сиром на плиті', 'toast']);
  run(() => session.stoveStage() === 'ready');
  expect(session.message()).toBe('Тост із сиром готовий до зняття');
  expect(heatNotices(session.stoveStage(), session.stoveDish(), new Set(['stove']))[0]!.reason).toBe('Тост із сиром готовий: зніми з плити');
  run(() => session.stoveStage() === 'burnt');
  session.walkTo('stove');
  run(() => session.walking() === '');
  expect(session.message()).toBe('Тост із сиром викинуто · −24 ₴');
});


test('a tap on a station with nothing to do says what the place is for', () => {
  const state = createGameState(0);
  const session = createSession(() => {}, { state });
  session.frame(0);
  const tap = (targetId: string) => {
    session.walkTo(targetId);
    return [session.message(), session.rejection()];
  };
  for (const station of ['counter', 'stove', 'cutting-board']) expect(tap(station)[1]).toBe('Спершу візьми продукти');
  expect(tap('sink')).toEqual(['Візьми посуд зі стійки', null]);
  expect(session.heroes()[0]).toMatchObject({ task: null, walk: null });
  expect(tap('fridge')).toEqual(['Тут беруть продукти для замовлення', null]);
  expect(tap('pass')).toEqual(['Сюди Лев ставить готове, звідси забирає Міра', null]);
  expect(session.heroes()[0]!.walk?.targetId).toBe('pass');
  let now = 0;
  while (session.walking() !== '') session.frame(now += 100);
  session.selectHero('hero-2');
  expect(tap('rack')).toEqual(['Гості лишають тут посуд', null]);
  // Another hero's station still offers the switch and explains nothing.
  session.selectHero('hero-1');
  for (let i = 0; i < 40; i++) session.frame(now += 100);
  expect(tap('tea-corner')).toEqual(['Чайний куток: чайник і заварка', null]);
  session.selectHero('hero-2');
  for (let i = 0; i < 40; i++) session.frame(now += 100);
  expect(tap('shelf')).toEqual([null, null]);
  expect(session.switchPrompt()).toBe('hero-1');
});

test('the pass explains nothing to a hero who has something to take or to put there', () => {
  const state = createGameState(1);
  state.pass = [plated()];
  state.activeCharacterId = 'hero-2';
  const session = createSession(() => {}, { state });
  session.walkTo('pass');
  expect(session.message()).toBeNull();

  const other = createGameState(1);
  other.characters[0]!.carrying = plated();
  const lev = createSession(() => {}, { state: other });
  lev.walkTo('pass');
  expect(lev.message()).toBeNull();
});

test('the board still offers the prep choice before it explains itself', () => {
  const state = createGameState(1);
  state.menu = [...state.menu, 'salad'];
  const session = createSession(() => {}, { state });
  session.walkTo('cutting-board');
  expect(session.prepSnapshot()).not.toBe('null');
  expect(session.message()).toBeNull();
});

test('a table tap clears a dirty table, and plating says when no ware is clean', () => {
  const state = createGameState(1);
  Object.assign(state.tableWares, { 'table-1': 'plate', 'table-2': 'plate' });
  state.wares.plate = { clean: 0, dirty: 4 };
  state.characters[0]!.carrying = { dishId: 'fried-eggs', stepsDone: 2, boosted: 0, worked: 0, doneness: 100, platedTick: null, costMinor: 2400 };
  const session = createSession(() => {}, { state });
  let now = 0;
  session.frame(now);
  const run = (done: () => boolean) => { while (!done()) session.frame(now += 100); };

  session.walkTo('counter');
  expect(session.rejection()).toBe('Немає чистих тарілок');
  session.selectHero('hero-2');
  session.walkTo('table-1');
  expect(session.heroes()[1]!.task).toMatchObject({ operationId: 'clear', targetId: 'table-1' });
  session.walkTo('table-2');
  expect(session.message()).toBe('Потім стіл 2');
  run(() => session.manualWork() !== null);
  expect(session.manualWork()).toBe('clear:');
  expect(session.status()).toBe('hero-1:idle,hero-2:clear');
  run(() => session.heroes()[1]!.task === null);
  // She takes both dishes to the rack by herself, and other jobs wait for that.
  expect(session.heroes()[1]!.walk).toMatchObject({ targetId: 'rack' });
  session.walkTo('cash-desk');
  expect(session.rejection()).toBe('Руки зайняті');
  run(() => session.walking() === '');
  // A clean table takes a plain walk.
  session.walkTo('table-2');
  expect(session.heroes()[1]!).toMatchObject({ task: null, walk: { targetId: 'table-2' } });
});

test('says when the kitchen is out of stock, and when a guest leaves over it', () => {
  const state = awaitEggs(createGameState(1));
  for (const batch of state.batches) batch.count = 0;
  Object.assign(state, { phase: 'service' });
  const session = createSession(() => {}, { state });
  session.walkTo('fridge');
  expect(session.rejection()).toBe('Немає продуктів');

  state.orders = [];
  // Not the scripted first guest, who asks for tea.
  Object.assign(state.guests[0]!, { id: 'g1-2', phase: 'ordering' });
  state.activeCharacterId = 'hero-2';
  state.characters[1]!.cell = { x: 9, y: 1 };
  const next = createSession(() => {}, { state });
  let now = 0;
  next.frame(now);
  next.walkTo('table-1');
  while (next.walking()) next.frame(now += 100);
  expect(next.message()).toBe('Яєчня · немає продуктів, гість пішов');
});


test('ticket prioritization updates the session and the rendered next step', () => {
  const state = awaitEggs(createGameState(1), 2);
  const session = createSession(() => {}, { state });
  session.prioritizeOrder('g1-2');
  const kitchen = JSON.parse(session.kitchenSnapshot()) as Kitchen;
  expect(kitchen.tickets.map(ticket => ticket.id)).toEqual(['g1-2', 'g1-1']);
  const hud = renderToStaticMarkup(createElement(Hud, { minute: 0, clock: { day: 1, phase: 'morning', minute: 510 }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '', kitchen }));
  // The first says its step; the one behind it says it only to a screen reader and in its panel.
  expect(hud.match(/class="ticket-next"/g)).toHaveLength(1);
  expect(hud).toContain('Взяти продукти');
  expect(hud).toContain('Терпіння 100%');
});

test('the evening and the night follow on from the last guest, saved at each step', async () => {
  const state = createGameState(1);
  // Stopped where the service used to end, with nobody left.
  Object.assign(state, { tick: 6600, phase: 'service', phaseStartTick: 600 });
  const durable: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { durable.push(snapshot); } }, null);
  const session = createSession(() => {}, { state, writer });
  const seen: [string | null, number, number][] = [];
  session.subscribe(() => seen.push([session.strategy(), session.day(), session.cash()]));
  session.frame(0);
  session.frame(100);
  expect(session.strategy()).toBeNull();
  expect(session.cash()).toBe(90_000);
  await settle();
  expect(seen.at(-1)).toEqual(['evening', 1, 80_000]);
  expect(durable.at(-1)!.state.phase).toBe('evening');

  for (let now = 200; now <= 1000; now += 100) session.frame(now);
  expect(session.snapshot()).toMatchObject({ tick: 6600, phase: 'evening' });
  session.goToNight();
  session.goToNight();
  await writer.drain();
  await settle();
  expect(seen.at(-1)).toEqual(['night', 1, 80_000]);
  expect(durable.at(-1)!.state.phase).toBe('night');
  session.startNextDay();
  session.startNextDay();
  await writer.drain();
  await settle();
  expect(seen.at(-1)).toEqual([null, 2, 80_000]);
  expect(durable.at(-1)!.state).toMatchObject({ phase: 'morning', day: 2, cashMinor: 80_000 });

  // The new morning ticks again, from a fresh time baseline.
  session.frame(60_000);
  session.frame(60_100);
  expect(session.snapshot()).toMatchObject({ tick: 6601, phase: 'morning', paused: false });
});

test('a restored evening waits for the player and pays no second upkeep', async () => {
  const state = createGameState(1);
  state.phase = 'service';
  Object.assign(state, { tick: 6000 });
  const first = createSession(() => {}, { state });
  first.frame(0);
  first.frame(100);
  const saved = first.exportSave().state;
  const session = createSession(() => {}, { state: saved, restored: true });
  expect([session.strategy(), session.paused(), session.cash()]).toEqual(['evening', true, 80_000]);
  session.goToNight();
  expect(session.strategy()).toBe('evening');
  session.resume();
  session.frame(1000);
  session.frame(1100);
  expect([session.strategy(), session.cash()]).toEqual(['evening', 80_000]);
});

test('the night screen names the phase, cash and way onward', () => {
  const session = createSession(() => {});
  const panel = renderToStaticMarkup(createElement(NightScreen, { day: 2, cash: 81_000, next: () => {}, session, data: JSON.parse(session.nightSnapshot()) }));
  expect(panel).toContain('Ніч · День 2');
  expect(panel).toContain('Перейти до ранку');
  expect(panel).toContain('810 ₴');
});

test('opening early publishes the new phase clock immediately', () => {
  const s = createSession(() => {});
  s.frame(0);
  for (let t = 100; t <= 2100; t += 100) s.frame(t);
  expect(JSON.parse(s.clock())).toEqual({ day: 1, phase: 'morning', minute: 511 });
  const changes: string[] = [];
  s.subscribeClock(() => changes.push(s.clock()));
  s.openBistro();
  expect(JSON.parse(s.clock())).toEqual({ day: 1, phase: 'service', minute: 540 });
  expect(changes).toContain(s.clock());
  for (let t = 2200; t <= 4100; t += 100) s.frame(t);
  expect(JSON.parse(s.clock()).minute).toBe(541);
});

test('phase screens wait for their critical writes and a failed write can be retried', async () => {
  const state = createGameState(1);
  Object.assign(state, { tick: 6600, phase: 'service', phaseStartTick: 600 });
  let release!: () => void;
  let fail = false;
  const writer = createSaveWriter({ write: () => new Promise<void>((resolve, reject) => { release = () => fail ? reject(Error('disk')) : resolve(); }) }, null);
  const session = createSession(() => {}, { state, writer });
  session.frame(0); session.frame(100);
  expect([session.strategy(), session.worldHeld(), session.cash()]).toEqual([null, true, 90_000]);
  release(); await settle();
  expect([session.strategy(), session.cash()]).toEqual(['evening', 80_000]);
  session.goToNight();
  expect(session.strategy()).toBe('evening');
  fail = true; release(); await settle();
  expect([session.strategy(), session.saveFailed()]).toEqual(['evening', true]);
  fail = false;
  const retry = session.retrySave();
  release();
  // The storage-error checkpoint can follow the failed critical write.
  await settle();
  release();
  await retry;
  expect([session.strategy(), session.cash()]).toEqual(['night', 80_000]);
});


test('a full unattended Day 1 advances through the frame driver in 660 seconds plus closing', () => {
  const session = createSession(() => {}, { seed: 0 });
  session.frame(0);
  for (let frame = 1; frame < 660 * 60; frame++) session.frame(frame * 1000 / 60);
  expect(session.snapshot()).toMatchObject({ tick: 6599, phase: 'service' });
  session.frame(660_000);
  const atClose = session.snapshot();
  expect(atClose.tick).toBe(6600);
  expect(['closing', 'evening']).toContain(atClose.phase);
  let frame = 660 * 60;
  while (session.snapshot().phase === 'closing' && frame < 720 * 60) session.frame(++frame * 1000 / 60);
  expect(session.snapshot().phase).toBe('evening');
  expect(frame / 60).toBeGreaterThanOrEqual(660);
  expect(frame / 60).toBeLessThanOrEqual(720);
  expect(session.snapshot().tick).toBe(frame === 660 * 60 ? 6600 : Math.floor(frame / 6));
});

test('the seated guest patience bar never exceeds full with comfy chairs', () => {
  const state = createGameState(1); state.phase = 'service'; state.items = ['comfy-chairs'];
  state.guests = [{ id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 3105,
    phase: 'ordering', tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0, sinceTick: 0, quality: null, ware: null }];
  const session = createSession(() => {}, { state });
  expect(session.guests()[0]!.patience).toBe(1);
});

test('night basket and purchases stay committed, including double taps and a failed write', async () => {
  const state = createGameState(2); state.phase = 'night';
  let fail = true;
  const saved: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async snapshot => { if (fail) throw Error('disk'); saved.push(snapshot); } }, null);
  const session = createSession(() => {}, { state, writer });
  session.changeBasket('eggs', 1); session.changeBasket('eggs', 1); session.changeBasket('eggs', -1);
  expect(JSON.parse(session.nightSnapshot()).basket).toEqual([{ ingredientId: 'eggs', count: 1 }]);
  session.purchaseBasket(); session.purchaseBasket();
  await settle();
  expect(session.saveFailed()).toBe(true);
  expect(JSON.parse(session.nightSnapshot())).toMatchObject({ basket: [{ ingredientId: 'eggs', count: 1 }], pending: true });
  expect(session.cash()).toBe(90_000);
  fail = false; await session.retrySave();
  expect(session.cash()).toBe(88_200);
  expect(JSON.parse(session.nightSnapshot()).basket).toEqual([]);
  expect(saved.at(-1)!.state.batches.filter(b => b.ingredientId === 'eggs').reduce((n, b) => n + b.count, 0)).toBe(7);
  session.resume();
  session.buyItem('chalkboard'); session.buyItem('chalkboard');
  expect(JSON.parse(session.nightSnapshot()).items).toEqual([]);
  await settle();
  expect(JSON.parse(session.nightSnapshot()).items).toEqual(['chalkboard']);
  expect(saved.at(-1)!.state.ledger.entries.filter(e => e.kind === 'equipment')).toHaveLength(1);
});

test('entrance taps walk without a chalkboard and reserve the task for the daughter when owned', () => {
  const state = createGameState(1);
  state.activeCharacterId = 'hero-2';
  const without = createSession(() => {}, { state });
  without.walkTo('entrance');
  expect(without.heroes()[1]!.task).toBeNull();
  expect(without.heroes()[1]!.walk?.targetId).toBe('entrance');
  state.items.push('chalkboard');
  const withBoard = createSession(() => {}, { state });
  withBoard.walkTo('entrance');
  expect(withBoard.heroes()[1]!.task?.operationId).toBe('board');
  withBoard.selectHero('hero-1');
  withBoard.walkTo('entrance');
  expect(withBoard.switchPrompt()).toBe('hero-2');
  expect(withBoard.heroes()[0]).toMatchObject({ walk: null, task: null });
});

test('a greeted guest smiles for a moment', () => {
  const state = createGameState(1);
  Object.assign(state, { phase: 'service', tick: 700, arrivals: [], activeCharacterId: 'hero-2' });
  state.characters[1]!.cell = { x: 7, y: 2 };
  state.guests = [{ id: 'g1-1', tick: 0, type: 'student', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 2000,
    phase: 'ordering', tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0, sinceTick: 0, quality: null, ware: null }];
  const session = createSession(() => {}, { state });
  expect(session.guests()[0]!.smiling).toBe(false);
  session.walkTo('table-1');
  expect(session.guests()[0]!.smiling).toBe(true);
  let now = 0;
  session.frame(now);
  for (let i = 0; i < SMILE_TICKS - 1; i++) session.frame(now += 100);
  expect(session.guests()[0]!.smiling).toBe(true);
  session.frame(now += 100);
  expect(session.guests()[0]!.smiling).toBe(false);
});

test('the HUD shows the new rating only once the evening that moved it is committed', async () => {
  const state = createGameState(1);
  // The last tick of closing, with one perfect review to count.
  Object.assign(state, { phase: 'closing', tick: 1299, phaseStartTick: 700, arrivals: [],
    reviews: [{ guestId: 'g1-1', type: 'student', scores: { quality: 100 }, score: 100 }] });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const writer = createSaveWriter({ write: async () => { await gate; } }, null);
  const session = createSession(() => {}, { state, writer });
  const hud = () => renderToStaticMarkup(createElement(Hud, { minute: 0, clock: { day: 1, phase: 'morning', minute: null }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {},
    activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '', reputation: session.reputation() }));
  session.frame(0);
  session.frame(100);
  expect(session.snapshot().phase).toBe('evening');
  expect(hud()).toContain('Рейтинг: 3,6 ★');
  release();
  await writer.drain();
  await settle();
  // 0.75 * 6500 + 0.25 * 10000 = 7375
  expect(session.reputation()).toBe(7375);
  expect(hud()).toContain('Рейтинг: 4,0 ★');
});

test('a level is told by day, together with the payment that brought it', async () => {
  const state = paying();
  state.growth['hero-2'].xp = 25;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const writer = createSaveWriter({ write: () => gate }, null);
  const session = createSession(() => {}, { state, writer });
  session.walkTo('cash-desk');
  // The level is no money, so it does not wait for the write.
  expect(session.message()).toBe('Міра: рівень 2 · +1 очко навичок');
  release();
  await writer.drain();
  await settle();
  expect(session.message()).toBe('Оплачено · +70 ₴ · Міра: рівень 2 · +1 очко навичок');
});

test('a level of the cook takes the place of the news of the served dish', () => {
  const state = awaitEggs(createGameState(1));
  state.phase = 'service';
  state.growth['hero-1'].xp = 29;
  state.activeCharacterId = 'hero-2';
  state.characters[1]!.cell = { x: 7, y: 2 };
  state.characters[1]!.carrying = plated();
  const session = createSession(() => {}, { state: takeWares(state) });
  session.walkTo('table-1');
  expect(session.message()).toBe('Лев: рівень 2 · +1 очко навичок');
});

test('the hint is published as it changes, and skipping and the switch are saved, also while paused', () => {
  const saves: ReturnType<typeof createGameState>['story'][] = [];
  const writer = {
    autosave: (state: ReturnType<typeof createGameState>) => { saves.push(structuredClone(state.story)); return Promise.resolve(); },
    commit: () => Promise.resolve(),
    drain: () => Promise.resolve(),
  } as unknown as import('../../src/platform/writer').SaveWriter;
  const session = createSession(() => {}, { writer });
  const shown = () => JSON.parse(session.hint()) as Hint | null;
  const seen: [string | undefined, boolean][] = [];
  session.subscribe(() => seen.push([shown()?.lessonId, session.hintsOn()]));
  expect(shown()!.lessonId).toBe('open');
  expect(session.hintTarget()).toBeNull();
  session.skipHint('open');
  expect(shown()).toBeNull();
  expect(saves.at(-1)).toEqual({ learned: ['intro', 'first-evening', 'first-helper', 'first-week', 'open'], opened: [], hints: true });
  session.pause();
  session.setHints(false);
  expect(saves.at(-1)).toEqual({ learned: ['intro', 'first-evening', 'first-helper', 'first-week', 'open'], opened: [], hints: false });
  session.setHints(true);
  expect(saves.at(-1)).toEqual({ learned: ['intro', 'first-evening', 'first-helper', 'first-week', 'open'], opened: [], hints: true });
  expect(seen).toEqual([[undefined, true], [undefined, true], [undefined, false], [undefined, true]]);
});

test('a payment scene is saved, expires and is not repeated after reload', () => {
  const state = createGameState(1);
  state.phase = 'service'; state.tally.paid = 1;
  const saved: ReturnType<typeof createGameState>[] = [];
  const keep = (next: ReturnType<typeof createGameState>) => { saved.push(structuredClone(next)); return Promise.resolve(); };
  const writer = { autosave: keep, commit: keep, drain: () => Promise.resolve() } as unknown as import('../../src/platform/writer').SaveWriter;
  const session = createSession(() => {}, { state, writer });
  expect(session.scene()).toBe('first-payment');
  session.frame(0);
  for (let i = 1; i <= SCENE_TICKS; i++) session.frame(i * 100);
  expect(session.scene()).toBeNull();
  expect(saved.at(-1)!.story.learned).toContain('first-payment');
  expect(createSession(() => {}, { state: saved.at(-1), restored: true }).scene()).toBeNull();
});

test('the card names the hero and the station, asks for the portrait, and the pause screen lists every hint', () => {
  const hint: Hint = { lessonId: 'serve', characterId: 'hero-2', targetId: 'pass', operationId: null };
  const card = (activeHero: string, shown = hint) => renderToStaticMarkup(createElement(HintCard, { hint: shown, activeHero, skip: () => {} }));
  expect(card('hero-1')).toContain('Міра → видача');
  // The other hero's portrait comes first, so the card asks for nothing else.
  expect(card('hero-1')).toContain('Спершу обери Міру.');
  expect(card('hero-1')).not.toContain('Забери страву з видачі');
  expect(card('hero-2')).toContain('Забери страву з видачі.');
  expect(card('hero-2')).not.toContain('Спершу обери');
  expect(card('hero-2', { ...hint, targetId: 'table-1' })).toContain('Віднеси страву гостю');
  expect(card('hero-1', { lessonId: 'open', characterId: null, targetId: null, operationId: null })).toContain('Відкриття');
  expect(card('hero-2')).toContain('Зрозуміло');
  expect(card('hero-2')).not.toContain('Без підказок');
  const overlay = renderToStaticMarkup(createElement(PauseOverlay, { settings: { fps: 60, sharpness: 'high', motion: 'system', opaque: false, largeText: false }, setSettings: () => {}, resume: () => {}, leave: () => {}, keepCopy: () => {}, hints: false, setHints: () => {} }));
  expect(overlay).toContain('Підказки: вимкнено');
  for (const { text } of lessons) expect(overlay).toContain(text);
});


/** A first night on which the daughter has her point and the chairs are already there. */
function skillNight() {
  const state = createGameState(1);
  state.phase = 'night';
  state.growth['hero-2'].sp = 1;
  state.items = ['comfy-chairs', 'chalkboard'];
  return state;
}
const night = (session: ReturnType<typeof createSession>) => JSON.parse(session.nightSnapshot()) as NightData;

test('a skill shows as learned only after its commit, and a double tap spends the point once', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const durable: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { await gate; durable.push(snapshot); } }, null);
  const session = createSession(() => {}, { state: skillNight(), writer });
  expect(JSON.parse(session.hint())).toMatchObject({ lessonId: 'skill', targetId: 'D01' });
  let changes = 0;
  session.subscribe(() => changes++);
  session.learnSkill('D01'); session.learnSkill('D01');
  await settle();
  expect(night(session)).toMatchObject({ skills: [], sp: { 'hero-2': 1 }, pending: true });
  expect(changes).toBeGreaterThan(0);
  release();
  await writer.drain();
  await settle();
  expect(night(session)).toMatchObject({ skills: ['D01'], sp: { 'hero-2': 0 }, pending: false });
  expect(JSON.parse(session.hint())).toMatchObject({ lessonId: 'prices' });
  expect(durable.at(-1)!.state).toMatchObject({ skills: ['D01'], story: { learned: expect.arrayContaining(['skill']) } });
  session.learnSkill('D01');
  expect(night(session)).toMatchObject({ skills: ['D01'], sp: { 'hero-2': 0 }, pending: false });
});

test('a skill whose commit failed stays unlearned on screen until the retry', async () => {
  let full = true;
  const durable: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async (snapshot) => { if (full) throw new Error('disk'); durable.push(snapshot); } }, null);
  const session = createSession(() => {}, { state: skillNight(), writer });
  session.learnSkill('D01');
  await settle();
  expect(session.saveFailed()).toBe(true);
  expect(night(session)).toMatchObject({ skills: [], sp: { 'hero-2': 1 }, pending: true });
  session.learnSkill('D01');
  full = false;
  await session.retrySave();
  expect(night(session)).toMatchObject({ skills: ['D01'], sp: { 'hero-2': 0 }, pending: false });
  expect(durable.at(-1)!.state.skills).toEqual(['D01']);
  expect(durable.at(-1)!.state.growth['hero-2'].sp).toBe(0);
});

test('the night shows the spending only with D06, and says why it cannot estimate', () => {
  const state = skillNight();
  state.items = [];
  state.cashMinor = 100_000;
  state.ledger.openingMinor = state.cashMinor;
  const screen = (session: ReturnType<typeof createSession>) => renderToStaticMarkup(createElement(NightScreen, { day: 1, cash: session.cash(), next: () => {}, session, data: night(session) }));
  const without = createSession(() => {}, { state: structuredClone(state) });
  expect(night(without).spending).toBeNull();
  expect(screen(without)).not.toContain('Витрати за день');
  state.skills = ['D06'];
  const session = createSession(() => {}, { state });
  expect(screen(session)).toContain('Обладнання сьогодні не купували: ще 0 продажів.');
  session.buyItem('chalkboard');
  expect(night(session).spending).toMatchObject({ equipmentMinor: 25_000, totalMinor: 25_000, salesToCover: null });
  expect(screen(session)).toContain('не було оплачених замовлень');
});

test('the skill details say the effect, the price and what is missing', () => {
  const session = createSession(() => {}, { state: skillNight() });
  const panel = (id: string, data = night(session)) => renderToStaticMarkup(createElement(SkillDetails, { skill: findSkill(id)!, data, cash: session.cash(), hinted: false, learn: () => {}, refund: () => {}, close: () => {}, follow: () => {} }));
  expect(panel('D01')).toContain(findSkill('D01')!.text);
  expect(panel('D01')).toContain('є: 1');
  expect(panel('D01')).toMatch(/class="skill-learn">Вивчити/);
  expect(panel('F03')).toContain('Спершу вивчи «Точна рука».');
  expect(panel('F03')).toContain('Бракує очок навичок: 1.');
  expect(panel('F03')).toMatch(/disabled="">Замкнено/);
  expect(panel('F01')).toMatch(/disabled="">Вивчити/);
  session.learnSkill('D01');
  expect(panel('D01')).toContain('✓ Вивчено');
  expect(panel('D01')).toContain('Віддати: 200 ₴ з каси, повернеться 1 очко Міри.');
  expect(panel('D01')).toMatch(/class="skill-learn">Віддати/);
});

test('the book shows only observed facts, their counts and first day', () => {
  const state = skillNight();
  const render = (data: NightData) => renderToStaticMarkup(createElement(BookTab, { data }));
  state.skills = ['D01'];
  state.book.visits.grandma = 2;
  state.book.facts['grandma:traditional'] = { day: 2, count: 3 };
  const open = render(night(createSession(() => {}, { state })));
  expect(open).toContain('Як пахне домашнім супом!');
  expect(open).toContain('Обслужено: 2');
  expect(open).toContain('Обирає традиційні страви · день 2 · спостережень: 3 · типово');
  expect(open).toContain('Невідомих фактів: 3');
  expect(open).not.toContain('Обирає домашні страви');
});

test('a new fact announces itself once alongside the order, and survives a save', () => {
  const state = createGameState(1); state.phase = 'service'; state.skills = ['D01']; state.menu = ['tea'];
  state.growth['hero-2'].xp = 20;
  state.activeCharacterId = 'hero-2'; state.characters[1].cell = { x: 7, y: 2 };
  state.guests = [{ id: 'g1-1', tick: 0, type: 'grandma', budgetMinor: 7000, returnsDishes: true, substituted: false, greeted: false, warned: false, patience: 1000,
    phase: 'ordering', tableId: 'table-1', cell: { x: 8, y: 1 }, path: [], stepTicks: 0, sinceTick: 0, quality: null, ware: null }];
  const saves: typeof state[] = [];
  const writer = { autosave: (s: typeof state) => { saves.push(structuredClone(s)); return Promise.resolve(); }, drain: () => Promise.resolve() } as unknown as import('../../src/platform/writer').SaveWriter;
  const session = createSession(() => {}, { state, writer });
  session.walkTo('table-1');
  expect(session.message()).toContain('Міра: рівень 2');
  expect(session.message()).toContain('Нове спостереження');
  expect(saves.at(-1)!.book.facts['grandma:traditional']).toEqual({ day: 1, count: 1 });
  const restored = createSession(() => {}, { state: saves.at(-1)!, restored: true });
  expect(restored.message()).toBeNull();
});

test('a tap on the board cuts an ordered salad, and takes it back into the hands', () => {
  const state = awaitEggs(createGameState(1));
  Object.assign(state.orders[0]!, { dishId: 'salad', priceMinor: 7500 });
  Object.assign(state.guests[0]!, { id: 'g2-1' });
  Object.assign(state.orders[0]!, { id: 'g2-1', guestId: 'g2-1' });
  state.day = 2;
  state.menu = ['salad'];
  state.phase = 'service';
  for (const ingredientId of ['tomato', 'cucumber', 'oil'] as const) state.batches.push({ id: ingredientId, ingredientId, count: 1, unitCostMinor: 100, expiresDay: expiryOf(ingredientId, 0) });
  const session = createSession(() => {}, { state });
  session.frame(0);
  session.walkTo('fridge');
  let now = 0;
  while (session.heroes()[0]!.task) session.frame(now += 100);
  session.walkTo('cutting-board');
  for (let i = 0; i < 40; i++) session.frame(now += 100);
  expect(session.manualWork()).toBe('chop:salad');
  session.letWork();
  expect(session.manualWork()).toBeNull();
  session.walkTo('cutting-board');
  expect(session.manualWork()).toBe('chop:salad');
  for (let i = 0; i < 90 && session.heroes()[0]!.task; i++) session.frame(now += 100);
  expect(session.heroes()[0]).toMatchObject({ task: null, carrying: { dishId: 'salad', stepsDone: 2 } });
  expect(session.message()).toBe('Овочевий салат: нарізано');
});

test('a hero refused a station the helper holds is told who is there', () => {
  const state = createGameState(1);
  Object.assign(state, { phase: 'service', tick: 600, phaseStartTick: 600, activeCharacterId: 'hero-2', skills: ['D03', 'D11'] });
  state.tableWares['table-1'] = 'plate';
  state.wares.plate.clean -= 1;
  state.staff = [{ id: 'helper-1', works: true, xp: 0, level: 1, jobs: ['clear', 'carry'], cell: { x: 3, y: 6 }, walk: null, task: { operationId: 'clear', targetId: 'table-1', stage: 'working', progress: 0 }, carrying: null }];
  const session = createSession(() => {}, { state });
  session.walkTo('table-1');
  expect(session.rejection()).toBe('Тут уже працює Тарас');
  expect(session.workers()).toEqual([{ id: 'helper-1', cell: { x: 3, y: 6 }, task: state.staff[0]!.task, carrying: null, load: [], cue: null, foot: { x: 3, y: 6 }, step: null }]);
});

test('Lev is told that the helper has the sink, also when he taps the rack for it', () => {
  const state = createGameState(1);
  Object.assign(state, { phase: 'service', tick: 600, phaseStartTick: 600, skills: ['D03', 'D11'] });
  state.rack.plate = 1;
  Object.assign(state.wares.plate, { clean: 4, dirty: 1 });
  state.staff = [{ id: 'helper-1', works: true, xp: 0, level: 1, jobs: ['carry'], cell: { x: 1, y: 2 }, walk: null, task: { operationId: 'drop', targetId: 'sink', stage: 'walking', progress: 0 }, carrying: null }];
  const session = createSession(() => {}, { state });
  for (const targetId of ['rack', 'sink']) {
    session.walkTo(targetId);
    expect(session.rejection()).toBe('Тут уже працює Тарас');
  }
});

test('lab trials and names are committed before the night screen shows them', async () => {
  const state = createGameState(1); state.phase = 'night';
  state.skills = ['F05', 'F06', 'D01', 'D02', 'J01'];
  state.mastery = { toast: 8 };
  state.batches.push({ id: 'lab-mozzarella', ingredientId: 'mozzarella', count: 1, unitCostMinor: 2000, expiresDay: 12 });
  const durable: SaveEnvelope[] = [];
  const writer = createSaveWriter({ write: async snapshot => { durable.push(snapshot); } }, null);
  const session = createSession(() => {}, { state, writer });
  session.tryVariant('toast-cheese-mozzarella', 0);
  expect(JSON.parse(session.nightSnapshot()).lab.latest).toBeNull();
  await settle();
  expect(JSON.parse(session.nightSnapshot()).lab.latest.variantId).toBe('toast-cheese-mozzarella');
  expect(durable.at(-1)!.state.lab.sequence).toBe(1);
  session.nameVariant(1, 'Тепла мрія');
  await settle();
  expect(durable.at(-1)!.state.lab.book).toEqual([{ variantId: 'toast-cheese-mozzarella', name: 'Тепла мрія' }]);
});

const hudProps = { minute: 0, clock: { day: 1, phase: 'service', minute: 540 }, openBistro: () => {}, viewBistro: () => {}, pause: () => {}, selectHero: () => {}, activeHero: 'hero-1', toggleOverview: () => {}, overview: false, switchPrompt: null, walking: '' } as const;
const quiet: Kitchen = { tickets: [], hands: [null, null], pass: [], step: null, miraStep: null, shelve: null };

test('one line at a time: an open panel, then a refusal, then the news, then the hint', () => {
  const card = createElement('section', { className: 'hint-card' });
  const hud = (props: Partial<Parameters<typeof Hud>[0]>) => renderToStaticMarkup(createElement(Hud, { ...hudProps, hintCard: card, kitchen: quiet, ...props }));
  const lines = (html: string) => ['order-rejection', 'switch-prompt', 'order-message', 'hint-card'].filter(name => html.includes(name));
  expect(lines(hud({}))).toEqual(['hint-card']);
  expect(lines(hud({ message: 'Гість пішов' }))).toEqual(['order-message']);
  expect(lines(hud({ message: 'Гість пішов', rejection: 'Станція зайнята' }))).toEqual(['order-rejection']);
  expect(lines(hud({ message: 'Гість пішов', switchPrompt: 'hero-2' }))).toEqual(['switch-prompt']);
  // News of what the room already shows lets a due hint through, and only a hint.
  expect(lines(hud({ message: 'Чай в руках', kitchen: { ...quiet, newsYields: true } }))).toEqual(['hint-card']);
  expect(lines(hud({ message: 'Чай в руках', hintCard: null, kitchen: { ...quiet, newsYields: true } }))).toEqual(['order-message']);
  // The board's chooser is a panel.
  const prep = { offer: { dishes: ['salad'], dishId: 'salad', portions: 1, freePlaces: null, costMinor: 0, lastDay: 2, swapped: [], more: false, seconds: 1, handSeconds: 1, refusal: null }, choose: () => {}, change: () => {}, confirm: () => {}, close: () => {} };
  expect(lines(hud({ rejection: 'Станція зайнята', prep }))).toEqual([]);
});

test('the hint points at the other hero’s portrait before anything in the room', () => {
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { phase: 'service', phaseStartTick: state.tick, activeCharacterId: 'hero-2' });
  state.story.learned = ['intro'];
  const session = createSession(() => {}, { state });
  const kitchen = () => JSON.parse(session.kitchenSnapshot()) as Kitchen;
  expect((JSON.parse(session.hint()) as Hint).characterId).toBe('hero-1');
  expect([kitchen().called, session.hintTarget()]).toEqual(['hero-1', null]);
  const portraits = renderToStaticMarkup(createElement(Hud, { ...hudProps, activeHero: 'hero-2', kitchen: kitchen() }));
  expect(portraits.match(/data-called="true"[^>]*aria-label="Лев,/g)).toHaveLength(1);
  session.selectHero('hero-1');
  expect(kitchen().called).toBeNull();
  expect(session.hintTarget()).not.toBeNull();
});

test('«Викинути» is not offered while Lev is still collecting, where it is always refused', () => {
  const state = awaitEggs(createGameState(1));
  const lev = state.characters[0]!;
  lev.carrying = raw('toast');
  lev.task = { operationId: 'take', targetId: 'dry-shelf', stage: 'walking', mode: 'passive', progress: 0, boostTicks: 0, boosted: 0, dishId: 'toast' };
  const session = createSession(() => {}, { state });
  const kitchen = JSON.parse(session.kitchenSnapshot()) as Kitchen;
  expect(renderToStaticMarkup(createElement(Hud, { ...hudProps, kitchen }))).not.toContain('Викинути');
  session.discardFood('hero-1');
  expect(session.rejection()).toBe('Спершу хай дороблять почате');
});

test('every lesson’s card is short enough for two lines of a phone', () => {
  for (const { id, text, at } of lessons as readonly Lesson[]) {
    for (const words of [text, ...Object.values(at ?? {})]) expect(words.length, id).toBeLessThanOrEqual(50);
  }
  for (const { id, text, short } of explanations as readonly Lesson[]) expect((short ?? text).length, id).toBeLessThanOrEqual(50);
});

test('portrait cues stay short for food, ware, queue and breaks, and the bell calls only the other hero', () => {
  const render = (props: Partial<Parameters<typeof Hud>[0]>) => renderToStaticMarkup(createElement(Hud, { ...hudProps, kitchen: quiet, ...props }));
  const cue = (html: string, hero: string) => {
    const button = html.match(new RegExp(`<button[^>]*aria-label="${hero},[^>]*>.*?</button>`))![0];
    const words = button.match(/<small[^>]*>(?:<span[^>]*>)?([^<]*)/)![1]!;
    expect(words.trim().split(/\s+/).length).toBeLessThanOrEqual(3);
    return { button, words };
  };
  const food = cue(render({ activeHero: 'hero-2', kitchen: { ...quiet, step: 'несе яєчню до плити', stepCue: 'Несе на плиту' } }), 'Лев');
  expect(food.words).toBe('Несе на плиту');
  expect(food.button).toContain('несе яєчню до плити');
  expect(food.button).not.toContain('status-ready');
  const ware = cue(render({ kitchen: { ...quiet, wareHands: [false, true], miraStep: 'Віднеси посуд на стійку' } }), 'Міра');
  expect(ware.words).toBe('Посуд на стійку');
  expect(ware.button).toContain('у руках: посуд');
  const queue = cue(render({ notices: [{ id: 'queue', urgency: 'critical', reason: 'У гостя закінчується терпіння', short: 'Мало терпіння' }] }), 'Міра');
  expect(queue.words).toBe('Мало терпіння');
  expect(queue.button).toContain('status-ready');
  const rest = cue(render({ activeHero: 'hero-2', cook: { left: 0, resting: 5, offer: false, busy: false } }), 'Лев');
  expect(rest.words).toBe('Перерва');
  expect(rest.button).toContain('status-resting');
  const called = cue(render({ switchPrompt: 'hero-2' }), 'Міра');
  expect(called.button).toContain('status-ready');
  expect(cue(render({ switchPrompt: 'hero-1' }), 'Лев').button).not.toContain('status-ready');
});

test('every cue the content can give is a whole phrase of at most three words', () => {
  for (const words of portraitCues()) expect(words.split(' ').length, words).toBeLessThanOrEqual(3);
  // What Lev is told at the counter in a dish's own words has a short form too.
  for (const { words } of allDishes) {
    for (const [now] of Object.values(words ?? {})) expect(Object.keys(CALL_CUES)).toContain(now);
  }
});
