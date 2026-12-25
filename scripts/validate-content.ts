/// <reference types="node" />
import { dishes, type Dish } from '../src/content/dishes.ts';
import { startLayout, type Cell, type Layout, type Size } from '../src/content/layout.ts';
import { operations, type Operation } from '../src/content/operations.ts';

function isInside(cell: Cell, area: Cell & Size): boolean {
  return cell.x >= area.x && cell.y >= area.y && cell.x < area.x + area.w && cell.y < area.y + area.h;
}

export function validateLayout(layout: Layout): string[] {
  const errors: string[] = [];
  const grid = { x: 0, y: 0, ...layout.size };
  const ids = new Set<string>();
  const occupied = new Map<string, string>();

  for (const { id, zone, position, footprint } of layout.entries) {
    if (ids.has(id)) errors.push(`${id}: duplicate ID`);
    ids.add(id);

    const area = layout.zones[zone];
    const last = { x: position.x + footprint.w - 1, y: position.y + footprint.h - 1 };
    const whole = [position.x, position.y, footprint.w, footprint.h].every(Number.isInteger);
    if (!whole || footprint.w < 1 || footprint.h < 1 || ![position, last].every((cell) => isInside(cell, area) && isInside(cell, grid))) {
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

  // Anchors are checked after every footprint is placed.
  for (const { id, anchors } of layout.entries) {
    if (anchors.length === 0) errors.push(`${id}: no anchor`);
    for (const anchor of anchors) {
      const at = `${anchor.x},${anchor.y}`;
      if (!Number.isInteger(anchor.x) || !Number.isInteger(anchor.y) || !isInside(anchor, grid)) {
        errors.push(`${id}: anchor ${at} is off the grid`);
      } else if (occupied.has(at)) {
        errors.push(`${id}: anchor ${at} is on ${occupied.get(at)}`);
      }
    }
  }

  return errors;
}

export function validateOperations(list: readonly Operation[], layout: Layout): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const operation of list) {
    const { id, stationId } = operation;
    if (ids.has(id)) errors.push(`${id}: duplicate ID`);
    ids.add(id);
    if (!layout.entries.some((entry) => entry.id === stationId)) errors.push(`${id}: unknown station ${stationId}`);
    for (const field of ['work', 'passiveRate', 'boostRate', 'boostTicks'] as const) {
      if (!Number.isInteger(operation[field]) || operation[field] < 1) errors.push(`${id}: ${field} must be a positive integer`);
    }
    // A good stroke never slows the work.
    if (operation.boostRate < operation.passiveRate) errors.push(`${id}: boostRate is below passiveRate`);
  }
  return errors;
}

export function validateDishes(list: readonly Dish[]): string[] {
  const errors: string[] = [];
  // The stove takes the first dish, so there has to be one.
  if (list.length === 0) errors.push('dishes: none');
  const ids = new Set<string>();
  for (const dish of list) {
    const { id } = dish;
    if (ids.has(id)) errors.push(`${id}: duplicate ID`);
    ids.add(id);
    for (const field of ['heatingTicks', 'readyTicks', 'overcookingTicks'] as const) {
      if (!Number.isInteger(dish[field]) || dish[field] < 1) errors.push(`${id}: ${field} must be a positive integer`);
    }
  }
  return errors;
}

if (import.meta.main) {
  const errors = [...validateLayout(startLayout), ...validateOperations(operations, startLayout), ...validateDishes(dishes)];
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`Content is valid: ${startLayout.entries.length} layout entries, operations: ${operations.length}, dishes: ${dishes.length}.`);
  }
}
