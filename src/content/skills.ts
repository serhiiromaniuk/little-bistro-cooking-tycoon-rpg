import type { HeroId } from '../core/state.ts';

export interface Skill {
  id: string; owner: HeroId; name: string; text: string; effect: string;
  prerequisites: readonly string[]; costSp: number; position: { x: number; y: number };
}

export const skills: readonly Skill[] = [
  { id: 'F01', owner: 'hero-1', name: 'Точна рука', text: 'Рух за дошкою та стільницею діє на один тік довше.', effect: 'stroke', prerequisites: [], costSp: 1, position: { x: 0, y: 0 } },
  { id: 'F03', owner: 'hero-1', name: 'Не перша моя сковорідка', text: 'Вікно готовності довше на 15%.', effect: 'ready', prerequisites: ['F01'], costSp: 1, position: { x: 1, y: 0 } },
  { id: 'D01', owner: 'hero-2', name: 'Цікаві спостереження', text: 'Відкриває книгу гостей.', effect: 'book', prerequisites: [], costSp: 1, position: { x: 0, y: 1 } },
  { id: 'D03', owner: 'hero-2', name: 'Посмішка нічого не коштує', text: 'Привітання додає 10% початкового терпіння.', effect: 'greeting', prerequisites: [], costSp: 1, position: { x: 1, y: 1 } },
];
export const findSkill = (id: string) => skills.find(skill => skill.id === id);
