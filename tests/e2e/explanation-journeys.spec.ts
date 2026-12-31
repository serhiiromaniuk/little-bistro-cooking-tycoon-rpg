import { expect, seedSave, test } from './fixtures';
import { faults } from './access-audit';
import { fullNight } from './late-game-fixture';
import { awaitEggs } from '../unit/waiting';
import { strips } from '../../src/content/comics';
import { explanations, lessons, scenes, type ExplanationId } from '../../src/content/story';
import { step } from '../../src/core/clock';
import { TICKS_PER_GAME_HOUR as HOUR } from '../../src/core/shift';
import { dispatch, type Command } from '../../src/core/commands';
import { ingredients } from '../../src/content/ingredients';
import { guestTypes } from '../../src/content/guests';
import { projects } from '../../src/content/projects';
import { skills } from '../../src/content/skills';
import { districtOf } from '../../src/core/district';
import { fullPatience } from '../../src/core/guests';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import { explanationOf, hintOf } from '../../src/core/story';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const pause = createPauseController();
const everyNote = [...strips, ...lessons, ...explanations, ...scenes].map(({ id }) => id);

function shift(seed = 1): GameState {
  const state = createGameState(seed);
  dispatch(state, pause, { type: 'OPEN_BISTRO' });
  return state;
}

function night(change: (state: GameState) => void = () => {}): GameState {
  const state = fullNight();
  change(state);
  return state;
}

/** Plays a shift by its own hints until the condition holds. */
function play(state: GameState, done: (state: GameState) => boolean): GameState {
  for (let tick = 0; !done(state); tick += 1) {
    if (tick > 4000) throw Error('it never happened');
    state.story.learned = [];
    state.story.hints = true;
    const hint = state.characters.some(hero => hero.walk || hero.task) ? null : hintOf(state);
    if (hint) {
      const { characterId, targetId, operationId } = hint;
      const command = operationId ? { type: 'ASSIGN_TASK', characterId, operationId, targetId }
        : targetId ? { type: 'WALK', characterId, targetId } : { type: 'DISCARD_FOOD', characterId };
      dispatch(state, pause, command as Command);
    }
    step(state, pause);
  }
  return state;
}

/** A service shift of the late game, which has every skill, item and worker. */
function late(change: (state: GameState) => void = () => {}): GameState {
  const state = night(s => { s.story.hints = false; });
  dispatch(state, pause, { type: 'START_NEXT_DAY' });
  dispatch(state, pause, { type: 'OPEN_BISTRO' });
  // The late fixture's shelves are nearly bare.
  state.batches = ingredients.map(({ id, shelfDays }) => ({ id: `stock-${id}`, ingredientId: id, count: 20, unitCostMinor: 900, expiresDay: shelfDays === null ? null : state.day + shelfDays }));
  change(state);
  return state;
}

/** Gives back a skill and all that stands on it. */
function without(state: GameState, id: string): void {
  state.skills = state.skills.filter(owned => owned !== id);
  for (const skill of skills) if (state.skills.includes(skill.id) && skill.prerequisites.includes(id)) without(state, skill.id);
}

/** Every card but patience, which `explanation-access.spec.ts` covers, at the screen that first shows it. */
const journeys: Record<Exclude<ExplanationId, 'patience'>, () => GameState> = {
  stacking: () => shift(),
  'passive-work': () => {
    const state = play(shift(), ({ characters }) => characters[0]!.task?.stage === 'working' && characters[0]!.task.operationId !== 'take');
    state.characters[0]!.task!.mode = 'passive';
    state.activeCharacterId = 'hero-2';
    return state;
  },
  prices: () => night(),
  rating: () => night(),
  board: () => {
    const state = createGameState(1);
    state.items = ['chalkboard'];
    return state;
  },
  expired: () => {
    const state = createGameState(1);
    state.day = 2;
    state.tally.wasted.expired = 900;
    return state;
  },
  'write-off': () => {
    const state = createGameState(1);
    Object.assign(state, { phase: 'night', wroteOff: true });
    return state;
  },
  'prep-skill': () => night(state => { state.items = state.items.filter(id => id !== 'containers'); state.preps = []; state.assistantPrep = null; }),
  containers: () => night(),
  freelancer: () => {
    const state = shift();
    state.arrivals[0]!.type = 'freelancer';
    return play(state, ({ guests }) => guests[0]?.phase === 'eating');
  },
  critic: () => {
    const state = createGameState(1);
    while (districtOf(state.seed, state.day).event?.id !== 'critic') state.day += 1;
    return state;
  },
  regular: () => late(state => {
    state.arrivals = [];
    awaitEggs(state);
    state.orders = [];
    Object.assign(state.guests[0]!, { type: 'regular', phase: 'ordering', sinceTick: 0, budgetMinor: guestTypes.find(({ id }) => id === 'regular')!.budgetMin, patience: fullPatience('regular', state.day) });
  }),
  'machine-burner': () => night(state => { state.items.push('second-burner'); }),
  'machine-dishwasher': () => night(),
  'machine-queue': () => night(state => { state.items.push('e-queue'); }),
  'queued-job': () => {
    const state = play(late(s => { s.staff = []; }), ({ characters }) => characters[1]!.task !== null);
    return state;
  },
  'delay-warning': () => late(state => { state.arrivals = []; awaitEggs(state); }),
  'early-close': () => late(),
  'shift-length': () => night(),
  'late-shift': () => night(state => { state.shiftHours = 13; }),
  break: () => late(),
  spent: () => late(state => { state.shiftHours = 15; state.tick = state.phaseStartTick + 10 * HOUR; }),
  helper: () => late(),
  'pass-order': () => play(shift(), ({ pass }) => pass.length > 0),
  'cook-queue': () => {
    const state = play(late(s => { s.staff = []; }), ({ characters }) => characters[0]!.task !== null);
    state.activeCharacterId = 'hero-2';
    return state;
  },
  cook: () => late(),
  works: () => {
    const state = createGameState(1);
    const cashMinor = Math.max(...projects.map(({ priceMinor }) => priceMinor));
    Object.assign(state, { phase: 'night', cashMinor });
    state.ledger.openingMinor = cashMinor;
    return state;
  },
};

function prepare(id: ExplanationId, build: () => GameState): GameState {
  const state = build();
  state.story.hints = true;
  state.story.learned = everyNote.filter(note => note !== id);
  expect(explanationOf(state), id).toBe(id);
  const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
  expect(read.ok ? 'ok' : read.reason, id).toBe('ok');
  return state;
}

for (const [width, height] of [[667, 320], [844, 390], [915, 412], [926, 428]] as const) {
  for (const large of [false, true]) {
    test(`every other explanation at ${width}×${height}, large text ${large}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height });
      await page.addInitScript(largeText => {
        Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true });
        localStorage.setItem('little-bistro-graphics', JSON.stringify({ largeText, motion: 'reduce' }));
      }, large);
      for (const [id, build] of Object.entries(journeys) as [ExplanationId, () => GameState][]) {
        await test.step(id, async () => {
          const state = prepare(id, build);
          await page.goto('/?renderer=canvas');
          await seedSave(page, state);
          await page.reload();
          await page.addStyleTag({ content: '.game-screen { --safe-top: 20px !important; --safe-right: 20px !important; --safe-bottom: 20px !important; --safe-left: 20px !important } .dev-panel { display: none } /* Hidden, the harness panel would still take room from the top line, as it never does for a player. */ .hud .hud-top > .toasts { margin-right: 0 !important }' });
          await page.getByRole('button', { name: 'Продовжити', exact: true }).click();
          const card = page.locator(`[data-lesson="${id}"]`), resume = page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' });
          await resume.click();
          const note = page.locator('.fullscreen-note button');
          if (await note.isVisible()) await note.click();
          await expect.soft(card, id).toBeVisible();
          if (!await card.isVisible()) return;
          expect.soft(await faults(card), id).toEqual([]);
          const overlaps = await card.evaluate(element => {
            const a = element.getBoundingClientRect();
            return [...document.querySelectorAll('button')].filter(button => !element.contains(button) && button.checkVisibility() && (() => {
              const b = button.getBoundingClientRect();
              return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            })()).map(button => button.getAttribute('aria-label') || button.textContent);
          });
          if (state.phase !== 'night') expect.soft(overlaps, id).toEqual([]);
          if (width === 844 || id === 'rating') await page.screenshot({ path: test.info().outputPath(`${id}.png`) });
          await card.getByRole('button', { name: 'Зрозуміло' }).focus();
          await page.keyboard.press('Enter');
          await expect(card).toHaveCount(0);
          // The keyboard goes back to where it can go on: the open night section or the chosen hero.
          await expect.soft(page.locator(state.phase === 'night' ? '.night-tabs button[aria-pressed="true"]' : '.hud .hero button[aria-pressed="true"]'), id).toBeFocused();
          if (state.phase !== 'night') {
            await page.getByRole('button', { name: 'Пауза' }).click();
            await expect.soft(page.getByRole('dialog', { name: 'Пауза' }).getByText(`${explanations.find(e => e.id === id)!.title}.`, { exact: true }).last(), id).toBeAttached();
          }
        });
      }
    });
  }
}

