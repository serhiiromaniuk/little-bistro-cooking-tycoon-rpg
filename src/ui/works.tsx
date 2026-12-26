import { money } from '../content/money';
import { findProject } from '../content/projects';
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

/** What an open day costs now, and what the rooms add to it or will add once they open. */
export function Upkeep({ data }: { data: Pick<NightData, 'built' | 'works'> }) {
  const now = upkeepOf(data);
  const open = finishedProjects(data).map(id => findProject(id)!);
  const building = data.works?.daysLeft ? findProject(data.works.projectId)! : null;
  return <p>Утримання {money(now)} за день
    {open.map(({ id, name, upkeepMinor }) => `, з них «${name}» — ${money(upkeepMinor)}`)}
    {building && `; коли відкриється «${building.name}» — ${money(now + building.upkeepMinor)}`}.</p>;
}
