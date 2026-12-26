import { findSkill } from '../content/skills';
import { findWorker } from '../content/staff';
import { findProject } from '../content/projects';
import { money } from '../content/money';
import { demandPlan } from '../core/guests';
import { BREAK_ID, breakReturnTicks, budgetTicks, cutByWorks, PACE_ID, SHIFT_HOURS, shiftAllowed, shiftOf, SHOES_ID, TICKS_PER_GAME_HOUR, type ShiftHours } from '../core/shift';
import type { Session } from '../app/session';
import type { NightData } from './NightScreen';
import { clockAt, daysText, Upkeep } from './works';

/** What a shift this long means for Лев, and for the cook who may be on it. */
function cookText(skills: string[], length: number, cook: string | null): string {
  const budget = budgetTicks({ skills }), rest = breakReturnTicks({ skills });
  if (budget >= length) return 'Лев працює всю зміну.';
  const after = cook ? ` Далі сам готує ${cook}.` : '';
  if (!rest) return `Лев відпрацює о ${clockAt(budget)}.${after}`;
  return `Лев відпрацює о ${clockAt(budget)}, ${budget + rest >= length ? 'з перервою — всю зміну' : `з перервою — о ${clockAt(budget + rest)}`}.${budget + rest >= length ? '' : after}`;
}

/** The skill that opens a length out of reach: the first of Лев's chain that is enough with those before it. */
function opener(skills: string[], hours: ShiftHours): string {
  const chain = [BREAK_ID, SHOES_ID, PACE_ID];
  return findSkill(chain.find((_, index) => shiftAllowed({ skills: [...skills, ...chain.slice(0, index + 1)], staff: [] }, hours))!)!.name;
}

/** How long the days to come are: what each length brings and what it asks. */
export function ShiftTab({ data, session }: { data: NightData; session: Session }) {
  const runs = shiftOf(data);
  const chef = data.staff.find(({ id, works }) => works && findWorker(id)!.jobs.includes('cook'));
  const cook = chef ? findWorker(chef.id)!.name : null;
  const works = data.works?.daysLeft ? data.works : null;
  return <div className="night-panel"><h3>Довжина зміни</h3>
    <p>З 09:00, з наступного дня. Утримання й зарплата не залежать від довжини; більше гостей — більше продуктів.</p>
    <Upkeep data={data} />
    {works && <p className="staff-warning" role="status">Тривають роботи, ще {daysText(works.daysLeft)}: зміни коротші на {findProject(works.projectId)!.shiftCutPercent}%.</p>}
    {runs !== data.shiftHours && <p className="staff-warning" role="status">Обрано {data.shiftHours} год, але зараз Лев стільки не витягне: зміна триватиме {runs} год.</p>}
    <div className="shift-options">{SHIFT_HOURS.map(hours => {
      const allowed = shiftAllowed(data, hours);
      const ticks = cutByWorks(data.works, hours * TICKS_PER_GAME_HOUR);
      return <section className="shift-option" key={hours} aria-label={`Зміна ${hours} год`}>
        <p><strong>{hours} год</strong> · до {clockAt(ticks)}</p>
        <p>≈{demandPlan({ ...data, day: data.day + 1 }, ticks).length} гостей · {(ticks / TICKS_PER_GAME_HOUR * 2).toLocaleString('uk-UA')} хв гри</p>
        <p>{allowed ? cookText(data.skills, ticks, cook) : `Надто довго для Лева. Потрібна навичка «${opener(data.skills, hours)}». Або кухар на зміні.`}</p>
        <button type="button" aria-pressed={runs === hours} disabled={data.pending || !allowed}
          onClick={event => { if (event.detail <= 1) session.setShiftHours(hours); }}>{runs === hours ? `Обрано: ${hours} год` : `Працювати ${hours} год`}</button>
      </section>;
    })}</div>
  </div>;
}
