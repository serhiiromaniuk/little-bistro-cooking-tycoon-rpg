import { createGameState, type GameState } from '../../src/core/state';
import { view, unproject } from '../../src/scene/iso';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { awaitEggs } from '../unit/waiting';
import { expect, seedSave, test } from './fixtures';
import type { Cell } from '../../src/content/layout';

/** Screen-horizontal units of one cell's width: what turns a drawn body's width into floor. */
const CELL = view.tileW / Math.SQRT2;
const line = (from: Cell, to: Cell) => Array.from({ length: Math.abs(to.x - from.x + to.y - from.y) }, (_, i) =>
  ({ x: from.x + Math.sign(to.x - from.x) * (i + 1), y: from.y + Math.sign(to.y - from.y) * (i + 1) }));

const door = { x: 10, y: 3 };

/** Mira and a leaving couple on one line, walking towards each other. */
function meeting(mira: Cell, couple: Cell): GameState {
  const state = awaitEggs(createGameState(1));
  Object.assign(state, { tick: 100, phase: 'service', phaseStartTick: 100, orders: [] });
  Object.assign(state.guests[0]!, { type: 'couple', budgetMinor: 10000, phase: 'leaving', quality: 80, tableId: null, cell: couple, path: line(couple, door), stepTicks: 0 });
  Object.assign(state.characters[1]!, { cell: mira, walk: { targetId: null, path: line(mira, couple), stepTicks: 0 } });
  return state;
}

/** A leaving guest always ends at the door, (10,3): one line runs into it along x, the other along y. */
for (const [name, mira, couple] of [
  ['the x line', { x: 10, y: 3 }, { x: 6, y: 3 }],
  ['the y line', { x: 10, y: 5 }, { x: 10, y: 0 }],
] as const) {
  test(`a couple and Mira pass side by side on ${name}`, async ({ page }) => {
    const state = meeting(mira, couple);
    expect(readSnapshot(createSnapshot(state, 1))).toMatchObject({ ok: true });
    await page.goto('/?renderer=canvas');
    await seedSave(page, state);
    await page.reload();
    await page.getByRole('button', { name: 'Продовжити', exact: true }).tap();
    await expect.poll(() => page.evaluate(id => window.__bistro?.spritePosition?.(id) ?? null, state.guests[0]!.id)).not.toBeNull();
    // Every animation frame of the walk, from before they meet until the couple has arrived.
    const watching = page.evaluate(id => new Promise<{ a: Cell; b: Cell }[]>(resolve => {
      const seen: { a: Cell; b: Cell }[] = [];
      const look = () => {
        const a = window.__bistro!.spritePosition!('hero-2'), b = window.__bistro!.spritePosition!(id);
        if (!b) return resolve(seen);
        seen.push({ a: a!, b });
        requestAnimationFrame(look);
      };
      look();
    }), state.guests[0]!.id);
    await page.getByRole('dialog', { name: 'Пауза' }).getByRole('button', { name: 'Продовжити' }).tap();
    const floor = (await watching).map(({ a, b }) => ({ a: unproject(a, view), b: unproject(b, view) }));
    // Half of each drawn body: the side the two boxes need between their middles.
    const need = await page.evaluate(() => (window.__bistro!.bodyWidth!('mira') + window.__bistro!.bodyWidth!('standing-couple-front')) / 2) / CELL;
    const [along, across] = mira.y === couple.y ? ['x', 'y'] as const : ['y', 'x'] as const;
    const beside = floor.filter(({ a, b }) => Math.abs(a[along] - b[along]) < need);
    // A busy machine draws few frames; the walk still has to be seen abreast.
    expect(beside.length).toBeGreaterThan(0);
    for (const { a, b } of beside) expect(Math.abs(a[across] - b[across])).toBeGreaterThanOrEqual(need);
    // They crossed, and both started on the line.
    expect(Math.sign(floor[0]!.a[along] - floor[0]!.b[along])).not.toBe(Math.sign(floor.at(-1)!.a[along] - floor.at(-1)!.b[along]));
    expect(floor[0]!.a[across]).toBeCloseTo(mira[across]);
    expect(floor[0]!.b[across]).toBeCloseTo(couple[across]);
  });
}
