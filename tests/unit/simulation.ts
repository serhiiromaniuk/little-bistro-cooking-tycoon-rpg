import { dishes } from '../../src/content/dishes';
import { ingredients } from '../../src/content/ingredients';
import { items } from '../../src/content/items';
import { skills } from '../../src/content/skills';
import { step } from '../../src/core/clock';
import { dispatch, type Command } from '../../src/core/commands';
import { dayReport, todayRecord } from '../../src/core/day';
import { cashDirection } from '../../src/core/ledger';
import { createPauseController } from '../../src/core/pause';
import { createGameState, type GameState } from '../../src/core/state';
import { hintOf } from '../../src/core/story';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';

const isEvening = (state: GameState) => state.phase === 'evening';

/** A deliberately limited player: one hint-based action per interval, passive work, and a nightly budget. */
export function simulate(seed: number, days: number, interval: 5 | 30) {
  const state = createGameState(seed);
  const pause = createPauseController();
  let guests = 0, losses = 0, result = 0, paid = 0;
  const valid = () => {
    const snapshot = readSnapshot(createSnapshot(state, 1, '2026-01-01T00:00:00.000Z'));
    if (!snapshot.ok) throw Error(`Invalid snapshot: seed ${seed}, day ${state.day}, tick ${state.tick}, ${state.phase}: ${snapshot.reason}`);
    const cash = state.ledger.openingMinor + state.ledger.entries.reduce((sum, entry) => sum + cashDirection(entry.kind) * entry.amountMinor, 0);
    if (cash !== state.cashMinor || state.history.length > 30) throw Error(`Invalid books/history on day ${state.day}`);
  };
  const send = (command: Command) => {
    const outcome = dispatch(state, pause, command);
    if (state.phase === 'night' || command.type === 'START_NEXT_DAY') valid();
    return outcome;
  };
  for (let day = 1; day <= days; day++) {
    if (state.day !== day || state.phase !== 'morning') throw Error(`Cannot start day ${day}`);
    for (let ticks = 0; !isEvening(state); ticks++) {
      if (ticks > 8500) throw Error(`Cannot leave day ${day}`);
      if (ticks % interval === 0) {
        // Forget lessons in a read-only view, preserving all actual story state.
        const hint = hintOf({ ...state, story: { ...state.story, learned: [], hints: true } });
        if (hint?.lessonId === 'open') send({ type: 'OPEN_BISTRO' });
        else if (hint?.characterId && hint.targetId) {
          send(hint.operationId
            ? { type: 'ASSIGN_TASK', characterId: hint.characterId, targetId: hint.targetId, operationId: hint.operationId }
            : { type: 'WALK', characterId: hint.characterId, targetId: hint.targetId });
        }
      }
      if (!step(state, pause)) throw Error(`Stopped in ${state.phase} on day ${day}`);
      if (state.tick % 100 === 0) valid();
    }
    valid();
    const report = dayReport(todayRecord(state));
    guests += report.tally.arrived;
    paid += report.tally.paid;
    losses += Object.values(report.tally.lost).reduce((a, b) => a + b, 0);
    result += report.resultMinor;
    if (!send({ type: 'GO_TO_NIGHT' }).accepted) throw Error(`Cannot enter night ${day}`);
    // Restock the current menu up to 12 portions, without spending money that is not there.
    send({ type: 'TAKE_LOAN' });
    send({ type: 'TAKE_SUPPLIES' });
    const needed = new Set(dishes.filter(d => state.menu.includes(d.id)).flatMap(d => d.ingredients));
    for (const ingredient of ingredients.filter(i => needed.has(i.id))) {
      const have = state.batches.reduce((n, b) => n + (b.ingredientId === ingredient.id ? b.count : 0), 0);
      const count = Math.min(Math.max(0, 12 - have), Math.floor(state.cashMinor / ingredient.unitCostMinor));
      if (count) send({ type: 'BUY_STOCK', lines: [{ ingredientId: ingredient.id, count }] });
    }
    for (const skill of skills) if (!state.skills.includes(skill.id) && skill.prerequisites.every(id => state.skills.includes(id)) && state.growth[skill.owner].sp >= skill.costSp) send({ type: 'ALLOCATE_SKILL', skillId: skill.id });
    for (const id of ['comfy-chairs', 'second-burner', 'chalkboard', 'dishwasher']) {
      const item = items.find(i => i.id === id)!;
      if (!state.items.includes(id) && state.cashMinor >= item.priceMinor + 30000 && (!item.requires || state.skills.includes(item.requires))) send({ type: 'BUY_ITEM', itemId: id });
    }
    if (!send({ type: 'START_NEXT_DAY' }).accepted) throw Error(`Cannot leave night ${day}`);
  }
  return { seed, days, guests, paid, losses, result: result / 100, till: state.cashMinor / 100, skills: state.skills.join(','), items: state.items.join(',') };
}
