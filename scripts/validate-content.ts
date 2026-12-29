/// <reference types="node" />
import { KEYSTONES, payersOf, skills, type Skill } from '../src/content/skills.ts';
import { items, type Item } from '../src/content/items.ts';
import { decorCategories, decorSpots, floorColours, wallColours } from '../src/content/decor.ts';
import { heroRoles, isShared, RACK_ENTRY_ID } from '../src/content/heroes.ts';
import { BASE_ATMOSPHERE, MAX_ATMOSPHERE, reviewTexts } from '../src/content/reviews.ts';
import { lessons, scenes, type Lesson } from '../src/content/story.ts';
import { ingredients } from '../src/content/ingredients.ts';
import { factors, guestTypes } from '../src/content/guests.ts';
import { allDishes, dishes, masteryStages, tagNames, type Dish } from '../src/content/dishes.ts';
import { variants, type Variant } from '../src/content/variants.ts';
import { staff, type Worker } from '../src/content/staff.ts';
import { inArea, startLayout, type Cell, type Layout, type Size, type ZoneId } from '../src/content/layout.ts';
import { operations, type Operation } from '../src/content/operations.ts';
import { layoutWith, projects, type Project } from '../src/content/projects.ts';
import { createPaths } from '../src/core/paths.ts';
import { heroStartCells } from '../src/core/state.ts';
import { districtEvents, MAX_DEMAND_PERCENT, MIN_DEMAND_PERCENT, QUIET_WEATHER, weathers, type DistrictEvent, type Weather } from '../src/content/district.ts';
import { demandPercent } from '../src/core/district.ts';
import { suppliers, type Supplier } from '../src/content/suppliers.ts';
import { faults } from '../src/content/breakdowns.ts';
import { substitutes, type Substitute } from '../src/content/substitutes.ts';
import { MAX_PERCENT, MIN_PERCENT, modifications, MORE_IS_BETTER, stationStats, temporaryFix, type Modification, type ModStation } from '../src/content/modifications.ts';

function isInside(cell: Cell, area: Cell & Size): boolean {
  return cell.x >= area.x && cell.y >= area.y && cell.x < area.x + area.w && cell.y < area.y + area.h;
}

export function validateLayout(layout: Layout): string[] {
  const errors: string[] = [];
  const grid = { x: 0, y: 0, ...layout.size };
  const ids = new Set<string>();
  const occupied = new Map<string, string>();
  const onFloor = (cell: Cell) => isInside(cell, grid) && (Object.keys(layout.zones) as ZoneId[]).some((zone) => inArea(layout, zone, cell));

  for (const { id, zone, position, footprint, item } of layout.entries) {
    if (item && !items.some(known => known.id === item)) errors.push(`${id}: unknown item ${item}`);
    if (ids.has(id)) errors.push(`${id}: duplicate ID`);
    ids.add(id);

    const last = { x: position.x + footprint.w - 1, y: position.y + footprint.h - 1 };
    const whole = [position.x, position.y, footprint.w, footprint.h].every(Number.isInteger);
    if (!whole || footprint.w < 1 || footprint.h < 1 || ![position, last].every((cell) => inArea(layout, zone, cell) && isInside(cell, grid))) {
      errors.push(`${id}: footprint is out of bounds of the ${zone} zone`);
      continue;
    }

    for (let x = position.x; x <= last.x; x++) {
      for (let y = position.y; y <= last.y; y++) {
        const other = occupied.get(`${x},${y}`);
        if (other !== undefined) errors.push(`${id}: footprint overlaps ${other} at ${x},${y}`);
        else occupied.set(`${x},${y}`, id);
      }
    }
  }

  for (const { kind, x, y } of layout.props) {
    const other = occupied.get(`${x},${y}`);
    if (!onFloor({ x, y })) errors.push(`${kind}: ${x},${y} is off the floor`);
    else if (other !== undefined) errors.push(`${kind}: footprint overlaps ${other} at ${x},${y}`);
    else occupied.set(`${x},${y}`, kind);
  }

  // Anchors are checked after every footprint is placed.
  for (const { id, anchors } of layout.entries) {
    if (anchors.length === 0) errors.push(`${id}: no anchor`);
    for (const anchor of anchors) {
      const at = `${anchor.x},${anchor.y}`;
      if (!Number.isInteger(anchor.x) || !Number.isInteger(anchor.y) || !onFloor(anchor)) {
        errors.push(`${id}: anchor ${at} is off the grid`);
      } else if (occupied.has(at)) {
        errors.push(`${id}: anchor ${at} is on ${occupied.get(at)}`);
      }
    }
  }

  const cells = [layout.guestCells.door, ...layout.guestCells.queue, ...Object.values(layout.guestCells.seats), layout.guestCells.desk, ...layout.guestCells.deskNext];
  // Nobody can be asked to step out of a guest's cell.
  for (const { id, anchors } of layout.entries) for (const { x, y } of anchors) if (cells.some(cell => cell.x === x && cell.y === y)) errors.push(`${id}: anchor ${x},${y} is a guest cell`);
  const free = (cell: Cell) => Number.isInteger(cell.x) && Number.isInteger(cell.y) && onFloor(cell) && !occupied.has(`${cell.x},${cell.y}`);
  const chairs = new Set(Object.values(layout.guestCells.seats).map(({ x, y }) => `${x},${y}`));
  const visited = new Set<string>();
  const todo = free(layout.guestCells.door) ? [layout.guestCells.door] : [];
  for (let i = 0; i < todo.length; i++) {
    const cell = todo[i], key = `${cell.x},${cell.y}`;
    if (visited.has(key)) continue;
    visited.add(key);
    // A chair is reached, never walked across.
    if (chairs.has(key)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { x: cell.x + dx, y: cell.y + dy };
      if (free(next) && !visited.has(`${next.x},${next.y}`)) todo.push(next);
    }
  }
  for (const cell of cells) if (!free(cell) || !visited.has(`${cell.x},${cell.y}`)) errors.push(`guest cell ${cell.x},${cell.y}: blocked or unreachable`);
  for (const id of Object.keys(layout.guestCells.seats)) if (!layout.entries.some(entry => entry.id === id)) errors.push(`${id}: unknown table`);
  return errors;
}

/** Check each approach independently, inside the zone of the person using it. */
export function validateApproaches(layout: Layout): string[] {
  const paths = createPaths(layout);
  const starts: Record<ZoneId, Cell> = { kitchen: heroStartCells['hero-1'], dining: heroStartCells['hero-2'] };
  const errors: string[] = [];
  for (const entry of layout.entries) {
    for (const anchor of entry.anchors) {
      const zone = isShared(entry.id)
        ? (['kitchen', 'dining'] as const).find(side => inArea(layout, side, anchor))
        : entry.zone;
      if (!zone || !paths.findPath(starts[zone], anchor, zone)) {
        errors.push(`${entry.id}: approach ${anchor.x},${anchor.y} unreachable in ${zone ?? 'either zone'}`);
      }
    }
  }
  return errors;
}

function overlap(a: Cell & Size, b: Cell & Size): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Every combination of the projects, each in catalog order. */
function combinations(list: readonly Project[]): Project[][] {
  return list.reduce<Project[][]>((sets, project) => [...sets, ...sets.map(set => [...set, project])], [[]]).slice(1);
}

/** What any finished projects must keep (TR §3.3 «T27 rooms»). */
export function validateProjects(list: readonly Project[]): string[] {
  const errors: string[] = [];
  if (new Set(list.map(project => project.id)).size !== list.length) errors.push('duplicate project');
  for (const project of list) {
    const { id, priceMinor, days, shiftCutPercent, upkeepMinor, adds } = project;
    if (![priceMinor, days, shiftCutPercent, upkeepMinor].every(Number.isSafeInteger) || priceMinor < 1 || days < 1 || shiftCutPercent < 0 || shiftCutPercent >= 100 || upkeepMinor < 0) errors.push(`${id}: invalid price or time`);
    const { floor, entries, seats } = adds;
    const overlaps = Object.values(startLayout.zones).some(zone => overlap(floor, zone));
    if (floor.zone === 'terrace') {
      // A wall of the hall is where one leaves it for the terrace.
      const hall = startLayout.zones.dining;
      const beside = overlap({ ...floor, x: floor.x - 1 }, hall) || overlap({ ...floor, x: floor.x + 1 }, hall) || overlap({ ...floor, y: floor.y - 1 }, hall) || overlap({ ...floor, y: floor.y + 1 }, hall);
      if (overlaps || floor.x < 0 || floor.y < 0 || !beside) errors.push(`${id}: the terrace must lie beside the hall, outside it`);
    } else {
      const old = startLayout.zones[floor.zone];
      const grown = layoutWith([project]).zones[floor.zone];
      if (overlaps || floor.x < 0 || floor.y < 0 || grown.w * grown.h !== old.w * old.h + floor.w * floor.h) errors.push(`${id}: floor must extend the ${floor.zone} zone to a larger rectangle`);
    }
    for (const weather of project.closedIn ?? []) if (!weathers.some(({ id }) => id === weather)) errors.push(`${id}: unknown weather ${weather}`);
    // Nothing new stands on the old floor. A chair may: a project opens in the morning, with everybody on their start cells.
    for (const { id: entryId, position, footprint } of entries) {
      const last = { x: position.x + footprint.w - 1, y: position.y + footprint.h - 1 };
      if (![position, last].every(cell => isInside(cell, floor))) errors.push(`${id}: ${entryId} does not stand on the new floor`);
    }
    for (const seat of Object.keys(seats)) if (!entries.some(entry => entry.id === seat)) errors.push(`${id}: seat ${seat} has no new table`);
  }

  for (const set of combinations(list)) {
    const name = set.map(project => project.id).join('+');
    const layout = layoutWith(set);
    const found = [...validateLayout(layout), ...validateApproaches(layout)];
    const terraces = set.filter(project => project.adds.floor.zone === 'terrace');
    // A layout holds one terrace, and no other floor may run into it.
    if (terraces.length > 1) found.push('two terraces');
    for (const { adds } of terraces) if (set.some(other => other.adds.floor.zone !== 'terrace' && overlap(adds.floor, other.adds.floor))) found.push('the terrace lies on new floor');
    // The bounding rectangle must describe exactly the floor that was actually built.
    // Individually valid extensions can overlap or leave an unbuilt corner together.
    for (const zoneId of Object.keys(startLayout.zones) as (keyof typeof startLayout.zones)[]) {
      const pieces = [startLayout.zones[zoneId], ...set.map(project => project.adds.floor).filter(floor => floor.zone === zoneId)];
      const zone = layout.zones[zoneId];
      for (let y = zone.y; y < zone.y + zone.h; y++) {
        for (let x = zone.x; x < zone.x + zone.w; x++) {
          const count = pieces.filter(piece => isInside({ x, y }, piece)).length;
          if (count !== 1) found.push(`${zoneId}: floor ${x},${y} is ${count ? 'overlapping' : 'missing'}`);
        }
      }
    }
    const { door, queue, seats, desk, deskNext } = layout.guestCells;
    const guests = [door, ...queue, ...Object.values(seats), desk, ...deskNext];
    if (new Set(guests.map(({ x, y }) => `${x},${y}`)).size !== guests.length) found.push('two guest cells in one place');
    const paths = createPaths(layout);
    // Guests stay in the hall, the hall side of the dirty rack included.
    const hatch = layout.entries.find(entry => entry.id === RACK_ENTRY_ID)!.anchors.find(cell => inArea(layout, 'dining', cell))!;
    for (const cell of [...guests, hatch]) if (!paths.findPath(door, cell, 'dining')) found.push(`guests cannot reach ${cell.x},${cell.y} inside the dining zone`);
    // Each hero walks only their own zone: every new entry is reached from where the zone is entered.
    for (const project of set) {
      for (const entry of project.adds.entries) {
        const from = entry.zone === 'dining' ? door : startLayout.entries.find(({ id }) => id === 'pass')!.anchors[0]!;
        if (!paths.pathToEntry(from, entry.id, entry.zone)) found.push(`${entry.id}: not reached inside the ${entry.zone} zone`);
      }
    }
    errors.push(...found.map(error => `${name}: ${error}`));
  }
  return errors;
}

export function validateDistrict(weatherList: readonly Weather[], eventList: readonly DistrictEvent[]): string[] {
  const errors: string[] = [];
  const news = [...weatherList, ...eventList];
  if (new Set(news.map(({ id }) => id)).size !== news.length) errors.push('district: duplicate ID');
  if (weatherList.find(({ id }) => id === QUIET_WEATHER)?.effects.length !== 0) errors.push(`${QUIET_WEATHER}: the quiet weather must exist and change nothing`);
  if (!eventList.some(({ major }) => major) || !eventList.some(({ major }) => !major)) errors.push('district: needs both major and minor events');
  for (const { id, weight } of weatherList) if (!Number.isInteger(weight) || weight < 1) errors.push(`${id}: weight must be a positive integer`);
  for (const { id, effects } of news) {
    for (const { percent, hours, guest } of effects) {
      if (!Number.isInteger(percent) || percent === 0) errors.push(`${id}: percent must be a whole change`);
      if (hours && !(Number.isInteger(hours.from) && Number.isInteger(hours.to) && hours.from >= 0 && hours.from < hours.to && hours.to <= 24)) errors.push(`${id}: invalid hours`);
      if (guest && !guestTypes.some(type => type.id === guest)) errors.push(`${id}: unknown guest ${guest}`);
    }
  }
  // News that is read in the morning is felt in the shortest shift, 09:00–15:00.
  for (const { id, effects } of eventList) {
    if (!effects.some(({ hours }) => !hours || (hours.from < 15 && hours.to > 9))) errors.push(`${id}: nothing changes during the shift`);
  }
  // Any weather may meet any event.
  const outside = new Set<string>();
  for (const weather of weatherList) {
    for (const event of [null, ...eventList]) {
      for (let hour = 0; hour < 24; hour++) {
        for (const { id: guest } of guestTypes) {
          const percent = demandPercent({ weather, event }, hour * 60, guest);
          if (percent < MIN_DEMAND_PERCENT || percent > MAX_DEMAND_PERCENT) outside.add(`${weather.id}+${event?.id ?? 'quiet'}: demand of ${guest} out of bounds`);
        }
      }
    }
  }
  return [...errors, ...outside];
}

export function validateOperations(list: readonly Operation[], layout: Layout): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const operation of list) {
    const { id, stationIds } = operation;
    if (ids.has(id)) errors.push(`${id}: duplicate ID`);
    ids.add(id);
    if (!stationIds.length) errors.push(`${id}: no station`);
    for (const stationId of stationIds) {
      if (!layout.entries.some((entry) => entry.id === stationId)) errors.push(`${id}: unknown station ${stationId}`);
    }
    for (const field of ['work', 'boostTicks'] as const) {
      if (!Number.isInteger(operation[field]) || operation[field] < 1) errors.push(`${id}: ${field} must be a positive integer`);
    }
    for (const field of ['passiveRate', 'boostRate'] as const) {
      if (!Number.isFinite(operation[field]) || operation[field] < 1) errors.push(`${id}: ${field} must be a finite number of at least 1`);
    }
    // A good stroke never slows the work.
    if (operation.boostRate < operation.passiveRate) errors.push(`${id}: boostRate is below passiveRate`);
  }
  return errors;
}

export function validateDishes(list: readonly Dish[]): string[] {
  const errors: string[] = [];
  // A guest has to be able to order something.
  if (list.length === 0) errors.push('dishes: none');
  const ids = new Set<string>();
  for (const dish of list) {
    const { id } = dish;
    if (ids.has(id)) errors.push(`${id}: duplicate ID`);
    ids.add(id);
    const heats = dish.steps.filter(step => step === 'heat').length;
    for (const field of ['heatingTicks', 'readyTicks', 'overcookingTicks'] as const) {
      if (heats ? !Number.isInteger(dish[field]) || dish[field] < 1 : dish[field] !== 0) errors.push(`${id}: ${field} must be ${heats ? 'a positive integer' : 'zero without heat'}`);
    }
    if (!heats && dish.burns) errors.push(`${id}: burns without heat`);
    if (!Number.isInteger(dish.fromDay) || dish.fromDay < 1) errors.push(`${id}: fromDay must be a positive integer`);
    if (!Number.isInteger(dish.priceMinor) || dish.priceMinor < 1) errors.push(`${id}: priceMinor must be a positive integer`);
    if (!dish.ingredients.length || dish.ingredients.some(id => !ingredients.some(ingredient => ingredient.id === id))) errors.push(`${id}: invalid ingredients`);
    if (!dish.tags.length) errors.push(`${id}: no tag`);
    if (dish.book && !items.some(item => item.id === dish.book)) errors.push(`${id}: unknown book ${dish.book}`);
    // The core takes at most one heat step, chopping only as the start, assembling as the start or
    // right after chopping, and plating as the end.
    const { steps } = dish;
    if (heats > 1 || steps.length < 3 || steps[0] !== 'take' || steps.lastIndexOf('take') !== 0 || steps.at(-1) !== 'plate' || steps.indexOf('plate') !== steps.length - 1
      || steps.lastIndexOf('mix') > 1 || steps.lastIndexOf('chop') > 1 || steps.some((step, i) => step === 'assemble' && i > 1 && steps[i - 1] !== 'chop')) errors.push(`${id}: unsupported steps`);
  }
  return errors;
}

export function validateGuestTypes(list: readonly { id: string; openingWeight: number; weight: number; lateWeight: number; patienceSeconds: number; eatingSeconds: number; budgetMin: number; budgetMax: number; returnChance: number; likes: readonly string[]; factLines: object; weights: Readonly<Record<string, number>> }[]): string[] {
  const errors: string[] = [];
  for (const share of ['openingWeight', 'weight', 'lateWeight'] as const) {
    if (list.reduce((sum, type) => sum + type[share], 0) !== 100) errors.push(`guest ${share}s must total 100`);
  }
  if (new Set(list.map(type => type.id)).size !== list.length) errors.push('duplicate guest type');
  for (const type of list) {
    if (!type.id || ![type.openingWeight, type.weight, type.lateWeight, type.patienceSeconds, type.eatingSeconds, type.budgetMin, type.budgetMax, type.returnChance].every(Number.isInteger) || type.openingWeight < 0 || type.weight < 0 || type.lateWeight < 0 || type.patienceSeconds < 1 || type.eatingSeconds < 1 || type.budgetMin < 0 || type.budgetMax < type.budgetMin || type.returnChance < 0 || type.returnChance > 100) errors.push(`${type.id}: invalid guest type`);
    const weights = Object.values(type.weights);
    if (Object.keys(type.weights).sort().join() !== [...factors].sort().join() || !weights.every(weight => Number.isInteger(weight) && weight >= 0)
      || weights.reduce((sum, weight) => sum + weight, 0) !== 100) errors.push(`${type.id}: review weights must cover every factor and total 100`);
    // The book has a line for each fact that can be seen.
    if (Object.keys(type.factLines).sort().join() !== ['returns', 'leaves', ...type.likes].sort().join()) errors.push(`${type.id}: fact lines must match the facts`);
  }
  return errors;
}

/** Every budget a guest can have buys at least one dish. */
export function validateBudgets(types: readonly { id: string; budgetMin: number }[], list: readonly Dish[]): string[] {
  const cheapest = Math.min(...list.map(dish => dish.priceMinor));
  return types.filter(type => type.budgetMin < cheapest).map(type => `${type.id}: budget below every price`);
}

export function validateItems(list: readonly Item[]): string[] {
  const errors: string[] = [];
  if (new Set(list.map(item => item.id)).size !== list.length) errors.push('duplicate item');
  for (const item of list) {
    if (!item.id || !item.name || !Number.isSafeInteger(item.priceMinor) || item.priceMinor < 1) errors.push(`${item.id}: invalid item`);
    if (item.requires && !skills.some(skill => skill.id === item.requires)) errors.push(`${item.id}: unknown skill ${item.requires}`);
    if (!item.category !== !item.atmosphere) errors.push(`${item.id}: a decoration needs both a category and atmosphere`);
    if (!item.category) continue;
    const category = decorCategories.find(({ id }) => id === item.category);
    if (!category || item.atmosphere! > category.cap) errors.push(`${item.id}: over its category's ceiling`);
    if (!decorSpots[item.id]) errors.push(`${item.id}: no place in the hall`);
  }
  if (decorCategories.reduce((sum, { cap }) => sum + cap, BASE_ATMOSPHERE) > MAX_ATMOSPHERE) errors.push('decor ceilings pass the most atmosphere');
  return errors;
}

export function validateSkills(list: readonly Skill[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>(), places = new Set<string>();
  const letters = { 'hero-1': 'F', 'hero-2': 'D', joint: 'J' };
  for (const skill of list) {
    if (!/^[FDJ]\d{2}$/.test(skill.id) || ids.has(skill.id)) errors.push(`${skill.id}: invalid or duplicate ID`);
    ids.add(skill.id);
    if (!skill.id.startsWith(letters[skill.owner])) errors.push(`${skill.id}: ID does not match its owner`);
    if (!Number.isInteger(skill.costSp) || skill.costSp < 1) errors.push(`${skill.id}: invalid cost`);
    const place = `${skill.position.x},${skill.position.y}`;
    if (places.has(place)) errors.push(`${skill.id}: stands on another node`);
    places.add(place);
    // A joint node grows out of both heroes' branches.
    if (skill.owner === 'joint') {
      const behind = new Set(skill.prerequisites.flatMap(id => list.filter(other => other.id === id).flatMap(payersOf)));
      if (behind.size < 2) errors.push(`${skill.id}: a joint node needs both heroes' branches`);
    }
  }
  const active = new Set<string>(), done = new Set<string>();
  const visit = (id: string) => {
    if (active.has(id)) { errors.push(`${id}: cycle`); return; }
    if (done.has(id)) return;
    const skill = list.find(item => item.id === id);
    if (!skill) { errors.push(`${id}: unknown prerequisite`); return; }
    active.add(id); skill.prerequisites.forEach(visit); active.delete(id); done.add(id);
  };
  list.forEach(skill => visit(skill.id));
  return errors;
}

/** What ships: these nodes and 18 items, and no recipe or ingredient left hanging. */
export const RELEASE_SKILLS = ['F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'F07', 'F08', 'F09', 'F10', 'F11', 'F12', 'F13', 'F14', 'D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10', 'D11', 'D12', 'J01', 'J02', 'J03', 'J04', 'J05'];
export const RELEASE_ITEMS = ['breakfast-book', 'italian-book', 'containers', 'chalkboard', 'auto-stop-list', 'comfy-chairs', 'plant', 'ficus', 'lamp', 'garland', 'family-photos', 'painting', 'record-player', 'sideboard', 'pro-knife', 'dishwasher', 'second-burner', 'e-queue'];

export function validateRelease(skillList: readonly { id: string }[], itemList: readonly { id: string }[], dishList: readonly Dish[]): string[] {
  const errors: string[] = [];
  const same = (name: string, list: readonly { id: string }[], expected: readonly string[]) => {
    if (list.map(entry => entry.id).sort().join() !== [...expected].sort().join()) errors.push(`${name}: expected ${expected.join()}`);
  };
  same('skills', skillList, RELEASE_SKILLS);
  same('items', itemList, RELEASE_ITEMS);
  for (const { id } of ingredients) if (!dishList.some(dish => dish.ingredients.includes(id))) errors.push(`${id}: in no recipe`);
  // What the core and the story name by ID, and what a guest may like.
  for (const id of ['tea', 'toast', 'pancakes']) if (!dishList.some(dish => dish.id === id)) errors.push(`${id}: missing dish`);
  for (const { id, likes } of guestTypes) if (likes.some(tag => !dishList.some(dish => dish.tags.includes(tag)))) errors.push(`${id}: likes a tag no dish has`);
  return errors;
}

const releaseContent = { skills, items, dishes, variants, guestTypes, staff, suppliers };
export interface Content {
  skills: readonly Skill[];
  items: readonly Item[];
  dishes: readonly Dish[];
  variants: readonly Variant[];
  guestTypes: readonly { id: string; openingWeight: number; weight: number; lateWeight: number }[];
  staff: readonly Pick<Worker, 'id' | 'requires' | 'dishes'>[];
  suppliers: readonly Pick<Supplier, 'goods'>[];
}

/**
 * Everything in the content can be had in some run (Roadmap §8): no node, item, recipe, family dish, guest or
 * worker waits for what never comes. Levels have no cap, so SP is never what stops a node.
 */
export function validateReach(content: Content = releaseContent): string[] {
  const errors: string[] = [];
  const learnable = new Set<string>();
  // A node waits for the nodes before it, so go round until a pass adds none.
  for (let added = true; added;) {
    added = false;
    for (const skill of content.skills) {
      // A write-off, a district bulletin and a stable dish come to every run; breaks need the skill that gives them.
      const happens = skill.unlock !== 'breaks' || content.skills.some(other => other.effect === 'break' && learnable.has(other.id));
      if (learnable.has(skill.id) || skill.comingSoon || !happens || !skill.prerequisites.every(id => learnable.has(id))) continue;
      learnable.add(skill.id);
      added = true;
    }
  }
  for (const { id } of content.skills) if (!learnable.has(id)) errors.push(`${id}: cannot be learned`);
  // Each keystone must be reachable without first taking another one.
  for (const id of KEYSTONES) {
    const target = content.skills.find(skill => skill.id === id);
    if (!target) continue;
    const reachable = new Set<string>();
    for (let changed = true; changed;) {
      changed = false;
      for (const skill of content.skills) {
        if ((KEYSTONES as readonly string[]).includes(skill.id) && skill.id !== id) continue;
        const happens = skill.unlock !== 'breaks' || content.skills.some(other => other.effect === 'break' && reachable.has(other.id));
        if (!reachable.has(skill.id) && !skill.comingSoon && happens && skill.prerequisites.every(pre => reachable.has(pre))) {
          reachable.add(skill.id); changed = true;
        }
      }
    }
    if (!reachable.has(id)) errors.push(`${id}: cannot be learned without another keystone`);
  }

  const buyable = new Set(content.items.filter(item => !item.requires || learnable.has(item.requires)).map(item => item.id));
  for (const { id } of content.items) if (!buyable.has(id)) errors.push(`${id}: cannot be bought`);

  const sold = (id: string) => content.suppliers.some(({ goods }) => !goods || goods.some(good => good === id));
  const cookable = new Set(content.dishes.filter(dish => (!dish.book || buyable.has(dish.book)) && dish.ingredients.every(sold)).map(dish => dish.id));
  for (const { id } of content.dishes) if (!cookable.has(id)) errors.push(`${id}: cannot be cooked`);

  const lab = content.skills.some(skill => skill.effect === 'family-lab' && learnable.has(skill.id));
  const variantIds = new Set<string>();
  for (const { id, base, removes, adds, quality, priceMinor } of content.variants) {
    const dish = content.dishes.find(dish => dish.id === base);
    if (variantIds.has(id) || content.dishes.some(dish => dish.id === id)) errors.push(`${id}: duplicate ID`);
    variantIds.add(id);
    if (!dish || !dish.ingredients.includes(removes) || dish.ingredients.includes(adds)) errors.push(`${id}: not a swap of one product in a known dish`);
    else if (!lab || !cookable.has(base) || !sold(adds)) errors.push(`${id}: cannot be tried`);
    if ((quality === 'good') !== (priceMinor !== undefined)) errors.push(`${id}: a good variation and only it has a price`);
  }

  // The regular and the critic have no share: each is one person, who comes by their memory or with the news.
  for (const { id, openingWeight, weight, lateWeight } of content.guestTypes) {
    const invited = ((id === 'oksana' || id === 'taras') && learnable.has('J05')) || id === 'regular' || (id === 'critic' && districtEvents.some(event => event.id === id));
    if (!invited && !(openingWeight || weight || lateWeight)) errors.push(`${id}: never comes`);
  }
  const workers = new Set<string>();
  for (const { id, requires, dishes: known = [] } of content.staff) {
    if (workers.has(id)) errors.push(`${id}: duplicate ID`);
    workers.add(id);
    if (!learnable.has(requires)) errors.push(`${id}: cannot be hired`);
    if (known.some(dish => !cookable.has(dish))) errors.push(`${id}: knows a dish nobody can cook`);
  }
  return errors;
}

/** Substitutions must name distinct known ingredients and have a meaningful cost. */
export function validateSubstitutes(list: readonly Substitute[]): string[] {
  const errors: string[] = [];
  // One swap per ingredient: a portion records only what was replaced.
  const replaced = new Set<string>();
  for (const { ingredient, replacement, loss, note } of list) {
    const key = `${ingredient}:${replacement}`;
    if (replaced.has(ingredient) || ingredient === replacement || !ingredients.some(item => item.id === ingredient) || !ingredients.some(item => item.id === replacement)) errors.push(`${key}: invalid or duplicate substitution`);
    if (!Number.isSafeInteger(loss) || loss < 1 || !note.trim()) errors.push(`${key}: invalid loss or note`);
    replaced.add(ingredient);
  }
  return errors;
}

/** D09: known stations, a price, and a gain and a cost of values the station has, within GDD §9. */
export function validateModifications(list: readonly Modification[], fix: { costPercent: number; holdHours: number } = temporaryFix): string[] {
  const errors: string[] = [];
  if (list.length < 4 || list.length > 6) errors.push('modifications: expected 4 to 6');
  const ids = new Set<string>();
  for (const { id, stations, priceMinor, gain, cost } of list) {
    if (!/^[a-z]+(-[a-z]+)*$/.test(id) || ids.has(id)) errors.push(`${id}: invalid or duplicate ID`);
    ids.add(id);
    if (!Number.isSafeInteger(priceMinor) || priceMinor < 1) errors.push(`${id}: priceMinor must be a positive integer`);
    if (!stations.length) errors.push(`${id}: no station`);
    for (const station of stations) {
      const known = Object.hasOwn(stationStats, station) && (station === 'dishwasher' ? items.some(item => item.id === station) : startLayout.entries.some(entry => entry.id === station));
      if (!known) errors.push(`${id}: unknown station ${station}`);
      else for (const { stat } of [gain, cost]) if (!stationStats[station as ModStation].includes(stat)) errors.push(`${id}: ${station} has no ${stat}`);
    }
    if (gain.stat === cost.stat) errors.push(`${id}: gain and cost change the same value`);
    for (const { stat, percent } of [gain, cost]) {
      if (!Number.isInteger(percent) || percent < MIN_PERCENT || percent > MAX_PERCENT) errors.push(`${id}: ${stat} is out of limits`);
    }
    const better = ({ stat, percent }: Modification['gain']) => (MORE_IS_BETTER.includes(stat) ? percent - 100 : 100 - percent);
    if (!(better(gain) > 0)) errors.push(`${id}: the gain is no gain`);
    if (!(better(cost) < 0)) errors.push(`${id}: the cost is no cost`);
  }
  if (!Number.isInteger(fix.costPercent) || fix.costPercent < 1 || fix.costPercent >= 100 || !Number.isInteger(fix.holdHours) || fix.holdHours < 1) errors.push('temporary fix: invalid cost or time');
  return errors;
}

/** Every text of the content that the player reads, by what it belongs to. */
export function contentTexts(layout: Layout = startLayout, heroes: Readonly<Record<string, { name: string; genitive: string; accusative: string }>> = heroRoles): [owner: string, text: string | undefined][] {
  return [
    ...layout.entries.map(({ id, name }): [string, string] => [id, name]),
    ...projects.flatMap(({ id, name, about, adds }): [string, string][] => [[id, name], [id, about], ...adds.entries.map((entry): [string, string] => [entry.id, entry.name])]),
    ...Object.entries(heroes).flatMap(([id, { name, genitive, accusative }]): [string, string][] => [[id, name], [id, genitive], [id, accusative]]),
    ...[...decorCategories, ...floorColours, ...wallColours].map(({ id, name }): [string, string] => [id, name]),
    ...[...items, ...ingredients, ...dishes, ...skills].map(({ id, name }): [string, string] => [id, name]),
    ...dishes.flatMap(({ id, accusative }): [string, string][] => accusative === undefined ? [] : [[id, accusative]]),
    ...operations.flatMap(({ id, name, verb, prompt }): [string, string][] => [[id, name], [id, verb], [id, prompt]]),
    ...(lessons as readonly Lesson[]).flatMap(({ id, title, text, at }): [string, string][] => [title, text, ...Object.values(at ?? {})].map(value => [id, value])),
    ...scenes.flatMap(({ id, lines }) => lines.map(({ text }): [string, string] => [id, text])),
    ...guestTypes.flatMap(({ id, name, line, factLines }): [string, string][] => [name, line, ...Object.values(factLines)].map(value => [id, value])),
    ...Object.values(tagNames).map((value): [string, string] => ['tags', value]),
    ...[...weathers, ...districtEvents].flatMap(({ id, headline, forecast }): [string, string][] => [[id, headline], [id, forecast]]),
    ...suppliers.flatMap(({ id, name, about }): [string, string][] => [[id, name], [id, about]]),
    ...faults.flatMap(({ id, headline, forecast, standIn, slowText }): [string, string][] =>
      [headline, forecast, standIn?.text, slowText].flatMap((text): [string, string][] => text === undefined ? [] : [[id, text]])),
    ...substitutes.map(({ ingredient, note }): [string, string] => [ingredient, note]),
    ...modifications.flatMap(({ id, name, gain, cost }): [string, string][] => [name, gain.text, cost.text].map(value => [id, value])),
    ...masteryStages.map(({ name }): [string, string] => ['mastery', name]),
    ...Object.entries(reviewTexts).flatMap(([id, { name, good, bad }]): [string, string][] => [[id, name], [id, good], [id, bad]]),
  ];
}

/** The game speaks Ukrainian only (GDD §2 LOCK): each text has Cyrillic letters and no Latin ones. */
export function validateNames(texts: readonly (readonly [owner: string, text: string | undefined])[]): string[] {
  return texts.filter(([, text]) => !text || !/\p{Script=Cyrillic}/u.test(text) || /\p{Script=Latin}/u.test(text))
    .map(([owner, text]) => `${owner}: not a Ukrainian name or text: ${text ?? 'missing'}`);
}

if (import.meta.main) {
  const ingredientErrors = new Set(ingredients.map(item => item.id)).size !== ingredients.length || ingredients.some(item => !Number.isSafeInteger(item.unitCostMinor) || item.unitCostMinor < 0
    || (item.shelfDays !== null && (!Number.isInteger(item.shelfDays) || item.shelfDays < 1))) ? ['invalid ingredients'] : [];
  const errors = [...validateSkills(skills), ...validateSubstitutes(substitutes), ...validateNames(contentTexts()), ...validateItems(items), ...ingredientErrors, ...validateLayout(startLayout), ...validateApproaches(startLayout), ...validateProjects(projects), ...validateDistrict(weathers, districtEvents), ...validateOperations(operations, layoutWith(projects)), ...validateDishes(allDishes), ...validateReach(), ...validateGuestTypes(guestTypes), ...validateBudgets(guestTypes, dishes), ...validateRelease(skills, items, dishes), ...validateModifications(modifications)];
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`Content is valid: ${startLayout.entries.length} layout entries, operations: ${operations.length}, dishes: ${dishes.length}, lab variations: ${variants.length}, guests: ${guestTypes.length}, items: ${items.length}, skills: ${skills.length}, projects: ${projects.length}, weathers: ${weathers.length}, district events: ${districtEvents.length}, modifications: ${modifications.length}.`);
  }
}
