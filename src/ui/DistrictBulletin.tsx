import type { ReactNode } from 'react';
import { breakdownOf } from '../core/breakdowns';
import { guestTypes } from '../content/guests';
import type { DemandEffect, DistrictNews } from '../content/district';
import { districtOf, DISTRICT_FROM_DAY } from '../core/district';
import { ClosedRooms } from './works';

function effectText(effect: DemandEffect): string {
  const who = effect.guest ? guestTypes.find(guest => guest.id === effect.guest)!.name : 'Усі гості';
  const when = effect.hours ? `, ${effect.hours.from}:00–${effect.hours.to}:00` : ', увесь день';
  return `${who}${when}: ${effect.percent > 0 ? '+' : ''}${effect.percent}% до попиту`;
}

function News({ item }: { item: DistrictNews }) {
  return <div><strong>{item.headline}</strong><p>{item.forecast}</p>
    {item.effects.length > 0 && <ul>{item.effects.map((effect, i) => <li key={i}>{effectText(effect)}</li>)}</ul>}
  </div>;
}

/**
 * `items` decide what can break and `finished` what the weather can shut; `repaired` drops this morning's fault once it is paid for.
 * `folded` is the night's one row of headlines, which opens to the full text.
 */
export function DistrictBulletin({ seed, day, items, finished = [], morning = false, repaired = false, folded = false, children }: { seed: number; day: number; items: readonly string[]; finished?: readonly string[]; morning?: boolean; repaired?: boolean; folded?: boolean; children?: ReactNode }) {
  if (day < DISTRICT_FROM_DAY) return null;
  const { weather, event } = districtOf(seed, day);
  const breakdown = repaired ? null : breakdownOf(seed, day, items);
  const text = <>
    {breakdown && <div><strong>{breakdown.fault.headline}</strong><p>{morning ? breakdown.stillWorks : breakdown.fault.forecast}</p>{!morning && <p>{breakdown.stillWorks}</p>}</div>}
    {morning ? <><p>{weather.headline}{event && ` · ${event.headline}`}</p><ClosedRooms finished={finished} seed={seed} day={day} when="сьогодні" /></>
      : <><ClosedRooms finished={finished} seed={seed} day={day} when="завтра" /><News item={weather} />{event ? <News item={event} /> : <p>Новин району немає.</p>}</>}
  </>;
  return <section className={morning ? 'story-lines district-morning' : 'district-bulletin'} aria-label="Районний вісник">
    {folded ? <details>
      <summary data-broken={breakdown ? true : undefined}>
        <span className="short-headline">Вісник на завтра{breakdown && <strong> · ⚠ Поломка</strong>}</span>
        <span className="headlines">Вісник на завтра: {breakdown && <><strong>⚠ Поломка: {breakdown.fault.headline}</strong> · </>}{weather.headline}{event && ` · ${event.headline}`}</span>
      </summary>
      {text}
    </details> : <><h3>Районний вісник · {morning ? 'сьогодні' : 'завтра'}</h3>{text}</>}
    {children}
  </section>;
}
