import { guestTypes } from '../content/guests';
import type { DemandEffect, DistrictNews } from '../content/district';
import { districtOf, DISTRICT_FROM_DAY } from '../core/district';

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

export function DistrictBulletin({ seed, day, morning = false }: { seed: number; day: number; morning?: boolean }) {
  if (day < DISTRICT_FROM_DAY) return null;
  const { weather, event } = districtOf(seed, day);
  return <section className={morning ? 'story-lines district-morning' : 'district-bulletin'} aria-label="Районний вісник">
    <h3>Районний вісник · {morning ? 'сьогодні' : 'завтра'}</h3>
    {morning ? <p>{weather.headline}{event && ` · ${event.headline}`}</p> : <><News item={weather} />{event ? <News item={event} /> : <p>Новин району немає.</p>}</>}
  </section>;
}
