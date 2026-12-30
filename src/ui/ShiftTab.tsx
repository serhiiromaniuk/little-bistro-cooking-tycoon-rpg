import { findSkill } from '../content/skills';
import { findWorker, type WorkerJob } from '../content/staff';
import { findProject } from '../content/projects';
import { money } from '../content/money';
import { guestTypes } from '../content/guests';
import { criticVisit, praiseHolds } from '../core/critic';
import { dayForecast, demandPlan, familiarVisits, regularVisit } from '../core/guests';
import { districtOf, DISTRICT_FROM_DAY } from '../core/district';
import { BREAK_ID, breakReturnTicks, budgetTicks, cutByWorks, kitchenCoverage, PACE_ID, serviceTicks, SHIFT_HOURS, shiftAllowed, shiftOf, SHOES_ID, TICKS_PER_GAME_HOUR, type ShiftHours } from '../core/shift';
import type { Session } from '../app/session';
import type { NightData } from './NightScreen';
import { clockAt, ClosedRooms, daysText, Upkeep } from './works';
import { finishedProjects } from '../core/works';
import { useDishOf } from './familyBook';

/** What a shift this long means for Lev, for the cook who may be on it and for the washing up. */
function cookText(skills: string[], length: number, cook: string | null, washer: string | null, porter: string | null): string {
  const budget = budgetTicks({ skills }), rest = breakReturnTicks({ skills });
  if (budget >= length) return 'Лев працює всю зміну.';
  // A spent Lev brings nothing to the sink, so washing takes somebody to carry and somebody to wash.
  const washing = !washer ? 'Мити посуд тоді нікому.' : porter ? `Посуд носить ${porter}, миє ${washer}.` : 'Носити посуд до мийки тоді нікому.';
  const after = `${cook ? ` Далі сам готує ${cook}.` : ''} ${washing}`;
  if (!rest) return `Лев відпрацює о ${clockAt(budget)}.${after}`;
  return `Лев відпрацює о ${clockAt(budget)}, ${budget + rest >= length ? 'з перервою — всю зміну' : `з перервою — о ${clockAt(budget + rest)}`}.${budget + rest >= length ? '' : after}`;
}

/** The skill that opens a length out of reach: the first of Lev's chain that is enough with those before it. */
function opener(skills: string[], hours: ShiftHours): string {
  const chain = [BREAK_ID, SHOES_ID, PACE_ID];
  return findSkill(chain.find((_, index) => shiftAllowed({ skills: [...skills, ...chain.slice(0, index + 1)], staff: [], menu: [], training: { taught: [], learning: null } }, hours))!)!.name;
}

const guestCount = (value: number) => value.toLocaleString('uk-UA', { maximumFractionDigits: 1 });

/** D08: the expected guests of `day` by hour and type, for the shift that will really run. */
function Radar({ data, day, when }: { data: NightData; day: number; when: 'Сьогодні' | 'Завтра' }) {
  const tomorrow = { ...data, day };
  const ticks = serviceTicks(tomorrow);
  const { total, byType, byHour } = dayForecast(tomorrow, ticks);
  const { weather, event } = districtOf(data.seed, tomorrow.day);
  const share = tomorrow.day >= DISTRICT_FROM_DAY ? 'lateWeight' : 'weight';
  const types = guestTypes.filter(guest => guest[share] > 0);
  const regular = regularVisit(tomorrow, ticks);
  const critic = criticVisit(data.seed, tomorrow.day, ticks);
  const usual = data.regular.favorite;
  const dishOf = useDishOf();
  return <section className="radar" aria-label="Районний радар">
    <h3>{when} чекаємо ≈{guestCount(total)} гостей</h3>
    <p>{tomorrow.day < DISTRICT_FROM_DAY ? 'Перший тиждень тихий, без погоди й новин: це орієнтир за репутацією, меню, приміщеннями та персоналом.'
      : `Враховано: «${weather.headline}»${event ? `, «${event.headline}»` : ''}${praiseHolds(data.criticPraiseDay, tomorrow.day) ? ', похвалу критика' : ''}.`} Зміна 09:00–{clockAt(ticks)}. Числа середні, тож гостей може бути трохи більше чи менше.{when === 'Сьогодні' && ' Це план на весь день: дехто вже міг зайти.'}</p>
    <ClosedRooms finished={finishedProjects(data)} seed={data.seed} day={tomorrow.day} when={when === 'Сьогодні' ? 'сьогодні' : 'завтра'} />
    {regular && <p>Ще зазирне сусід Марко, близько {clockAt(regular.tick)}{usual ? ` · «як завжди»: ${dishOf(usual)!.name}` : ''}.</p>}
    {familiarVisits(tomorrow, ticks).map(visit => <p key={visit.type}>Ще зазирне {guestTypes.find(guest => guest.id === visit.type)!.name}, близько {clockAt(visit.tick)}.</p>)}
    {critic && <p>Завітає критик, близько {clockAt(critic.tick)}.</p>}
    <table>
      <thead><tr><th scope="col">Година</th>{types.map(({ id, name }) => <th scope="col" key={id}>{name}</th>)}<th scope="col">Разом</th></tr></thead>
      <tbody>{byHour.map(hour => <tr key={hour.hour}>
        <th scope="row">{clockAt(hour.startTick)}–{clockAt(hour.startTick + hour.ticks)}</th>
        {types.map(({ id }) => <td key={id}>{guestCount(hour.byType[id])}</td>)}<td>{guestCount(hour.total)}</td>
      </tr>)}</tbody>
      <tfoot><tr><th scope="row">За день</th>{types.map(({ id }) => <td key={id}>{guestCount(byType[id])}</td>)}<td>{guestCount(total)}</td></tr></tfoot>
    </table>
  </section>;
}

/** How long the days to come are, or by day today's: what each length brings and what it asks. */
export function ShiftTab({ data, session }: { data: NightData; session?: Session | undefined }) {
  // At night the choice is for tomorrow; by day there is only today.
  const day = session ? data.day + 1 : data.day;
  const dishOf = useDishOf();
  const runs = shiftOf(data);
  const coverage = kitchenCoverage(data);
  const missing = coverage.map(({ id, missing }) => `${findWorker(id)!.name}: ${missing.map(id => dishOf(id)!.name).join(', ')}`).join('; ');
  const lateReason = coverage.length ? `Кухар ще не знає страви з меню: ${missing}.` : 'Потрібен кухар на зміні, який знає все меню.';
  const chef = data.staff.find(({ id, works }) => works && findWorker(id)!.jobs.includes('cook'));
  const cook = chef ? findWorker(chef.id)!.name : null;
  const onShift = (job: WorkerJob) => {
    const worker = data.staff.find(({ works, jobs }) => works && jobs.includes(job));
    return worker ? findWorker(worker.id)!.name : null;
  };
  const washer = onShift('wash'), porter = onShift('carry');
  const works = data.works?.daysLeft ? data.works : null;
  const lasts = session ? 'триватиме' : 'триває';
  return <div className="night-panel"><h3>Довжина зміни</h3>
    <p>З 09:00{session && ', з наступного дня'}. Утримання й зарплата не залежать від довжини; більше гостей — більше продуктів.</p>
    <Upkeep data={data} />
    {works && !data.devShift && <p className="staff-warning" role="status">Тривають роботи, ще {daysText(works.daysLeft)}: зміни коротші на {findProject(works.projectId)!.shiftCutPercent}%.</p>}
    {!data.devShift && runs !== data.shiftHours && <p className="staff-warning" role="status">{data.shiftHours > 10 ? `Обрано ${data.shiftHours} год. ${lateReason} Зміна ${lasts} ${runs} год.` : `Обрано ${data.shiftHours} год, але зараз Лев стільки не витягне: зміна ${lasts} ${runs} год.`}</p>}
    <p>{session ? 'Фактично завтра' : 'Сьогодні'}: до {clockAt(serviceTicks({ ...data, day }))}.</p>
    {!data.devShift && <div className="shift-options">{SHIFT_HOURS.map(hours => {
      const allowed = shiftAllowed(data, hours);
      const ticks = cutByWorks(data.works, hours * TICKS_PER_GAME_HOUR);
      return <section className="shift-option" key={hours} aria-label={`Зміна ${hours} год`}>
        <details className="item-card night-item-card">
        <summary><span><strong>{hours} год</strong> · до {clockAt(ticks)}{runs === hours && ' · ✓ Обрано'}<br />≈{demandPlan({ ...data, day }, ticks).length} гостей · {(ticks / TICKS_PER_GAME_HOUR * 2).toLocaleString('uk-UA')} хв гри</span></summary>
        <div className="item-details">
        <p>{allowed ? cookText(data.skills, ticks, cook, washer, porter) : hours > 10 ? lateReason : `Надто довго для Лева. Потрібна навичка «${opener(data.skills, hours)}». Або кухар на зміні.`}</p>
        {session ? <button type="button" aria-pressed={runs === hours} disabled={data.pending || !allowed}
          onClick={event => { if (event.detail <= 1) { if (event.detail === 0) event.currentTarget.closest('details')?.querySelector('summary')?.focus(); session.setShiftHours(hours); } }}>{runs === hours ? `Обрано: ${hours} год` : `Працювати ${hours} год`}</button>
          : runs === hours && <p><strong>✓ Обрано: {hours} год</strong></p>}
        </div></details>
      </section>;
    })}</div>}
    {data.skills.includes('D08') && <Radar data={data} day={day} when={session ? 'Завтра' : 'Сьогодні'} />}
  </div>;
}
