import { money } from '../content/money';
import { findProject } from '../content/projects';
import { findSkill } from '../content/skills';
import { TICKS_PER_GAME_HOUR } from '../core/shift';
import { finishedProjects, upkeepOf } from '../core/works';
import type { NightData } from './NightScreen';

/** The clock this many ticks of service after 09:00. */
export function clockAt(ticks: number): string {
  const minutes = (9 * 60 + ticks * 60 / TICKS_PER_GAME_HOUR) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

const dayForms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'день', few: 'дні' };
export const daysText = (days: number) => `${days} ${dayForms[new Intl.PluralRules('uk-UA').select(days)] ?? 'днів'}`;

/** What an open day costs now, what skills and rooms add to it, and what rooms will add once they open. */
export function Upkeep({ data }: { data: Pick<NightData, 'built' | 'works' | 'skills'> }) {
  const now = upkeepOf(data);
  const open = finishedProjects(data).map(id => findProject(id)!);
  const dear = data.skills.map(id => findSkill(id)!).filter(skill => skill.upkeepMinor);
  const building = data.works?.daysLeft ? findProject(data.works.projectId)! : null;
  return <p>Утримання {money(now)} за день
    {[...open, ...dear].map(({ id, name, upkeepMinor }) => `, з них «${name}» — ${money(upkeepMinor!)}`)}
    {building && `; коли відкриється «${building.name}» — ${money(now + building.upkeepMinor)}`}.</p>;
}
