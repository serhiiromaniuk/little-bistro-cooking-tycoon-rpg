import { describe, expect, it } from 'vitest';
import { shownWares } from '../../src/app/shownWares';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState, WARE_SUPPLY, type GameState } from '../../src/core/state';
import { WARE_KINDS } from '../../src/core/wares';

/** Every piece on the screen, counting a machine's batch until somebody takes it out, though it shows nothing of itself. */
function onScreen(state: GameState) {
  const shown = shownWares(state), loads = [...state.characters, ...state.staff].flatMap(({ load }) => load ?? []);
  const batch = state.dishwasher;
  const stacking = [...state.characters, ...state.staff].some(({ task }) => task?.operationId === 'stack' && task.stage === 'working');
  return Object.fromEntries(WARE_KINDS.map(kind => [kind, shown[kind].clean + shown[kind].dirty + shown[kind].rack + shown[kind].drainer
    + loads.filter(piece => piece === kind).length + Number(shown.washing === kind) + Number(shown.held?.kind === kind)
    // While it is stacked, the pieces still in the machine are those not yet taken out.
    + (batch && !(stacking && batch.remaining === 0) ? batch[kind] : 0)]));
}

function sink(state: GameState) {
  const pause = createPauseController();
  const wash = () => expect(dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-1', operationId: 'wash' }).accepted).toBe(true);
  const run = (done: () => boolean) => {
    for (let i = 0; !done(); i++) {
      if (i > 2000) throw new Error('never done');
      step(state, pause);
    }
  };
  return { pause, wash, run, lev: state.characters[0]! };
}

describe('shownWares', () => {
  it('shows the piece being washed in the basin only, and back in the stack when the washing is left', () => {
    const state = createGameState(0);
    state.wares = { plate: { clean: 4, dirty: 2 }, cup: { clean: 1, dirty: 1 } };
    const { pause, wash, run, lev } = sink(state);
    wash();
    run(() => lev.task?.stage === 'working');
    expect(shownWares(state)).toMatchObject({ washing: 'plate', plate: { dirty: 1 }, cup: { dirty: 1 } });
    expect(onScreen(state)).toEqual(WARE_SUPPLY);
    expect(dispatch(state, pause, { type: 'CANCEL_TASK', characterId: 'hero-1' }).accepted).toBe(true);
    expect(shownWares(state)).toMatchObject({ washing: null, plate: { dirty: 2 } });
    expect(onScreen(state)).toEqual(WARE_SUPPLY);
  });

  it.each([['the drainer', false], ['a clean machine', true]] as const)('stacks one piece after another from %s', (_, machine) => {
    const state = createGameState(0);
    const pieces = { plate: 3, cup: 1 };
    state.wares = { plate: { clean: 3, dirty: 0 }, cup: { clean: 1, dirty: 0 } };
    if (machine) Object.assign(state, { items: ['dishwasher'], dishwasher: { ...pieces, remaining: 0 } });
    else state.drainer = { ...pieces };
    const { wash, run, lev } = sink(state);
    wash();
    run(() => lev.task?.operationId === 'stack' && lev.task.stage === 'working');
    const seen: string[] = [];
    let clean = 4;
    run(() => {
      if (!lev.task) return true;
      const shown = shownWares(state);
      // What is still in the machine shows as its clean load only.
      if (machine) for (const kind of WARE_KINDS) expect(onScreen(state)[kind]).toBeLessThanOrEqual(WARE_SUPPLY[kind]);
      else expect(onScreen(state)).toEqual(WARE_SUPPLY);
      // The stacks only grow, and by what has left the hands.
      expect(shown.plate.clean + shown.cup.clean).toBeGreaterThanOrEqual(clean);
      clean = shown.plate.clean + shown.cup.clean;
      expect(shown.held).toMatchObject({ id: 'hero-1' });
      seen.push(shown.held!.kind);
      return false;
    });
    expect(seen.filter((kind, i) => kind !== seen[i - 1])).toEqual(['plate', 'cup']);
    expect(shownWares(state)).toMatchObject({ held: null, plate: { clean: 6, drainer: 0 }, cup: { clean: 2, drainer: 0 } });
    expect(onScreen(state)).toEqual(WARE_SUPPLY);
  });
});
