import type { HeroId } from '../core/state.ts';

export interface Skill {
  id: string; owner: HeroId; name: string; text: string; effect: string;
  prerequisites: readonly string[]; costSp: number; position: { x: number; y: number };
}

export const skills: readonly Skill[] = [
  { id: 'F01', owner: 'hero-1', name: 'Точна рука', text: 'Кожен вдалий рух за дошкою та стільницею прискорює роботу на 0,1 с довше.', effect: 'stroke', prerequisites: [], costSp: 1, position: { x: 0, y: 0 } },
  { id: 'F03', owner: 'hero-1', name: 'Не перша моя сковорідка', text: 'Страва на плиті лишається готовою на 15% довше, перш ніж почне пригоряти.', effect: 'ready', prerequisites: ['F01'], costSp: 1, position: { x: 1, y: 0 } },
  { id: 'D01', owner: 'hero-2', name: 'Цікаві спостереження', text: 'Відкриває книгу гостей: Міра записує, хто повертається, хто лишає страву і що кому смакує.', effect: 'book', prerequisites: [], costSp: 1, position: { x: 0, y: 1 } },
  { id: 'D03', owner: 'hero-2', name: 'Посмішка нічого не коштує', text: 'Привітаний гість чекає довше: одразу отримує ще 10% свого повного терпіння.', effect: 'greeting', prerequisites: [], costSp: 1, position: { x: 0, y: 2 } },
];
export const findSkill = (id: string) => skills.find(skill => skill.id === id);
