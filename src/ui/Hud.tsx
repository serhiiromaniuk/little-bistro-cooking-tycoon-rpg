import { aggregateNotices, type Notice } from './notices';
import { TaskPanel, type ManualTask } from './TaskPanel';

export function Hud({ paused = false, minute, pause, selectHero, activeHero, toggleOverview, overview, switchPrompt, walking, status = '', rejection = null, message = null, notices = [], task = null }: { paused?: boolean; minute: number; pause: () => void; selectHero: (id: string) => void; activeHero: string; toggleOverview: () => void; overview: boolean; switchPrompt: 'kitchen' | 'dining' | null; walking: string; status?: string; rejection?: string | null; message?: string | null; notices?: readonly Notice[]; task?: ManualTask | null }) {
  const time = 8 * 60 + 30 + minute;
  const clock = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
  const alert = aggregateNotices(notices);
  return <div className="hud" aria-label="Ігрова панель">
    <div className="hud-top"><div className="hud-info">День 1 · {clock}<br />Каса: 0 ₴ · Рейтинг: 0</div><button type="button" onClick={pause}>Пауза</button></div>
    <div className="hud-bottom">{['hero-1', 'hero-2'].map((id, index) => {
      const moving = walking.split(',').includes(id);
      const chopping = status.split(',').includes(`${id}:chopping`);
      const description = moving ? 'у дорозі' : chopping ? 'нарізає' : 'готовий';
      return <button type="button" key={id} onClick={() => selectHero(id)} aria-pressed={activeHero === id} aria-label={`Герой ${index + 1}, ${description}`}>Герой {index + 1}<br /><small className={moving ? 'hero-moving' : 'hero-idle'}><span aria-hidden="true">{moving ? '➜' : '●'}</span> {moving ? 'У дорозі' : chopping ? 'Нарізає' : 'Готовий'}</small></button>;
    })}<button type="button" onClick={toggleOverview} aria-pressed={overview}>Огляд</button></div>
    {task && <TaskPanel {...task} paused={paused} />}
    {alert && <details className={`notice notice-${alert.urgency}`}><summary><span aria-hidden="true">⚠</span> {alert.urgency === 'critical' ? 'Терміново' : alert.urgency === 'warning' ? 'Увага' : 'Повідомлення'} · {alert.reasons.length}</summary><ul>{alert.reasons.map(({ id, reason }) => <li key={id}>{reason}</li>)}</ul></details>}
    {(rejection || message) && <div className={rejection ? "order-rejection" : "order-message"} role="status">{rejection || message}</div>}
    {switchPrompt && <div className="switch-prompt" role="status">Це {switchPrompt === 'kitchen' ? 'кухня' : 'зал'}. Торкнися портрета, щоб перемкнути героя.</div>}
  </div>;
}
