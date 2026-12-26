// Building works (TR §3.3 «T27 works»): bought at night, counted once at every close, open the
// morning after the last one.
import { findProject } from '../content/projects.ts';
import { findSkill } from '../content/skills.ts';
import { post, UPKEEP_MINOR } from './ledger.ts';
import type { GameState } from './state.ts';

/** The project that was bought and is not open yet; with no days left it opens in the morning. */
export interface Works { projectId: string; daysLeft: number }

export type ProjectRejection = 'wrong-phase' | 'unknown-project' | 'already-built' | 'project-running' | 'not-enough-money';
export interface ProjectEvent { type: 'PROJECT_STARTED'; projectId: string }

export function startProject(state: GameState, projectId: string): ProjectEvent[] | ProjectRejection {
  if (state.phase !== 'night') return 'wrong-phase';
  const project = findProject(projectId);
  if (!project) return 'unknown-project';
  if (state.built.includes(projectId)) return 'already-built';
  if (state.works) return 'project-running';
  if (!post(state, 'equipment', project.priceMinor, projectId)) return 'not-enough-money';
  state.works = { projectId, daysLeft: project.days };
  return [{ type: 'PROJECT_STARTED', projectId }];
}

/** The projects whose work is done, open already or from the next morning. */
export function finishedProjects({ built, works }: Pick<GameState, 'built' | 'works'>): string[] {
  return works && !works.daysLeft ? [...built, works.projectId] : built;
}

/** What one open day costs, the rooms of the finished projects and the learned skills included. */
export function upkeepOf(state: Pick<GameState, 'built' | 'works' | 'skills'>): number {
  const rooms = finishedProjects(state).reduce((sum, id) => sum + findProject(id)!.upkeepMinor, UPKEEP_MINOR);
  return state.skills.reduce((sum, id) => sum + (findSkill(id)?.upkeepMinor ?? 0), rooms);
}

/** A day has closed, an early close too. Call once a day, after its upkeep is paid. */
export function countWorkDay({ works }: GameState): void {
  if (works?.daysLeft) works.daysLeft -= 1;
}

/** A new morning: finished rooms open, with their tables clean. */
export function openRooms(state: GameState): void {
  const { works } = state;
  if (!works || works.daysLeft) return;
  state.built.push(works.projectId);
  state.works = null;
  for (const tableId of Object.keys(findProject(works.projectId)!.adds.seats)) state.tableWares[tableId] = null;
}
