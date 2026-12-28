import { useEffect, useRef } from 'react';
import { useDishOf } from './familyBook';
import { findOperation } from '../content/operations';
import { createStroke } from './stroke';

/** Hand work at a station. It is shown only while a task is manual (TR §3.3, T11). */
export type ManualTask = { operationId: string; dishId: string | null; plating?: boolean; progress: number; swipePx: number; stroke: () => void; letWork: () => void; cancel: () => void; dishwasher?: () => void };

export function TaskPanel({ operationId, dishId, plating, progress, swipePx, stroke, letWork, cancel, dishwasher, paused }: ManualTask & { paused: boolean }) {
  const gesture = useRef(createStroke());
  const dishOf = useDishOf();
  useEffect(() => {
    const cancelGesture = () => gesture.current.cancel();
    window.addEventListener('blur', cancelGesture);
    window.addEventListener('resize', cancelGesture);
    return () => {
      window.removeEventListener('blur', cancelGesture);
      window.removeEventListener('resize', cancelGesture);
      cancelGesture();
    };
  }, []);
  useEffect(() => { if (paused) gesture.current.cancel(); }, [paused]);
  const percent = Math.floor(progress * 100);
  const operation = findOperation(operationId)!;
  const found = dishId ? dishOf(dishId)! : null;
  const dish = found?.name;
  // The counter's one operation both assembles a dish and puts it on its ware.
  const name = plating ? 'Викладка' : operation.name;
  const prompt = !plating ? operation.prompt : (found?.ware === 'cup' || found?.id === 'soup' || found?.base === 'soup') ? 'Торкайся, щоб налити' : 'Торкайся, щоб викласти';
  return <section className="task-panel" aria-label={name}>
    <div className="task-progress" role="progressbar" aria-label={dish ?? 'Порція'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div>
    <button type="button" className="task-pad"
      onPointerDown={(event) => {
        if (paused || (event.pointerType === 'mouse' && event.button !== 0)) return;
        if (gesture.current.start(event.pointerId, event.clientX, event.clientY)) event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => gesture.current.move(event.pointerId, event.clientX, event.clientY)}
      onPointerUp={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
        if (!paused && gesture.current.end(event.pointerId, event.clientX, event.clientY, inside, swipePx)) stroke();
      }}
      onPointerCancel={(event) => gesture.current.cancel(event.pointerId)}
      onLostPointerCapture={(event) => gesture.current.cancel(event.pointerId)}
      onClick={(event) => { if (event.detail === 0 && !paused) stroke(); }}
    >{prompt}{dish && `: ${dish}`}</button>
    {dishwasher && <button type="button" className="dishwasher-action" disabled={paused} onClick={dishwasher}>Запустити посудомийку</button>}<div className="task-actions"><button type="button" onClick={letWork}>Хай робить сам</button><button type="button" onClick={cancel}>Скасувати</button></div>
  </section>;
}
