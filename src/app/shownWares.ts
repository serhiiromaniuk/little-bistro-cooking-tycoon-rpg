// Where each piece of ware is drawn. The state counts a piece at the sink while it is washed, and on the
// drainer or in the machine until the whole stacking ends; on screen it is in one place at a time.
import type { WareKind } from '../content/dishes';
import type { GameState } from '../core/state';
import { workOf } from '../core/tasks';
import { nextAtSink, WARE_KINDS } from '../core/wares';

export function shownWares(state: GameState) {
  const at = (operationId: string) => [...state.characters, ...state.staff]
    .find(({ task }) => task?.operationId === operationId && task.stage === 'working');
  const washing = at('wash') ? nextAtSink(state) : null;
  const count = (kind: WareKind) => ({
    clean: state.wares[kind].clean, dirty: state.wares[kind].dirty - (washing === kind ? 1 : 0),
    rack: state.rack[kind], drainer: state.drainer[kind],
  });
  const shown = { plate: count('plate'), cup: count('cup') };
  // Stacking takes the pieces one after another, evenly over its time: off the drainer, then out of the machine.
  let held: { id: string; kind: WareKind } | null = null;
  const stacker = at('stack');
  if (stacker) {
    const batch = state.dishwasher?.remaining === 0 ? state.dishwasher : null;
    const pieces = WARE_KINDS.flatMap(kind => [
      ...Array.from({ length: state.drainer[kind] }, () => ({ kind, drained: true })),
      ...Array.from({ length: batch?.[kind] ?? 0 }, () => ({ kind, drained: false })),
    ]);
    const done = Math.floor(stacker.task!.progress / workOf('stack', state.items) * pieces.length);
    pieces.slice(0, done + 1).forEach(({ kind, drained }, i) => {
      if (drained) shown[kind].drainer -= 1;
      if (i < done) shown[kind].clean += 1;
      else held = { id: stacker.id, kind };
    });
  }
  return { ...shown, washing, held: held as { id: string; kind: WareKind } | null };
}
