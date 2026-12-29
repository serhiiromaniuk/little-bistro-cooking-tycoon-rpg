import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lessons } from '../../src/content/story';
import { contentTexts, validateApproaches, validateBudgets, validateDishes, validateNames, validateGuestTypes, validateLayout, validateOperations } from '../../scripts/validate-content';
import { guestTypes } from '../../src/content/guests';
import { heroRoles } from '../../src/content/heroes';
import { dishes, type Dish } from '../../src/content/dishes';
import { startLayout, type Layout, type LayoutEntry } from '../../src/content/layout';
import { layoutWith, projects } from '../../src/content/projects';
import { operations, type Operation } from '../../src/content/operations';
import { staff } from '../../src/content/staff';
import { cellKey, createPaths } from '../../src/core/paths';
import { heroStartCells } from '../../src/core/state';

function withStove(change: Partial<LayoutEntry>): Layout {
  return { ...startLayout, entries: startLayout.entries.map((entry) => (entry.id === 'stove' ? { ...entry, ...change } : entry)) };
}

it('calls the place of food «Продукти» everywhere, never «комора»', () => {
  expect(startLayout.entries.filter(({ id }) => id === 'fridge' || id === 'dry-shelf').map(({ name }) => name)).toEqual(['Продукти', 'Продукти']);
  expect(lessons.find(({ id }) => id === 'products')!.title).toBe('Продукти');
  const sources = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(file => /\.tsx?$/.test(file));
  expect(sources.filter(file => /комор/i.test(readFileSync(`src/${file}`, 'utf8')))).toEqual([]);
});

describe('start layout', () => {
  it('passes validation', () => {
    expect(validateLayout(startLayout)).toEqual([]);
  });

  it('has the GDD §4 stations in their zones', () => {
    const ids = (zone: string) => startLayout.entries.filter((entry) => entry.zone === zone).map((entry) => entry.id);

    expect(ids('kitchen')).toEqual(['dry-shelf', 'fridge', 'cutting-board', 'stove', 'stove2', 'sink', 'drainer', 'counter', 'tea-corner', 'shelf', 'pass', 'rack']);
    expect(ids('dining')).toEqual(['table-1', 'table-2', 'entrance', 'cash-desk']);
  });

  it.each(['pass', 'rack'])('lets both sides reach the %s', (id) => {
    const { anchors } = startLayout.entries.find((entry) => entry.id === id)!;
    const { kitchen, dining } = startLayout.zones;

    expect(anchors.some((anchor) => anchor.x < kitchen.x + kitchen.w)).toBe(true);
    expect(anchors.some((anchor) => anchor.x >= dining.x)).toBe(true);
  });
});

describe('layout validator', () => {
  it('reaches every approach in each room combination', () => {
    for (const finished of [[], [projects[0]!], [projects[1]!], [...projects]]) {
      expect(validateApproaches(layoutWith(finished))).toEqual([]);
    }
  });

  it('rejects an isolated second approach even when the first remains reachable', () => {
    const layout: Layout = { ...startLayout, entries: [
      ...startLayout.entries.map(entry => entry.id === 'counter' ? { ...entry, anchors: [...entry.anchors, { x: 4, y: 4 }] } : entry),
      { id: 'wall', name: 'Стіна', zone: 'kitchen', position: { x: 3, y: 1 }, footprint: { w: 1, h: 7 }, anchors: [{ x: 2, y: 2 }] },
    ] };
    expect(validateApproaches(layout)).toContain('counter: approach 4,4 unreachable in kitchen');
    expect(validateApproaches(layout)).not.toContain('counter: approach 1,4 unreachable in kitchen');
  });

  it.each<[string, Partial<LayoutEntry>, string]>([
    ['a repeated ID', { id: 'fridge' }, 'fridge: duplicate ID'],
    ['a position off the grid', { position: { x: -1, y: 0 } }, 'out of bounds'],
    ['a position in the other zone', { position: { x: 7, y: 0 } }, 'out of bounds'],
    ['a footprint crossing the edge', { footprint: { w: 1, h: 9 } }, 'out of bounds'],
    ['an empty footprint', { footprint: { w: 0, h: 1 } }, 'out of bounds'],
    ['a fractional position', { position: { x: 3.5, y: 0 } }, 'out of bounds'],
    ['overlapping footprints', { position: { x: 2, y: 0 } }, 'stove: footprint overlaps cutting-board at 2,0'],
    ['a partial overlap', { position: { x: 5, y: 1 }, footprint: { w: 1, h: 2 } }, 'pass: footprint overlaps stove at 5,2'],
    ['no anchor', { anchors: [] }, 'stove: no anchor'],
    ['an anchor off the grid', { anchors: [{ x: 3, y: -1 }] }, 'anchor 3,-1 is off the grid'],
    ['an anchor on another station', { anchors: [{ x: 2, y: 0 }] }, 'anchor 2,0 is on cutting-board'],
    ['an anchor on its own station', { anchors: [{ x: 3, y: 0 }] }, 'anchor 3,0 is on stove'],
  ])('rejects %s', (_rule, change, message) => {
    expect(validateLayout(withStove(change))).toEqual([expect.stringContaining(message)]);
  });
});

describe('props on the floor', () => {
  it.each([[], [projects[0]!], [projects[1]!], [...projects]])('stand on no used cell, room %#', (...finished) => {
    const layout = layoutWith(finished);
    const { door, queue, seats, desk, deskNext, aisle } = layout.guestCells;
    const anchors = layout.entries.flatMap(entry => entry.anchors);
    const starts = [...Object.values(heroStartCells), ...staff.map(({ startCell }) => startCell)];
    const used = new Set([
      ...layout.entries.flatMap(({ position, footprint }) => Array.from({ length: footprint.w * footprint.h },
        (_, i) => ({ x: position.x + i % footprint.w, y: position.y + Math.floor(i / footprint.w) }))),
      ...anchors, ...starts, door, ...queue, ...Object.values(seats), desk, ...deskNext, ...aisle,
    ].map(cellKey));
    const props = layout.props.map(cellKey);
    expect(props.length).toBeGreaterThan(0);
    expect(props.filter(cell => used.has(cell))).toEqual([]);

    // With the floor bare, no shortest way between two places of one room would cross a prop either.
    const bare = createPaths({ ...layout, props: [] }), furnished = createPaths(layout);
    for (const zone of ['kitchen', 'dining'] as const) {
      const places = [...anchors, ...starts].filter(cell => bare.findPath(cell, cell, zone));
      const crossed = places.flatMap(from => places.flatMap(to => bare.findPath(from, to, zone)?.map(cellKey).filter(cell => props.includes(cell)) ?? []));
      expect(crossed).toEqual([]);
    }
    // And nobody can be sent there.
    for (const prop of layout.props) expect(furnished.isFree(prop)).toBe(false);
  });

  it('are refused by the validator on a used cell', () => {
    const on = (x: number, y: number) => validateLayout({ ...startLayout, props: [{ kind: 'sacks', x, y }] });
    expect(on(3, 0)).toEqual(['sacks: footprint overlaps stove at 3,0']);
    expect(on(3, 1)).toContain('stove: anchor 3,1 is on sacks');
  });
});

describe('Ukrainian names', () => {
  it('passes the content', () => {
    expect(validateNames(contentTexts())).toEqual([]);
  });

  it.each(['', 'stove', 'Плита stove', '1'])('refuses a layout entry named "%s"', (name) => {
    expect(validateNames(contentTexts(withStove({ name })))).toEqual([expect.stringContaining('stove: not a Ukrainian name')]);
  });

  it('refuses a hero without a Ukrainian name and a missing name of any content', () => {
    const lev = { ...heroRoles['hero-1'], name: 'Lev' };
    expect(validateNames(contentTexts(startLayout, { ...heroRoles, 'hero-1': lev }))).toEqual([expect.stringContaining('hero-1:')]);
    expect(validateNames([['chalkboard', undefined]])).toEqual(['chalkboard: not a Ukrainian name or text: missing']);
  });
});

describe('operation validator', () => {
  const chop = operations.find(({ id }) => id === 'chop')!;

  it('passes the content', () => {
    expect(validateOperations(operations, layoutWith(projects))).toEqual([]);
  });

  it.each<[string, Partial<Operation>, string]>([
    ['an unknown station', { stationIds: ['piano'] }, 'chop: unknown station piano'],
    ['no work', { work: 0 }, 'chop: work must be a positive integer'],
    ['a non-finite rate', { passiveRate: Infinity }, 'chop: passiveRate must be a finite number of at least 1'],
    ['a negative boost rate', { boostRate: -8, passiveRate: -9 }, 'chop: boostRate must be a finite number of at least 1'],
    ['no boost', { boostTicks: 0 }, 'chop: boostTicks must be a positive integer'],
    ['a stroke that slows work', { boostRate: 2 }, 'chop: boostRate is below passiveRate'],
  ])('rejects %s', (_rule, change, message) => {
    expect(validateOperations([{ ...chop, ...change }], startLayout)).toContain(message);
  });

  it('rejects a repeated ID', () => {
    expect(validateOperations([chop, chop], startLayout)).toEqual(['chop: duplicate ID']);
  });
});

describe('dish validator', () => {
  const eggs = dishes.find(dish => dish.id === 'fried-eggs')!;

  it('passes the content, with the GDD §5 windows of fried eggs', () => {
    expect(validateDishes(dishes)).toEqual([]);
    expect(eggs).toMatchObject({ heatingTicks: 120, readyTicks: 80, overcookingTicks: 80, burns: true });
  });

  it.each<[string, Partial<Dish>, string]>([
    ['no heating', { heatingTicks: 0 }, 'fried-eggs: heatingTicks must be a positive integer'],
    ['a fractional window', { readyTicks: 1.5 }, 'fried-eggs: readyTicks must be a positive integer'],
    ['a negative window', { overcookingTicks: -1 }, 'fried-eggs: overcookingTicks must be a positive integer'],
    ['no price', { priceMinor: 0 }, 'fried-eggs: priceMinor must be a positive integer'],
    ['no tag', { tags: [] }, 'fried-eggs: no tag'],
    ['no plating', { steps: ['heat'] }, 'fried-eggs: unsupported steps'],
    ['assembling after the heat', { steps: ['heat', 'assemble', 'plate'] }, 'fried-eggs: unsupported steps'],
  ])('rejects %s', (_rule, change, message) => {
    expect(validateDishes([{ ...eggs, ...change }])).toEqual([message]);
  });

  it('takes a cold dish without heat windows, and nothing that burns cold', () => {
    const salad = dishes.find(dish => dish.id === 'salad')!;
    expect(validateDishes([{ ...salad, readyTicks: 80 }])).toEqual(['salad: readyTicks must be zero without heat']);
    expect(validateDishes([{ ...salad, burns: true }])).toEqual(['salad: burns without heat']);
  });

  it('rejects a repeated ID and an empty list', () => {
    expect(validateDishes([eggs, eggs])).toEqual(['fried-eggs: duplicate ID']);
    expect(validateDishes([])).toEqual(['dishes: none']);
  });
});


it('validates guest cells and tuning', () => {
  expect(validateGuestTypes(guestTypes)).toEqual([]);
  expect(validateBudgets(guestTypes, dishes)).toEqual([]);
  expect(validateBudgets([{ id: 'pupil', budgetMin: 2999 }], dishes)).toEqual(['pupil: budget below every price']);
  expect(validateGuestTypes([{ ...guestTypes[0], patienceSeconds: 0 }])).not.toEqual([]);
  expect(validateGuestTypes([{ ...guestTypes[0], openingWeight: 100, weight: 100, lateWeight: 100, weights: { ...guestTypes[0].weights, price: 30 } }])).toEqual(['student: review weights must cover every factor and total 100']);
  expect(validateLayout({ ...startLayout, guestCells: { ...startLayout.guestCells, door: { x: 8, y: 2 } } })).toContain('guest cell 8,2: blocked or unreachable');
  const isolated = { ...startLayout, entries: [...startLayout.entries, { id: 'wall', name: 'Стіна', zone: 'dining' as const, position: { x: 7, y: 0 }, footprint: { w: 1, h: 8 }, anchors: [{ x: 6, y: 0 }] }], guestCells: { ...startLayout.guestCells, desk: { x: 6, y: 7 } } };
  expect(validateLayout(isolated)).toContain('guest cell 6,7: blocked or unreachable');
});

it('names the board and worktop consistently in the room', () => {
  expect(startLayout.entries.find(({ id }) => id === 'cutting-board')!.name).toBe('Дошка');
  expect(startLayout.entries.find(({ id }) => id === 'counter')!.name).toBe('Стільниця');
});
