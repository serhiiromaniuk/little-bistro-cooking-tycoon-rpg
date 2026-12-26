import { money } from '../content/money';
import { findProject } from '../content/projects';
import { findSkill } from '../content/skills';
import { TICKS_PER_GAME_HOUR } from '../core/shift';
import { weatherOf } from '../core/district';
import { closedBy, finishedProjects, upkeepOf } from '../core/works';
import type { NightData } from './NightScreen';

/** The clock this many ticks of service after 09:00. */
export function clockAt(ticks: number): string {
  const minutes = (9 * 60 + ticks * 60 / TICKS_PER_GAME_HOUR) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

const dayForms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'день', few: 'дні' };
export const daysText = (days: number) => `${days} ${dayForms[new Intl.PluralRules('uk-UA').select(days)] ?? 'днів'}`;

/** What an open day costs now, what skills and rooms add to it, and what rooms will add once they open. */
/** Why this weather shuts an outdoor room, in the player's words. */
export const closingWeather = (seed: number, day: number) => weatherOf(seed, day).id === 'frost' ? 'мороз' : 'дощ';

/** The rooms of these finished projects that the weather of `day` keeps shut. */
export function ClosedRooms({ finished, seed, day, when }: { finished: readonly string[]; seed: number; day: number; when: 'сьогодні' | 'завтра' }) {
  return <>{finished.map(id => findProject(id)!).filter(project => closedBy(project, seed, day))
    .map(({ id, name }) => <p key={id}><strong>{name} {when} зачинена: {closingWeather(seed, day)}.</strong></p>)}</>;
}

export function Upkeep({ data }: { data: Pick<NightData, 'built' | 'works' | 'skills'> }) {
  const now = upkeepOf(data);
  const open = finishedProjects(data).map(id => findProject(id)!);
  const dear = data.skills.map(id => findSkill(id)!).filter(skill => skill.upkeepMinor);
  const building = data.works?.daysLeft ? findProject(data.works.projectId)! : null;
  return <p>Утримання {money(now)} за день
    {[...open, ...dear].map(({ id, name, upkeepMinor }) => `, з них «${name}» — ${money(upkeepMinor!)}`)}
    {building && `; коли відкриється «${building.name}» — ${money(now + building.upkeepMinor)}`}.</p>;
}
