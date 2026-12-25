import { findSkill } from '../content/skills';
import { staff } from '../content/staff';
import { money } from '../content/money';
import { UPKEEP_MINOR } from '../core/ledger';
import type { Session } from '../app/session';
import type { NightData } from './NightScreen';

/** The night's staff: who can be hired or is, his wage, and whether he is on the next shift. */
export function StaffTab({ data, cash, session, showSkill }: { data: NightData; cash: number; session: Session; showSkill: (skillId: string) => void }) {
  return <div className="night-panel"><h3>Персонал</h3>
    {staff.map(worker => {
      const hired = data.staff.find(({ id }) => id === worker.id);
      const skill = findSkill(worker.requires)!;
      const locked = !hired && !data.skills.includes(skill.id);
      // The first skill still to learn on the way to the one he needs.
      let next = skill;
      for (let before; (before = next.prerequisites.find(id => !data.skills.includes(id)));) next = findSkill(before)!;
      const due = UPKEEP_MINOR + worker.wageMinor;
      const button = (label: string, act: () => void) => <button type="button" disabled={data.pending} onClick={event => { if (event.detail <= 1) act(); }}>{label}</button>;
      return <section className="staff-card" key={worker.id} aria-label={worker.name}>
        <p><strong>{worker.name}</strong> · {worker.role} · {money(worker.wageMinor)} за зміну</p>
        <p>{worker.about}</p>
        <p>Найм безкоштовний, плата — увечері, після утримання.</p>
        {hired && <p role="status"><strong>{hired.works ? 'На зміні: вийде працювати.' : 'Не на зміні: не працює й не отримує плати.'}</strong></p>}
        {cash < due && <p className="staff-warning">Каси може не вистачити: утримання й плата разом — {money(due)}, а зараз є {money(cash)}. Якщо виручка не покриє різниці, {worker.name} отримає менше й не вийде, доки не повернеш на зміну.</p>}
        {locked ? <>
          <p>Щоб найняти, Мірі потрібна навичка «{skill.name}».{next !== skill && ` Спершу вивчи «${next.name}».`}</p>
          {button('До навички', () => showSkill(next.id))}
        </> : <div className="staff-actions">
          {hired ? <>
            {button(hired.works ? 'Зняти зі зміни' : 'Повернути на зміну', () => session.setShift(worker.id, !hired.works))}
            {button('Звільнити', () => session.dismissWorker(worker.id))}
          </> : button(`Найняти: ${worker.name}`, () => session.hireWorker(worker.id))}
        </div>}
      </section>;
    })}
  </div>;
}
