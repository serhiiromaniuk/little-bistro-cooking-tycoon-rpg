// «Останні дні» on the evening report: revenue and result by day, and the period added up.
import { useEffect, useRef, useState } from 'react';
import { useDishOf } from './familyBook';
import { money } from '../content/money';
import { wasteCauses, type DayRecord, type DayReport, type LossReason, type WasteCause } from '../core/day';
import { PERIODS, periodSummary, ranked, type Period } from '../core/history';
import './HistoryReport.css';

export const reasons: Record<LossReason, string> = {
  full: 'Немає місць', queue: 'Не дочекалися в черзі', service: 'Не дочекалися замовлення',
  food: 'Не дочекалися страви', refused: 'Замовлення відхилено', stockout: 'Немає продуктів', 'priced-out': 'Не вистачило на страву', informed: 'Пішли, прочитавши дошку чи табличку', closed: 'Бістро зачинилося',
};
const causes: Record<WasteCause, string> = { burnt: 'з них пригоріло', thrown: 'з них викинуто', unsold: 'з них не продано до закриття', expired: 'з них прострочено', trial: 'з них на проби в лабораторії' };

export function Wasted({ wasted }: { wasted: Partial<Record<WasteCause, number>> }) {
  return <>{wasteCauses.filter(cause => wasted[cause]).map(cause => <div key={cause} className="report-detail"><dt>{causes[cause]}</dt><dd>{money(wasted[cause]!)}</dd></div>)}</>;
}

const WIDTH = 520, HEIGHT = 150, LEFT = 68, RIGHT = 8, TOP = 10, BOTTOM = 22;
/** Two amounts closer than this on the axis would print over each other. */
const LABEL_GAP = 14;

/** Revenue as bars and the result as a line with dots, on one axis: they differ without colour. */
function Chart({ days, picked, pick }: { days: DayReport[]; picked: number; pick: (day: number) => void }) {
  const high = Math.max(0, ...days.flatMap(day => [day.revenueMinor, day.resultMinor]));
  const low = Math.min(0, ...days.map(day => day.resultMinor));
  const y = (minor: number) => TOP + (high - minor) / (high - low || 1) * (HEIGHT - TOP - BOTTOM);
  const slot = (WIDTH - LEFT - RIGHT) / days.length;
  const x = (index: number) => LEFT + slot * (index + .5);
  const width = Math.min(24, slot * .65), zero = high === low ? HEIGHT - BOTTOM : y(0);
  const amounts = high === low ? [0] : [high, low, ...y(0) - y(high) >= LABEL_GAP && y(low) - y(0) >= LABEL_GAP ? [0] : []];
  const first = days[0]!.day, last = days.at(-1)!.day;
  return <svg className="history-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Виручка й результат по днях">
    {days.map((day, index) => day.day === picked && <rect key={day.day} className="history-picked" x={x(index) - slot / 2} y={TOP} width={slot} height={HEIGHT - TOP - BOTTOM} />)}
    {amounts.map(minor => { const at = high === low ? zero : y(minor); return <g key={minor}>
      <line className={minor ? 'history-grid' : 'history-zero'} x1={LEFT} x2={WIDTH - RIGHT} y1={at} y2={at} />
      <text x={LEFT - 6} y={at + 4} textAnchor="end">{money(minor)}</text>
    </g>; })}
    <line className="history-zero" x1={LEFT} x2={WIDTH - RIGHT} y1={zero} y2={zero} />
    {days.map((day, index) => {
      const left = x(index) - width / 2, top = y(day.revenueMinor), round = Math.min(4, width / 3, zero - top);
      return day.revenueMinor > 0 && <path key={day.day} className="history-revenue" data-day={day.day}
        d={`M${left} ${zero}V${top + round}q0 ${-round} ${round} ${-round}h${width - 2 * round}q${round} 0 ${round} ${round}V${zero}Z`} />;
    })}
    <polyline className="history-line" points={days.map((day, index) => `${x(index)},${high === low ? zero : y(day.resultMinor)}`).join(' ')} />
    {days.map((day, index) => <circle key={day.day} className="history-result" data-day={day.day} cx={x(index)} cy={high === low ? zero : y(day.resultMinor)} r={Math.min(4, slot * .35)} />)}
    <text x={days.length > 1 ? LEFT : x(0)} y={HEIGHT - 6} textAnchor={days.length > 1 ? 'start' : 'middle'}>День {first}</text>
    {days.length > 1 && <text x={WIDTH - RIGHT} y={HEIGHT - 6} textAnchor="end">День {last}</text>}
    {/* The whole column of a day takes the tap, not only its thin bar. */}
    {days.map((day, index) => <rect key={day.day} className="history-hit" data-day={day.day} x={x(index) - slot / 2} y={0} width={slot} height={HEIGHT} onClick={() => pick(day.day)} />)}
  </svg>;
}

function Summary({ days: records, period }: { days: DayRecord[]; period: Period }) {
  const [tapped, setTapped] = useState<number | null>(null);
  const dishOf = useDishOf();
  const dishName = (id: string) => dishOf(id)?.name ?? id;
  const summary = periodSummary(records, period), { days, tally } = summary;
  // The latest day until another is tapped, and again when the shorter period leaves that one out.
  const day = days.find(({ day }) => day === tapped) ?? days.at(-1)!;
  const lost = ranked(tally.lost), missing = ranked(tally.missing), best = ranked(tally.served).slice(0, 3);
  return <>
    <p className="history-legend">
      <span><svg viewBox="0 0 16 12" aria-hidden="true"><rect className="history-revenue" x="4" y="1" width="8" height="11" rx="2" /></svg>Виручка</span>
      <span><svg viewBox="0 0 16 12" aria-hidden="true"><line className="history-line" x1="0" x2="16" y1="6" y2="6" /><circle className="history-result" cx="8" cy="6" r="4" /></svg>Результат</span>
      <span>Днів у підсумку: {days.length}</span>
    </p>
    <Chart days={days} picked={day.day} pick={setTapped} />
    <label className="history-select">День <select value={day.day} onChange={event => setTapped(Number(event.target.value))}>
      {days.map(record => <option key={record.day} value={record.day}>День {record.day}</option>)}
    </select></label>
    <p className="history-day" aria-live="polite">День {day.day} · виручка {money(day.revenueMinor)} · результат {money(day.resultMinor)}</p>
    <div className="report-grid">
      <div><h3>Разом</h3><dl>
        <div><dt>Виручка</dt><dd>{money(summary.revenueMinor)}</dd></div>
        <div><dt>Собівартість</dt><dd>{money(summary.cogsMinor)}</dd></div>
        <div><dt>Списано</dt><dd>{money(summary.wasteMinor)}</dd></div>
        <Wasted wasted={tally.wasted} />
        <div><dt>Утримання</dt><dd>{money(summary.upkeepMinor)}</dd></div>
        {summary.repairMinor > 0 && <div><dt>Ремонт</dt><dd>{money(summary.repairMinor)}</dd></div>}
        {summary.wagesMinor > 0 && <div><dt>Зарплата</dt><dd>{money(summary.wagesMinor)}</dd></div>}
        <div className="report-total"><dt>Результат</dt><dd>{money(summary.resultMinor)}</dd></div>
        <div><dt>Середній чек</dt><dd>{money(summary.averageCheckMinor)}</dd></div>
      </dl></div>
      <div><h3>Гості</h3><dl>
        <div><dt>Прийшло</dt><dd>{tally.arrived}</dd></div>
        <div><dt>Обслуговано</dt><dd>{tally.paid}</dd></div>
        <div><dt>Втрачено</dt><dd>{lost.reduce((sum, [, count]) => sum + count, 0)}</dd></div>
        {lost.map(([reason, count]) => <div key={reason} className="report-detail"><dt>{reasons[reason]}</dt><dd>{count}</dd></div>)}
      </dl></div>
      <div><h3>Найкращі страви</h3><dl>
        {best.map(([id, count]) => <div key={id}><dt>{dishName(id)}</dt><dd>{count}</dd></div>)}
        {!best.length && <div><dt>Ще немає</dt></div>}
      </dl>
        {missing.length > 0 && <><h3>Бракувало страв</h3><dl>
          {missing.map(([id, times]) => <div key={id}><dt>{dishName(id)}</dt><dd>×{times}</dd></div>)}
        </dl></>}
      </div>
    </div>
  </>;
}

/** A button and, under it, what it opens: nothing covers the report or its way to the night. */
export function HistoryReport({ days }: { days: DayRecord[] }) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<Period>(PERIODS[0]);
  const toggle = useRef<HTMLButtonElement>(null);
  // Brings the opened part into view, with the buttons above it still on the screen.
  useEffect(() => { if (open) toggle.current?.scrollIntoView({ block: 'start' }); }, [open]);
  return <>
    <button ref={toggle} type="button" className="history-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Останні дні</button>
    {open && <section className="history-report" aria-label="Останні дні">
      <div className="history-periods" role="group" aria-label="Скільки днів показати">
        {PERIODS.map(length => <button key={length} type="button" aria-pressed={length === period} onClick={() => setPeriod(length)}>{length} днів</button>)}
      </div>
      <Summary days={days} period={period} />
    </section>}
  </>;
}
