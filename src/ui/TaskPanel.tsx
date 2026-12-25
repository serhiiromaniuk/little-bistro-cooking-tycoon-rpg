/** Hand work at a station. It is shown only while a task is manual (TR §3.3, T11). */
export type ManualTask = { progress: number; stroke: () => void; letWork: () => void; cancel: () => void };

export function TaskPanel({ progress, stroke, letWork, cancel }: ManualTask) {
  const percent = Math.floor(progress * 100);
  return <section className="task-panel" aria-label="Нарізання">
    <div className="task-progress" role="progressbar" aria-label="Порція" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div>
    <button type="button" className="task-pad" onClick={stroke}>Торкайся, щоб різати</button>
    <div className="task-actions"><button type="button" onClick={letWork}>Хай робить сам</button><button type="button" onClick={cancel}>Скасувати</button></div>
  </section>;
}
