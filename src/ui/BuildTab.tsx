import { modifications, MORE_IS_BETTER, type ModEffect, type ModStation } from '../content/modifications';
import { money } from '../content/money';
import { projects, type Project } from '../content/projects';
import { cutByWorks, shiftOf, TICKS_PER_GAME_HOUR } from '../core/shift';
import { upkeepOf } from '../core/works';
import { fittingBusy, stationOwned } from '../core/modifications';
import type { Session } from '../app/session';
import type { NightData } from './NightScreen';
import { clockAt, ClosedRooms, daysText } from './works';

/** What buying a project asks: the money now, the shorter days, then the upkeep. */
function Terms({ project, data }: { project: Project; data: NightData }) {
  const hours = shiftOf(data);
  const short = cutByWorks({ projectId: project.id, daysLeft: project.days }, hours * TICKS_PER_GAME_HOUR);
  const upkeep = upkeepOf(data);
  return <ul>
    <li>Ціна: <strong>{money(project.priceMinor)}</strong>, одразу</li>
    <li>Роботи: {daysText(project.days)}; рахується кожен закритий день</li>
    <li>Поки тривають, зміни коротші на {project.shiftCutPercent}%: {hours} год — лише до {clockAt(short)}</li>
    <li>Коли відкриється, за доброго рейтингу гостей приходитиме до <strong>{project.demandPercent - 100}% більше</strong>{project.closedIn && ' у суху погоду; у дощ і мороз тут зачинено, а утримання платиться щодня'}</li>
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

const stationNames: Record<ModStation, string> = {
  stove: 'Плита', stove2: 'Друга конфорка', 'cutting-board': 'Обробна дошка', counter: 'Стільниця', sink: 'Мийка', dishwasher: 'Посудомийка',
};
const statNames: Record<ModEffect['stat'], string> = {
  hand: 'час роботи під дотиками', left: 'час роботи без дотиків', heating: 'час нагрівання', window: 'час, поки страва не зіпсується', cycle: 'час миття', load: 'посуду за раз',
};
const busyText: Partial<Record<ModStation, string>> = {
  stove: 'На плиті стоїть страва: зніми її вранці.', stove2: 'На конфорці стоїть страва: зніми її вранці.', dishwasher: 'Посудомийка ще миє: доробити її можна наступної ночі.',
};

function Effect({ effect }: { effect: ModEffect }) {
  const gain = MORE_IS_BETTER.includes(effect.stat) === effect.percent > 100;
  return <li><strong>{gain ? 'Плюс' : 'Мінус'}:</strong> {effect.text} ({statNames[effect.stat]}: {effect.percent}% звичного)</li>;
}

/** D09: what can be screwed onto each station that is there, with what it gives and takes. */
function Fittings({ data, cash, session }: { data: NightData; cash: number; session?: Session | undefined }) {
  return <>
    <h3>Доробки станцій</h3>
    <p>По одній на станцію. Заміна коштує як нова доробка; зняття безплатне, грошей не повертає.</p>
    {(Object.keys(stationNames) as ModStation[]).filter(station => stationOwned(data.items, station)).map(station => {
      const fitted = modifications.find(part => part.id === data.fitted[station]);
      const busy = fittingBusy(data, station);
      return <section className="staff-card" key={station} aria-label={stationNames[station]}>
        <p><strong>{stationNames[station]}</strong> · {fitted ? `стоїть «${fitted.name}»` : 'без доробок'}</p>
        {session && busy && <p role="status">{busyText[station]}</p>}
        {session && station === 'dishwasher' && data.dishwasher && !busy && <p role="status">Чистий посуд із машини піде на сушарку, нічого не пропаде.</p>}
        {modifications.filter(part => part.stations.includes(station)).map(part => <details className="item-card" key={part.id}><summary><span><strong>{part.name}</strong> · {money(part.priceMinor)}{!session && part === fitted && ' · ✓ стоїть'}{part !== fitted && cash < part.priceMinor && ` · бракує ${money(part.priceMinor - cash)}`}<br />{part.gain.text} · {part.cost.text}</span></summary><div className="item-details">
          <ul><Effect effect={part.gain} /><Effect effect={part.cost} /></ul>
          {session && <div className="staff-actions">
            {part === fitted
              ? <button type="button" disabled={data.pending || busy} onClick={event => { if (event.detail <= 1) { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); session.fitStation(station, null); } }}>Зняти: {part.name}</button>
              : <button type="button" disabled={data.pending || busy || cash < part.priceMinor} onClick={event => { if (event.detail <= 1) { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); session.fitStation(station, part.id); } }}>{fitted ? 'Замінити на' : 'Встановити'}: {part.name}</button>}
          </div>}
        </div></details>)}
      </section>;
    })}
  </>;
}

/** The night's building works: what each project costs before it is bought, how far it is after. */
export function BuildTab({ data, cash, session }: { data: NightData; cash: number; session?: Session | undefined }) {
  return <div className="night-panel"><h3>Будівництво</h3>
    {projects.map(project => {
      const built = data.built.includes(project.id);
      const running = data.works?.projectId === project.id ? data.works : null;
      const busy = !!data.works && !running;
      return <details className="item-card" key={project.id} aria-label={project.name}>
        <summary><span><strong>{project.name}</strong> · {money(project.priceMinor)}{built ? ' · ✓ Збудовано' : running ? (running.daysLeft ? ` · Роботи: ще ${daysText(running.daysLeft)}` : ' · Роботи завершено') : ''}<br />{project.about}</span></summary><div className="item-details">
        {built ? <div role="status"><p>Збудовано. Утримує {money(project.upkeepMinor)} на день.</p>
          <ClosedRooms finished={[project.id]} seed={data.seed} day={session ? data.day + 1 : data.day} when={session ? 'завтра' : 'сьогодні'} /></div>
          : running ? <Progress project={project} daysLeft={running.daysLeft} />
            : <>
              <Terms project={project} data={data} />
              <p>{session && 'Скасувати роботи не можна.'}{cash < project.priceMinor && ` Бракує ${money(project.priceMinor - cash)}.`}{busy && ' Спершу мають завершитися інші роботи.'}</p>
              {session && <div className="staff-actions">
                <button type="button" disabled={data.pending || busy || cash < project.priceMinor}
                  onClick={event => { if (event.detail <= 1) session.startProject(project.id); }}>Почати: {project.name}</button>
              </div>}
            </>}
      </div></details>;
    })}
    {data.skills.includes('D09') && <Fittings data={data} cash={cash} session={session} />}
  </div>;
}
