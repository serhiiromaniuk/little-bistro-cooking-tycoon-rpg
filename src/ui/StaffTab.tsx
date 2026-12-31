import { allDishes, masteryStages } from '../content/dishes';
import { Portrait } from './Portrait';
import { useDishOf } from './familyBook';
import { heroRoles } from '../content/heroes';
import { findSkill, payersOf } from '../content/skills';
import { findWorker, jobNames, LESSON_MINOR, staff } from '../content/staff';
import { money } from '../content/money';
import { findProject } from '../content/projects';
import { upkeepOf } from '../core/works';
import { prepDishes } from '../core/recipes';
import { CONTAINERS_ID, PREP_PLACES } from '../core/stock';
import { cookDishes, FAMILY_SKILL, workerSpeed } from '../core/staff';
import type { Session } from '../app/session';
import type { NightData } from './NightScreen';
import { Upkeep } from './works';

const mastered = masteryStages.at(-1)!.from;

/** What the cook knows and is learning, and what he can be taught tonight: one dish Lev has mastered. */
function Lessons({ data, cash, session }: { data: NightData; cash: number; session?: Session | undefined }) {
  const dishOf = useDishOf();
  const known = cookDishes(data);
  const { learning } = data.training;
  const ready = allDishes.filter(({ id }) => !known.includes(id) && (data.mastery[id] ?? 0) >= mastered).map(({ id }) => dishOf(id)!);
  return <div className="staff-lessons">
    <p>Знає: {known.map(id => dishOf(id)!.name).join(', ')}.</p>
    {learning ? <p role="status"><strong>Вчить: {dishOf(learning)!.name}. Знатиме після одного відпрацьованого дня.</strong></p>
      : !session ? null : !ready.length ? <p>Навчити можна лише страву, яку Лев знає досконало ({mastered} подач). Поки таких нових немає.</p>
        : <>
          <p>Урок коштує {money(LESSON_MINOR)}; по одній страві за раз.{cash < LESSON_MINOR && ' Зараз каси не вистачає.'}</p>
          <div className="staff-actions">{ready.map(({ id, name }) => <button key={id} type="button" disabled={data.pending || cash < LESSON_MINOR}
            onClick={event => { if (event.detail <= 1) { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); session.teachDish(id); } }}>Навчити: {name}</button>)}</div>
        </>}
  </div>;
}

/** J02: the dish the cook and the waiter take first. */
function FamilyDish({ data, session }: { data: NightData; session?: Session | undefined }) {
  const dishOf = useDishOf();
  const chosen = data.familyDish;
  const cook = data.staff.map(({ id }) => findWorker(id)!).find(({ jobs }) => jobs.includes('cook'));
  return <section className="staff-card" aria-label={findSkill(FAMILY_SKILL)!.name}>
    <p><strong>{findSkill(FAMILY_SKILL)!.name}</strong></p>
    <p>Кухар та офіціантка беруться за цю страву першою, коли можуть.</p>
    {session ? <label>Сімейна страва <select disabled={data.pending} value={chosen ?? ''} onChange={event => session.setFamilyDish(event.target.value || null)}>
        <option value="">Не обрано</option>
        {chosen && !data.menu.includes(chosen) && <option value={chosen}>{dishOf(chosen)!.name}</option>}
        {data.menu.map(id => <option key={id} value={id}>{dishOf(id)!.name}</option>)}
      </select>{chosen && !data.menu.includes(chosen) && <small>Поза меню</small>}</label>
      : <p>Сімейна страва: {chosen ? dishOf(chosen)!.name : 'не обрано'}</p>}
    {chosen && cook && !cookDishes(data, cook.id).includes(chosen) && <p className="staff-warning">{cook.name} цієї страви ще не знає.</p>}
  </section>;
}

/** The staff: who can be hired or is, their wage, and whether they are on the shift. */
export function StaffTab({ data, cash, session, showSkill, showShift }: { data: NightData; cash: number; session?: Session | undefined; showSkill: (skillId: string) => void; showShift: () => void }) {
  const dishOf = useDishOf();
  return <div className="night-panel"><h3>Персонал</h3>
    <Upkeep data={data} />
    <button type="button" className="staff-shift" onClick={showShift}>Довжина зміни — у «Зміні»</button>
    {data.skills.includes(FAMILY_SKILL) && <FamilyDish data={data} session={session} />}
    {staff.map(worker => {
      const hired = data.staff.find(({ id }) => id === worker.id);
      const skill = findSkill(worker.requires)!;
      const locked = !hired && !data.skills.includes(skill.id);
      // The first skill still to learn on the way to the one that hires.
      let next = skill;
      for (let before; (before = next.prerequisites.find(id => !data.skills.includes(id)));) next = findSkill(before)!;
      // Upkeep and every wage that would be due with this one.
      const due = upkeepOf(data) + data.staff.reduce((sum, { id, works }) => sum + (works && id !== worker.id ? findWorker(id)!.wageMinor : 0), worker.wageMinor);
      const button = (label: string, act: () => void, spoken?: string) => <button type="button" aria-label={spoken} disabled={data.pending} onClick={event => { if (event.detail <= 1) { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); act(); } }}>{label}</button>;
      return <section className="staff-card" key={worker.id} aria-label={worker.name}>
        <details className="item-card night-item-card">
        <summary><Portrait who={worker.frame} /><span><strong>{worker.name}</strong> · {worker.role} · {money(worker.wageMinor)} за зміну<br />{hired ? (hired.works ? 'На зміні' : 'Не на зміні') : worker.about}</span></summary>
        <div className="item-details">
        <p>{worker.about}</p>
        {worker.demandPercent && <p>Поки {worker.name} на зміні, за доброго рейтингу гостей приходить до <strong>{worker.demandPercent - 100}% більше</strong>. Платня окупається, коли є «{findProject('larger-hall')!.name}» й довгі дні; у маленькому бістро вона з’їдає касу.</p>}
        <p>Найм безкоштовний, плата — увечері, після утримання.</p>
        {hired && <p>Рівень {hired.level} · досвід {hired.xp} · швидкість {Math.round(workerSpeed(hired.xp) * 100)}%</p>}
        {hired && data.skills.includes('D12') && <div><p>Порядок справ:</p><ol>{hired.jobs.map((job, index) => <li key={job}>{jobNames[job]} {session && index > 0 && button(`Підняти: ${jobNames[job]}`, () => { const jobs = [...hired.jobs]; [jobs[index - 1], jobs[index]] = [jobs[index]!, jobs[index - 1]!]; session.setWorkerJobs(worker.id, jobs); })}</li>)}</ol></div>}
        {hired && <p role="status"><strong>{hired.works ? 'На зміні: вийде працювати.' : 'Не на зміні: не працює й не отримує плати.'}</strong></p>}
        {/* By day nobody can be hired, so only a wage already due tonight is worth a warning. */}
        {cash < due && (session || hired?.works) && <p className="staff-warning">Каси може не вистачити: утримання й плата разом — {money(due)}, а зараз є {money(cash)}. Якщо виручка не покриє різниці, {worker.name} отримає менше й не вийде, доки не повернеш на зміну.</p>}
        {locked ? <>
          <p>Щоб найняти, {payersOf(skill).map(hero => heroRoles[hero].dative).join(' і ')} потрібна навичка «{skill.name}».{next !== skill && ` Спершу вивчи «${next.name}».`}</p>
          {button('До навички', () => showSkill(next.id), `До навички «${next.name}»: ${worker.name}`)}
        </> : session && <div className="staff-actions">
          {hired ? <>
            {button(hired.works ? 'Зняти зі зміни' : 'Повернути на зміну', () => session.setShift(worker.id, !hired.works), `${hired.works ? 'Зняти зі зміни' : 'Повернути на зміну'}: ${worker.name}`)}
            {button('Звільнити', () => session.dismissWorker(worker.id), `Звільнити: ${worker.name}`)}
          </> : button(`Найняти: ${worker.name}`, () => session.hireWorker(worker.id))}
        </div>}
        {hired && worker.id === 'assistant-1' && <div>
          <p>Оля підтримує запас нарізаного в контейнерах, а коли це неможливо — миє посуд.{!data.items.includes(CONTAINERS_ID) && ' Для заготовок потрібні контейнери.'}</p>
          {session ? <>
            <label>Страва <select disabled={data.pending} value={data.assistantPrep?.dishId ?? ''} onChange={event => session.setAssistantPrep(event.target.value || null, data.assistantPrep?.count ?? 1)}>
              <option value="">Не заготовляти</option>{data.assistantPrep && !data.menu.includes(data.assistantPrep.dishId) && <option value={data.assistantPrep.dishId}>{dishOf(data.assistantPrep.dishId)!.name}</option>}{prepDishes(data).map(id => <option key={id} value={id}>{dishOf(id)!.name}</option>)}
            </select>{data.assistantPrep && !data.menu.includes(data.assistantPrep.dishId) && <small>Поза меню</small>}</label>
            {data.assistantPrep && <label> Порцій <select disabled={data.pending} value={data.assistantPrep.count} onChange={event => session.setAssistantPrep(data.assistantPrep!.dishId, Number(event.target.value))}>{Array.from({ length: PREP_PLACES }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label>}
          </> : <p>Заготовки: {data.assistantPrep ? `${dishOf(data.assistantPrep.dishId)!.name}, порцій: ${data.assistantPrep.count}` : 'не обрано'}</p>}
        </div>}
        {hired && worker.dishes && <Lessons data={data} cash={cash} session={session} />}
        </div></details>
      </section>;
    })}
  </div>;
}
