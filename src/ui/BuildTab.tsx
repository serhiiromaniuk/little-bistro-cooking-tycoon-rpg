import { modifications } from '../content/modifications';
import { money } from '../content/money';
import { projects, type Project } from '../content/projects';
import { cutByWorks, shiftOf, TICKS_PER_GAME_HOUR } from '../core/shift';
import { upkeepOf } from '../core/works';
import type { Session } from '../app/session';
import type { NightData } from './NightScreen';
import { clockAt, daysText } from './works';

/** What buying a project asks: the money now, the shorter days, then the upkeep. */
function Terms({ project, data }: { project: Project; data: NightData }) {
  const hours = shiftOf(data);
  const short = cutByWorks({ projectId: project.id, daysLeft: project.days }, hours * TICKS_PER_GAME_HOUR);
  const upkeep = upkeepOf(data);
  return <ul>
    <li>Ціна: <strong>{money(project.priceMinor)}</strong>, одразу</li>
    <li>Роботи: {daysText(project.days)}; рахується кожен закритий день</li>
    <li>Поки тривають, зміни коротші на {project.shiftCutPercent}%: {hours} год — лише до {clockAt(short)}</li>
    <li>Потім утримання {money(upkeep + project.upkeepMinor)} за день замість {money(upkeep)}</li>
  </ul>;
}

function Progress({ project, daysLeft }: { project: Project; daysLeft: number }) {
  if (!daysLeft) return <p role="status"><strong>Роботи завершено: нові кімнати відкриються зранку.</strong></p>;
  const done = project.days - daysLeft;
  return <div role="status">
    <p><strong>Тривають роботи: зроблено {done} з {project.days}, лишилося {daysText(daysLeft)}.</strong></p>
    <progress value={done} max={project.days} aria-label={`Роботи: ${project.name}`} />
    <p>Зміни поки коротші на {project.shiftCutPercent}%.</p>
  </div>;
}

/** The night's building works: what each project costs before it is bought, how far it is after. */
export function BuildTab({ data, cash, session }: { data: NightData; cash: number; session: Session }) {
  return <div className="night-panel"><h3>Будівництво</h3>
    {data.skills.includes('D09') && data.items.includes('dishwasher') && (() => {
      const rack = modifications.find(part => part.id === 'double-rack')!;
      const fitted = data.fitted.dishwasher === rack.id;
      return <section className="staff-card" aria-label="Посудомийка">
        <p><strong>{rack.name}</strong> · {money(rack.priceMinor)}</p>
        <p>{rack.gain.text} До 9 предметів замість 6. {rack.cost.text} 16,8 с замість 12 с.</p>
        {data.dishwasher && <p>Дочекайтеся завершення миття.</p>}
        {fitted ? <button disabled={data.pending || !!data.dishwasher} onClick={() => session.fitDishwasher(null)}>Зняти кошик</button>
          : <button disabled={data.pending || !!data.dishwasher || cash < rack.priceMinor} onClick={() => session.fitDishwasher(rack.id)}>Встановити кошик</button>}
      </section>;
    })()}
    {projects.map(project => {
      const built = data.built.includes(project.id);
      const running = data.works?.projectId === project.id ? data.works : null;
      const busy = !!data.works && !running;
      return <section className="staff-card" key={project.id} aria-label={project.name}>
        <p><strong>{project.name}</strong> · {project.about}</p>
        {built ? <p role="status">Збудовано. Утримує {money(project.upkeepMinor)} на день.</p>
          : running ? <Progress project={project} daysLeft={running.daysLeft} />
            : <>
              <Terms project={project} data={data} />
              <p>Скасувати роботи не можна.{cash < project.priceMinor && ` Бракує ${money(project.priceMinor - cash)}.`}{busy && ' Спершу мають завершитися інші роботи.'}</p>
              <div className="staff-actions">
                <button type="button" disabled={data.pending || busy || cash < project.priceMinor}
                  onClick={event => { if (event.detail <= 1) session.startProject(project.id); }}>Почати: {project.name}</button>
              </div>
            </>}
      </section>;
    })}
  </div>;
}
