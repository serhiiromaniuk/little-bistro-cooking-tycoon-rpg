import { findDish } from '../content/dishes';
import { heroRoles } from '../content/heroes';
import type { SceneId } from '../content/story';
import { reviewTexts, starsText } from '../content/reviews';
import type { EveningReport as Report, LossReason } from '../core/day';
import { levelCost } from '../core/growth';
import type { HeroId } from '../core/state';
import { StoryLines } from './StoryLines';
import { UpdateNote } from './UpdateNote';

const reasons: Record<LossReason, string> = {
  full: 'Немає місць', queue: 'Не дочекалися в черзі', service: 'Не дочекалися замовлення',
  food: 'Не дочекалися страви', refused: 'Замовлення відхилено', stockout: 'Немає продуктів', 'priced-out': 'Не вистачило на страву', informed: 'Пішли після дошки меню', closed: 'Бістро зачинилося',
};
const money = (minor: number) => `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(minor / 100)} ₴`;

export function DayReport({ report, scene = null, next, save }: { report: Report; scene?: SceneId | null; next: () => void; save?: () => Promise<boolean> }) {
  const best = Object.entries(report.tally.served).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const losses = Object.entries(report.tally.lost) as [LossReason, number][];
  return <section className="strategy-screen" aria-labelledby="day-title">
    <div className="strategy-content">
      <h2 id="day-title">Вечір · День {report.day}</h2>
      <UpdateNote save={save} />
      {scene && <StoryLines sceneId={scene} />}
      <div className="report-rating">
        <h3>Рейтинг</h3>
        <p>Було {starsText(report.reputationBefore)} → стало {starsText(report.reputation)} · відгуків: {report.reviewCount}</p>
        {report.groups.length > 0 && <ul>{report.groups.map(({ factor, good, count }) => <li key={`${factor}-${good}`}>
          <strong>{reviewTexts[factor].name} · {good ? 'похвала' : 'скарга'} ×{count}.</strong> {reviewTexts[factor][good ? 'good' : 'bad']}
        </li>)}</ul>}
      </div>
      <div className="report-growth">
        <h3>Досвід</h3>
        {(Object.keys(heroRoles) as HeroId[]).map(id => { const { level, xp, sp, today } = report.growth[id]; return <p key={id}>
          <strong>{heroRoles[id].name}</strong> · +{today} досвіду · рівень {level} ({xp}/{levelCost(level)}) · вільних очок навичок: {sp}
        </p>; })}
      </div>
      <div className="report-grid">
        <div><h3>Підсумок дня</h3><dl>
          <div><dt>Виручка</dt><dd>{money(report.revenueMinor)}</dd></div>
          <div><dt>Собівартість</dt><dd>{money(report.cogsMinor)}</dd></div>
          <div><dt>Списано</dt><dd>{money(report.wasteMinor)}</dd></div>
          <div><dt>Утримання</dt><dd>{money(report.upkeepMinor)}</dd></div>
          <div className="report-total"><dt>Результат</dt><dd>{money(report.resultMinor)}</dd></div>
          <div><dt>Середній чек</dt><dd>{money(report.averageCheckMinor)}</dd></div>
        </dl></div>
        <div><h3>Гості та каса</h3><dl>
          <div><dt>Прийшло</dt><dd>{report.tally.arrived}</dd></div>
          <div><dt>Обслуговано</dt><dd>{report.tally.paid}</dd></div>
          <div><dt>Втрачено</dt><dd>{losses.reduce((sum, [, count]) => sum + count, 0)}</dd></div>
          {losses.map(([reason, count]) => <div key={reason}><dt>{reasons[reason]}</dt><dd>{count}</dd></div>)}
          <div><dt>Найкраща страва</dt><dd>{best.length ? `${findDish(best[0]![0])?.name ?? best[0]![0]} · ${best[0]![1]}` : 'Ще немає'}</dd></div>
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
    </div>
  </section>;
}
