import { DistrictBulletin } from './DistrictBulletin';
import { useDishOf } from './familyBook';
import { heroRoles } from '../content/heroes';
import type { SceneId } from '../content/story';
import { reviewTexts, starsText } from '../content/reviews';
import { money } from '../content/money';
import { findWorker, type WorkerJob } from '../content/staff';
import type { DayRecord, EveningReport as Report, LossReason, WeekReport } from '../core/day';
import type { Advice, NightTab } from '../core/story';
import { levelCost } from '../core/growth';
import { EARLY_CLOSE_SCORE } from '../core/reviews';
import type { HeroId } from '../core/state';
import { HistoryReport, reasons, Wasted } from './HistoryReport';
import { StoryLines } from './StoryLines';
import { UpdateNote } from './UpdateNote';

const count = (counts: Partial<Record<string, number>>) => Object.values(counts).reduce<number>((sum, n) => sum + (n ?? 0), 0);

function Week({ week }: { week: WeekReport }) {
  return <section className="report-week" aria-labelledby="week-title">
    <h3 id="week-title">Звіт за тиждень</h3>
    <p>Рейтинг {starsText(week.reputationBefore)} → {starsText(week.reputation)} · обслуговано {week.tally.paid} з {week.tally.arrived} гостей · втрачено {count(week.tally.lost)} · бракувало продуктів: {count(week.tally.missing)}</p>
    <div className="report-grid">
      <dl>
        <div><dt>Виручка</dt><dd>{money(week.revenueMinor)}</dd></div>
        <div><dt>Собівартість</dt><dd>{money(week.cogsMinor)}</dd></div>
        <div><dt>Списано</dt><dd>{money(week.wasteMinor)}</dd></div>
        <Wasted wasted={week.tally.wasted} />
        <div><dt>Утримання</dt><dd>{money(week.upkeepMinor)}</dd></div>
        {week.repairMinor > 0 && <div><dt>Ремонт</dt><dd>{money(week.repairMinor)}</dd></div>}
        {week.wagesMinor > 0 && <div><dt>Зарплата</dt><dd>{money(week.wagesMinor)}</dd></div>}
        <div className="report-total"><dt>Результат</dt><dd>{money(week.resultMinor)}</dd></div>
      </dl>
      <dl>
        <div><dt>Каса на старті</dt><dd>{money(week.openingMinor)}</dd></div>
        <div><dt>Виручка</dt><dd>+{money(week.revenueMinor)}</dd></div>
        <div><dt>Закупівлі</dt><dd>−{money(week.purchasesMinor)}</dd></div>
        <div><dt>Обладнання</dt><dd>−{money(week.equipmentMinor)}</dd></div>
        <div><dt>Продано обладнання</dt><dd>+{money(week.resaleMinor)}</dd></div>
        <div><dt>Утримання</dt><dd>−{money(week.upkeepMinor)}</dd></div>
        {week.repairMinor > 0 && <div><dt>Ремонт</dt><dd>−{money(week.repairMinor)}</dd></div>}
        {week.wagesMinor > 0 && <div><dt>Зарплата</dt><dd>−{money(week.wagesMinor)}</dd></div>}
        {week.loanMinor > 0 && <><div><dt>Позика</dt><dd>+{money(week.loanMinor)}</dd></div><div><dt>Повернення позики</dt><dd>−{money(week.repaymentMinor)}</dd></div></>}
        <div className="report-total"><dt>Каса зараз</dt><dd>{money(week.closingMinor)}</dd></div>
      </dl>
    </div>
  </section>;
}

/** What each worker's count stands for. */
const jobTexts: Record<WorkerJob, string> = { clear: 'прибрав столів', wash: 'помив посуду', cook: 'приготував страв', order: 'прийнято замовлень', deliver: 'подано страв', chop: 'нарізано заготовок' };

export function DayReport({ seed, items, report, days, week = null, advice = null, scene = null, next, save }: { seed: number; items: readonly string[]; report: Report; days?: DayRecord[]; week?: WeekReport | null; advice?: Advice | null; scene?: SceneId | null; next: (tab?: NightTab) => void; save?: () => Promise<boolean> }) {
  const dishOf = useDishOf();
  const best = Object.entries(report.tally.served).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const losses = Object.entries(report.tally.lost) as [LossReason, number][];
  return <section className="strategy-screen" aria-labelledby="day-title">
    <div className="strategy-content">
      <h2 id="day-title">Вечір · День {report.day}</h2>
      <UpdateNote save={save} />
      <DistrictBulletin seed={seed} items={items} day={report.day + 1} />
      {scene && <StoryLines sceneId={scene} />}
      {week && <Week week={week} />}
      {advice && <section className="report-advice" aria-labelledby="advice-title">
        <h3 id="advice-title">{advice.title}</h3>
        <p>{advice.text}</p>
        {/* Each choice goes to the night, on the tab where it is made. */}
        <div>{advice.choices.map(({ tab, label, note }) => <button key={label} type="button" onClick={event => { if (event.detail <= 1) next(tab); }}>
          {label}{note && <small>{note}</small>}
        </button>)}</div>
      </section>}
      <div className="report-rating">
        <h3>Рейтинг</h3>
        <p>Було {starsText(report.reputationBefore)} → стало {starsText(report.reputation)} · відгуків: {report.reviewCount}</p>
        {(report.groups.length > 0 || report.closedEarly) && <ul>
          {report.closedEarly && <li><strong>Зачинилися раніше.</strong> Один відгук лише про надійність: {EARLY_CLOSE_SCORE} зі 100.</li>}
          {report.groups.map(({ factor, good, count }) => <li key={`${factor}-${good}`}>
            <strong>{reviewTexts[factor].name} · {good ? 'похвала' : 'скарга'} ×{count}.</strong> {reviewTexts[factor][good ? 'good' : 'bad']}
          </li>)}
        </ul>}
      </div>
      <div className="report-growth">
        <h3>Досвід</h3>
        {(Object.keys(heroRoles) as HeroId[]).map(id => { const { level, xp, sp, today } = report.growth[id]; return <p key={id}>
          <strong>{heroRoles[id].name}</strong> · +{today} досвіду · рівень {level} ({xp}/{levelCost(level)}) · вільних очок навичок: {sp}
        </p>; })}
      </div>
      {report.mastered.length > 0 && <div className="report-mastery">
        <h3>Майстерність</h3>
        <ul>{report.mastered.map(({ dishId, stage, bonus }) => <li key={dishId}><strong>{dishOf(dishId)!.name}</strong> — тепер {stage}: +{bonus} до якості.</li>)}</ul>
      </div>}
      {report.shifts.map(({ workerId, short }) => { const { name, jobs } = findWorker(workerId)!; const done = jobs.flatMap(job => report.tally.helped[job] ? [`${jobTexts[job]}: ${report.tally.helped[job]}`] : []); return <div className="report-helper" key={workerId}>
        <h3>{name} сьогодні</h3>
        <p>{done.length ? done.join(' · ') : 'Роботи не знайшлося.'}</p>
        {short && <p>Каси не вистачило на всю плату: {name} не вийде, доки не повернеш на зміну в «Персоналі».</p>}
      </div>; })}
      <div className="report-grid">
        <div><h3>Підсумок дня</h3><dl>
          <div><dt>Виручка</dt><dd>{money(report.revenueMinor)}</dd></div>
          {report.tally.tipsMinor > 0 && <div><dt>З них чайові</dt><dd>{money(report.tally.tipsMinor)}</dd></div>}
          <div><dt>Собівартість</dt><dd>{money(report.cogsMinor)}</dd></div>
          <div><dt>Списано</dt><dd>{money(report.wasteMinor)}</dd></div>
          <Wasted wasted={report.tally.wasted} />
          <div><dt>Утримання</dt><dd>{money(report.upkeepMinor)}</dd></div>
          {report.repairMinor > 0 && <div><dt>Ремонт</dt><dd>{money(report.repairMinor)}</dd></div>}
          {report.wagesMinor > 0 && <div><dt>Зарплата</dt><dd>{money(report.wagesMinor)}</dd></div>}
          <div className="report-total"><dt>Результат</dt><dd>{money(report.resultMinor)}</dd></div>
          <div><dt>Середній чек</dt><dd>{money(report.averageCheckMinor)}</dd></div>
        </dl></div>
        <div><h3>Гості та каса</h3><dl>
          <div><dt>Прийшло</dt><dd>{report.tally.arrived}</dd></div>
          <div><dt>Обслуговано</dt><dd>{report.tally.paid}</dd></div>
          <div><dt>Втрачено</dt><dd>{losses.reduce((sum, [, count]) => sum + count, 0)}</dd></div>
          {losses.map(([reason, count]) => <div key={reason}><dt>{reasons[reason]}</dt><dd>{count}</dd></div>)}
          {Object.entries(report.tally.missing).map(([id, times]) => <div key={id}><dt>Бракувало: {dishOf(id)!.name}</dt><dd>×{times}</dd></div>)}
          <div><dt>Найкраща страва</dt><dd>{best.length ? `${dishOf(best[0]![0])?.name ?? best[0]![0]} · ${best[0]![1]}` : 'Ще немає'}</dd></div>
          <div><dt>Каса на початку</dt><dd>{money(report.openingMinor)}</dd></div>
          {(report.debtMinor > 0 || report.repaymentMinor > 0) && <>
            <div><dt>Повернення позики</dt><dd>{money(report.repaymentMinor)}</dd></div>
            <div><dt>Лишилося повернути</dt><dd>{money(report.debtMinor)}</dd></div>
          </>}
          <div><dt>Каса зараз</dt><dd>{money(report.closingMinor)}</dd></div>
        </dl></div>
        <div><h3>Минула ніч</h3><dl>
          <div><dt>Закупівлі</dt><dd>{money(report.lastNight.purchasesMinor)}</dd></div>
          <div><dt>Обладнання</dt><dd>{money(report.lastNight.equipmentMinor)}</dd></div>
          <div><dt>Продано обладнання</dt><dd>{money(report.lastNight.resaleMinor)}</dd></div>
          {report.lastNight.loanMinor > 0 && <div><dt>Позика</dt><dd>{money(report.lastNight.loanMinor)}</dd></div>}
        </dl></div>
      </div>
      <button type="button" onClick={event => { if (event.detail <= 1) next(); }}>До ночі</button>
      {days && <HistoryReport days={days} />}
    </div>
  </section>;
}
