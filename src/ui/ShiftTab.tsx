import { findSkill } from '../content/skills';
import { findWorker } from '../content/staff';
import { money } from '../content/money';
import { demandPlan } from '../core/guests';
import { UPKEEP_MINOR } from '../core/ledger';
import { BREAK_ID, breakReturnTicks, budgetTicks, PACE_ID, SHIFT_HOURS, shiftAllowed, shiftOf, SHOES_ID, TICKS_PER_GAME_HOUR, type ShiftHours } from '../core/shift';
import type { Session } from '../app/session';
import type { NightData } from './NightScreen';

/** The clock this many ticks of service after 09:00. */
function clockAt(ticks: number): string {
  const minutes = 9 * 60 + ticks * 60 / TICKS_PER_GAME_HOUR;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** What a shift of this length means for Лев, and for the cook who may be on it. */
function cookText(skills: string[], hours: ShiftHours, cook: string | null): string {
  const length = hours * TICKS_PER_GAME_HOUR, budget = budgetTicks({ skills }), rest = breakReturnTicks({ skills });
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
  return <div className="night-panel"><h3>Довжина зміни</h3>
    <p>З 09:00, з наступного дня. Утримання {money(UPKEEP_MINOR)} і зарплата ті самі; більше гостей — більше продуктів.</p>
    {runs !== data.shiftHours && <p className="staff-warning" role="status">Обрано {data.shiftHours} год, але зараз Лев стільки не витягне: зміна триватиме {runs} год.</p>}
    <div className="shift-options">{SHIFT_HOURS.map(hours => {
      const allowed = shiftAllowed(data, hours);
      return <section className="shift-option" key={hours} aria-label={`Зміна ${hours} год`}>
        <p><strong>{hours} год</strong> · до {clockAt(hours * TICKS_PER_GAME_HOUR)}</p>
        <p>≈{demandPlan(data, hours * TICKS_PER_GAME_HOUR).length} гостей · {hours * 2} хв гри</p>
        <p>{allowed ? cookText(data.skills, hours, cook) : `Надто довго для Лева. Потрібна навичка «${opener(data.skills, hours)}». Або кухар на зміні.`}</p>
        <button type="button" aria-pressed={runs === hours} disabled={data.pending || !allowed}
          onClick={event => { if (event.detail <= 1) session.setShiftHours(hours); }}>{runs === hours ? `Обрано: ${hours} год` : `Працювати ${hours} год`}</button>
      </section>;
    })}</div>
  </div>;
}
