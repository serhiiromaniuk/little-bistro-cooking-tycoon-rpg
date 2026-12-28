import { describe, expect, it } from 'vitest';
import { findWorker } from '../../src/content/staff';
import { advanceWalks } from '../../src/core/movement';
import { orderTickets, passPreview, uncoveredOrders, useTarget } from '../../src/core/orders';
import { hireWorker, advanceStaff, setWorkerJobs, waiterWaits } from '../../src/core/staff';
import { createGameState } from '../../src/core/state';
import { assignTask } from '../../src/core/tasks';
import { step } from '../../src/core/clock';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { waresInUse } from '../../src/core/wares';
import { closeBooks } from '../../src/core/ledger';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs, plated, takeWares } from './waiting';

function setup() {
  const state = createGameState(1);
  state.phase = 'night';
  expect(hireWorker(state, 'waiter-1')).toBe('skill-locked');
  state.skills = ['D03', 'D11'];
  expect(hireWorker(state, 'waiter-1')).toEqual([{ type: 'WORKER_HIRED', workerId: 'waiter-1' }]);
  state.phase = 'service';
  awaitEggs(state);
  state.orders = [];
  state.guests[0]!.phase = 'ordering';
  return state;
}
function arrive(state: ReturnType<typeof setup>) {
  for (let i = 0; i < 100 && state.staff[0]!.walk; i++) { advanceWalks(state); advanceStaff(state); }
}

describe('waiter taking orders', () => {
  it('hires with D11, takes an order without greeting and receives the wage', () => {
    const state = setup();
    advanceStaff(state);
    expect(state.staff[0]!.task).toMatchObject({ operationId: 'order', stage: 'walking' });
    arrive(state);
    expect(state.orders).toHaveLength(1);
    expect(state.guests[0]).toMatchObject({ phase: 'waiting-food', greeted: false });
    expect(findWorker('waiter-1')!.wageMinor).toBe(22000);
    closeBooks(state);
    expect(state.ledger.entries).toContainEqual(expect.objectContaining({ kind: 'wages', amountMinor: 22000, entityId: 'waiter-1' }));
  });
  it('rechecks on arrival when Mira orders first or the guest leaves', () => {
    for (const outcome of ['hero', 'leave'] as const) {
      const state = setup();
      advanceStaff(state);
      if (outcome === 'hero') useTarget(state, state.characters[1]!, 'table-1');
      else { state.guests[0]!.phase = 'leaving'; state.guests[0]!.tableId = null; }
      arrive(state);
      expect(state.orders).toHaveLength(outcome === 'hero' ? 1 : 0);
      expect(state.staff[0]!.task).toBeNull();
    }
  });
  it('resumes the walk after a save', () => {
    let state = setup();
    advanceStaff(state);
    const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    state = read.snapshot.state;
    arrive(state);
    expect(state.orders).toHaveLength(1);
  });
});

describe('waiter delivering food', () => {
  function ready() {
    const state = setup();
    state.guests[0]!.phase = 'waiting-food';
    state.orders = [{ id: state.guests[0]!.id, guestId: state.guests[0]!.id, dishId: 'fried-eggs', priceMinor: 7000 }];
    state.pass = [plated()];
    takeWares(state);
    return state;
  }
  function runUntil(state: ReturnType<typeof setup>, predicate: () => boolean) {
    for (let i = 0; i < 200 && !predicate(); i++) { advanceWalks(state); advanceStaff(state); }
    expect(predicate()).toBe(true);
  }
  it('chooses orders ahead of a ready delivery when configured', () => {
    const state = ready();
    awaitEggs(state);
    state.guests[1]!.phase = 'ordering';
    state.orders.pop();
    state.phase = 'night'; state.skills.push('D12');
    expect(setWorkerJobs(state, 'waiter-1', ['order', 'deliver'])).toMatchObject([{ type: 'JOBS_SET' }]);
    state.phase = 'service';
    advanceStaff(state);
    expect(state.staff[0]!.task?.operationId).toBe('order');
    arrive(state);
    expect(state.staff[0]!.xp).toBe(2);
    expect(state.guests[0]!.phase).toBe('eating');
  });
  it('delivers once, preserving coverage, food accounting and cooking mastery', () => {
    const state = ready();
    runUntil(state, () => !!state.staff[0]!.carrying);
    expect(uncoveredOrders(state)).toHaveLength(0);
    expect(orderTickets(state)[0]!.next).toBe('Подати гостю');
    expect(waresInUse(state).plate).toBe(1);
    runUntil(state, () => state.guests[0]!.phase === 'eating');
    expect(state.mastery['fried-eggs']).toBe(1);
    expect(state.orders[0]!.tipMinor).toBe(2000);
    const saved = createSnapshot(state, 1);
    expect(readSnapshot(saved).ok).toBe(true);
    saved.state.orders[0]!.tipMinor = 2100;
    expect(readSnapshot(saved).ok).toBe(false);
    expect(state.ledger.entries.filter(e => e.kind === 'cogs')).toHaveLength(1);
    expect(waresInUse(state).plate).toBe(1);
  });
  it('rechecks the pass when Mira picks up the food first', () => {
    const state = ready();
    advanceStaff(state);
    useTarget(state, state.characters[1]!, 'pass');
    arrive(state);
    expect(state.staff[0]!.carrying).toBeNull();
    expect(state.characters[1]!.carrying).not.toBeNull();
    expect(state.guests[0]!.phase).toBe('waiting-food');
  });
  it('keeps the dish when Mira serves first or the guest leaves, then returns it to the pass', () => {
    for (const outcome of ['hero', 'leave'] as const) {
      const state = ready();
      runUntil(state, () => !!state.staff[0]!.carrying);
      if (outcome === 'hero') {
        state.characters[1]!.carrying = plated();
        takeWares(state);
        useTarget(state, state.characters[1]!, 'table-1');
      } else {
        state.guests[0]!.phase = 'leaving';
        state.guests[0]!.tableId = null;
        state.orders = [];
      }
      runUntil(state, () => state.pass.length === 1);
      expect(state.staff[0]!.carrying).toBeNull();
      expect(state.ledger.entries.filter(e => e.kind === 'cogs')).toHaveLength(outcome === 'hero' ? 1 : 0);
    }
  });
  it('keeps every save valid while Mira warns the guest he is bringing food to', () => {
    const state = ready();
    state.skills = ['D03', 'D04', 'D11'];
    runUntil(state, () => state.staff[0]!.task?.operationId === 'deliver');
    expect(assignTask(state, state.characters[1]!, 'warn', 'table-1')).toMatchObject([{ type: 'TASK_ASSIGNED' }]);
    expect(state.staff[0]!.task?.targetId).toBe(state.characters[1]!.task?.targetId);
    expect(readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).ok).toBe(true);
  });
  it('starts the queued job when Sofiia serves the guest before Mira can warn them', () => {
    const state = ready(), pause = createPauseController();
    state.skills = ['D03', 'D04', 'D11'];
    state.items.push('chalkboard');
    runUntil(state, () => state.staff[0]!.task?.operationId === 'deliver');
    expect(dispatch(state, pause, { type: 'ASSIGN_TASK', characterId: 'hero-2', operationId: 'warn', targetId: 'table-1' }).accepted).toBe(true);
    expect(dispatch(state, pause, { type: 'QUEUE_TASK', characterId: 'hero-2', operationId: 'board', targetId: 'entrance' }).accepted).toBe(true);
    let servedWhileWarning = false;
    for (let i = 0; i < 200 && state.guests[0]!.phase !== 'eating'; i++) {
      const warning = state.characters[1]!.task?.operationId === 'warn';
      step(state, pause);
      if ((state.guests[0]!.phase as string) === 'eating') servedWhileWarning = warning;
      expect(readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1)))).ok).toBe(true);
    }
    expect(state.guests[0]!.phase).toBe('eating');
    expect(servedWhileWarning).toBe(true);
    expect(state.characters[1]!.task?.operationId).toBe('board');
    expect(state.characters[1]!.queued).toBeUndefined();
  });
  it('resumes both pickup and delivery walks after reload', () => {
    let state = ready();
    advanceStaff(state);
    const reload = () => {
      const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
      expect(read.ok).toBe(true);
      if (!read.ok) throw new Error('snapshot rejected');
      state = read.snapshot.state;
    };
    reload();
    runUntil(state, () => !!state.staff[0]!.carrying && !!state.staff[0]!.walk);
    reload();
    runUntil(state, () => state.guests[0]!.phase === 'eating');
    expect(state.ledger.entries.filter(e => e.kind === 'cogs')).toHaveLength(1);
  });
});

describe('waiter and Mira in one hall', () => {
  /** Guests at tables 1 and 2 waiting for these dishes, the same dishes plated on the pass. */
  function two(dishes = ['fried-eggs', 'fried-eggs'], pass = dishes) {
    const state = setup(), pause = createPauseController();
    state.guests = [];
    awaitEggs(state, 2);
    state.orders.forEach((order, i) => { order.dishId = dishes[i]!; });
    // A cold dish has never been on the heat.
    state.pass = pass.map(dishId => dishId === 'salad' ? { ...plated(100, dishId), doneness: null } : plated(100, dishId));
    takeWares(state);
    // Somebody is due much later, so the shift does not close over the service.
    state.arrivals = [{ id: 'g1-8', tick: 2000, type: 'student', budgetMinor: 7000, returnsDishes: true, patience: 2700 }];
    const [mira, sofiia] = [state.characters[1]!, state.staff[0]!];
    const tick = () => {
      step(state, pause);
      const read = readSnapshot(JSON.parse(JSON.stringify(createSnapshot(state, 1))));
      expect(read.ok && read.snapshot.state).toEqual(state);
    };
    const run = (done: () => boolean) => { for (let i = 0; !done(); i++) { expect(i).toBeLessThan(300); tick(); } };
    const tap = (targetId: string) => expect(dispatch(state, pause, { type: 'WALK', characterId: 'hero-2', targetId }).accepted).toBe(true);
    const tables = () => state.guests.map(guest => guest.phase);
    const sales = () => state.ledger.entries.filter(entry => entry.kind === 'cogs').length;
    return { state, pause, mira, sofiia, tick, run, tap, tables, sales };
  }

  it('hands Sofiia the other table when Mira takes the one she is heading to', () => {
    const { state, mira, sofiia, run, tap, tables, sales } = two();
    // Beside the pass, so Mira takes her dish while Sofiia is still on the way with the first.
    mira.cell = { x: 6, y: 2 };
    run(() => !!sofiia.carrying);
    const hers = sofiia.task!.targetId, other = hers === 'table-1' ? 'table-2' : 'table-1';
    tap('pass');
    run(() => !!mira.carrying);
    tap(hers);
    run(() => sofiia.task?.targetId === other);
    run(() => tables().every(phase => phase === 'eating'));
    expect([sales(), state.pass, mira.carrying, sofiia.carrying]).toEqual([2, [], null, null]);
  });

  it('brings no second dish to the one order Mira has in hand', () => {
    const { state, mira, sofiia, run, tap, tick } = two(['fried-eggs', 'salad'], ['fried-eggs', 'fried-eggs']);
    mira.cell = { x: 6, y: 2 };
    tap('pass');
    for (let i = 0; i < 40; i++) tick();
    expect([sofiia.task, sofiia.carrying, state.pass.length]).toEqual([null, null, 1]);
    tap('table-1');
    run(() => !mira.carrying);
    for (let i = 0; i < 40; i++) tick();
    expect(state.pass).toHaveLength(1);
  });

  it('leaves the pass to Mira who is walking to the only dish', () => {
    const { mira, sofiia, run, tap, tick } = two(['fried-eggs', 'salad'], ['fried-eggs']);
    tick();
    expect(sofiia.task?.operationId).toBe('pickup');
    mira.cell = { x: 8, y: 6 };
    tap('pass');
    tick();
    expect(sofiia.task).toBeNull();
    run(() => !!mira.carrying);
    expect(sofiia.carrying).toBeNull();
  });

  it('takes the family dish and leaves Mira the other', () => {
    const { state, pause, mira, sofiia, tap } = two(['fried-eggs', 'salad']);
    state.familyDish = 'salad';
    mira.cell = { x: 8, y: 6 };
    tap('pass');
    // Stepped without the save check: a saved family dish needs the whole J02 branch bought.
    for (let i = 0; i < 100 && !(sofiia.carrying && mira.carrying); i++) step(state, pause);
    expect([sofiia.carrying!.dishId, mira.carrying!.dishId]).toEqual(['salad', 'fried-eggs']);
    expect(sofiia.task!.targetId).toBe('table-2');
  });

  it('takes from the pass for Mira what Sofiia is not already bringing', () => {
    const { state, mira, sofiia, run, tap } = two(['fried-eggs', 'salad'], ['fried-eggs']);
    run(() => !!sofiia.carrying);
    // A second plate of eggs comes first on the pass, but Sofiia has the only order for them.
    state.pass = [plated(), { ...plated(100, 'salad'), doneness: null }];
    takeWares(state);
    expect(passPreview(state)).toEqual({ place: 1, dishId: 'salad', tableIds: ['table-2'] });
    tap('pass');
    run(() => !!mira.carrying);
    expect(mira.carrying!.dishId).toBe('salad');
  });

  it('gives up a walk at once when the guest it was for leaves', () => {
    for (const errand of ['pickup', 'deliver', 'order'] as const) {
      const { state, pause, sofiia, run, tick } = two(['fried-eggs', 'salad'], errand === 'order' ? [] : ['fried-eggs']);
      if (errand === 'order') { state.orders.shift(); state.guests[0]!.phase = 'ordering'; }
      run(() => sofiia.task?.operationId === errand);
      if (errand === 'order') Object.assign(state.guests[0]!, { phase: 'leaving', tableId: null });
      else expect(dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: state.orders[0]!.id }).accepted).toBe(true);
      tick();
      expect(sofiia.task?.operationId ?? null).toBe(errand === 'deliver' ? 'return' : null);
      run(() => !sofiia.task);
      expect([sofiia.carrying, state.pass.length]).toEqual([null, errand === 'order' ? 0 : 1]);
    }
  });

  it('takes a departed guest’s dish on to the next one waiting for it', () => {
    const { state, pause, sofiia, run, tick, sales } = two(['fried-eggs', 'fried-eggs'], ['fried-eggs']);
    run(() => sofiia.task?.operationId === 'deliver');
    expect(sofiia.task!.targetId).toBe('table-1');
    dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: state.orders[0]!.id });
    tick();
    expect(sofiia.task).toMatchObject({ operationId: 'deliver', targetId: 'table-2' });
    run(() => sales() === 1);
    expect(state.guests.find(guest => guest.tableId === 'table-2')!.phase).toBe('eating');
  });

  it('says why she stands with a dish nobody waits for, until the pass has room', () => {
    const { state, pause, sofiia, run, tap, tick } = two(['fried-eggs', 'salad'], ['fried-eggs']);
    run(() => !!sofiia.carrying);
    dispatch(state, pause, { type: 'REFUSE_ORDER', orderId: state.orders[0]!.id });
    state.pass = [plated(100, 'toast'), plated(100, 'toast'), plated(100, 'toast')];
    state.wares.plate.clean -= 3;
    tick();
    expect([sofiia.task, waiterWaits(state)]).toEqual([null, { name: 'Софія', words: 'чекає: видача заповнена' }]);
    tap('pass');
    run(() => !sofiia.carrying);
    expect([waiterWaits(state), state.pass.length]).toEqual([null, 3]);
  });
});
