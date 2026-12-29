// The list «Місця й дії» (Playtest2 §5): every place and table with what a tap would do there now.
// Nothing is judged here a second time: the tap is tried on a copy of the state and its outcome is put
// into words.
import { findDish, type Dish } from '../content/dishes';
import { heroRoles } from '../content/heroes';
import { findOperation } from '../content/operations';
import { dispatch, type Command, type CommandResult, type DomainEvent } from '../core/commands';
import { isAwaiting, spotOf } from '../core/movement';
import { kitchenMove, offersShelf, useTarget, DESK_ID, ENTRANCE_ID } from '../core/orders';
import { createPauseController } from '../core/pause';
import { nextStep, TAKE_ID } from '../core/recipes';
import { findEntry, roomOf } from '../core/room';
import { isInstalled, worksAt, type CharacterState, type GameState } from '../core/state';

/** `ready`: a tap there does something. Otherwise `text` is why not, or what the place is for. */
export interface PlaceRow { id: string; name: string; text: string; ready: boolean }

/** A tap on a place: a command for the core, or the board's chooser, which is no command yet. */
export type Tap = Command | { type: 'PREP_CHOOSER'; dishId: string };

export interface Judge {
  tapOf: (targetId: string) => Tap;
  /** Call before the command: what the tap would then say, about the place or about a refusal. */
  wordsOf: (command: Command) => (result: CommandResult) => { idle?: string; refused: string | null };
  /** The words of a reason met on arrival. */
  reason: (reason: string, targetId: string) => string | undefined;
  dish: (dishId: string) => Dish;
}

/** What is said where a tap only walks and the place has no words of its own. */
const nobody: Partial<Record<string, string>> = { [DESK_ID]: 'Ніхто не чекає на оплату', [ENTRANCE_ID]: 'Вітати зараз нікого' };

const counterWords = (dish: Dish, step: string | null): string => step === 'plate' ? (dish.words?.plate ? 'Налити' : 'Викласти')
  : step === 'mix' ? dish.words?.mix?.[1].replace(' на стільниці', '') ?? 'Перемішати' : 'Зібрати';

/** The words for what the tap did to the copy, or null when it only walks. */
function actionWords(targetId: string, hero: CharacterState, events: readonly DomainEvent[], { dish }: Judge): string | null {
  /** The event of this type; all that are asked for their dish carry one. */
  const find = (type: DomainEvent['type']) => events.find(event => event.type === type) as { dishId: string; operationId: string } | undefined;
  const named = (dishId: string) => dish(dishId).name;
  const taken = find('DISH_TAKEN'), loaded = find('DISH_LOADED');
  if (taken) return `Зняти з плити: ${named(taken.dishId)}${loaded ? ` · поставити: ${named(loaded.dishId)}` : ''}`;
  if (loaded) return `Поставити на плиту: ${named(loaded.dishId)}`;
  if (find('DISH_DISCARDED')) return 'Викинути пригоріле';
  if (find('ORDER_TAKEN')) return 'Прийняти замовлення';
  const served = find('FOOD_SERVED');
  if (served) return `Подати: ${named(served.dishId)}`;
  if (find('ORDER_PAID')) return 'Взяти оплату';
  const picked = find('FOOD_PICKED');
  if (picked) return `Взяти з видачі: ${named(picked.dishId)}`;
  const passed = find('FOOD_PASSED');
  if (passed) return `Поставити на видачу: ${named(passed.dishId)}`;
  const aside = find('FOOD_SET_ASIDE');
  if (aside) return `Відкласти: ${named(aside.dishId)}`;
  const back = find('FOOD_TAKEN_BACK');
  if (back) return `Забрати з полиці: ${named(back.dishId)}`;
  if (find('WARE_TAKEN')) return 'Забрати брудний посуд';
  if (find('WARE_PUT')) return 'Поставити посуд на стійку';
  const assigned = find('TASK_ASSIGNED');
  const greeted = find('GUEST_GREETED');
  if (assigned) {
    const operation = assigned.operationId;
    const dishId = hero.task?.dishId ?? find('INGREDIENTS_TAKEN')?.dishId ?? hero.carrying?.dishId;
    if (operation === TAKE_ID) return `Взяти ${dish(dishId!).take}`;
    if (operation === 'chop') return `Нарізати: ${named(dishId!)}`;
    if (operation === 'assemble' || operation === 'mix') return `${counterWords(dish(dishId!), nextStep(hero.carrying!))}: ${named(dishId!)}`;
    if (operation === 'board') return greeted ? 'Привітати гостей і написати меню' : 'Написати меню на дошці';
    return ({ wash: 'Помити посуд', stack: 'Скласти посуд', clear: 'Прибрати стіл', warn: 'Попередити про затримку' } as Record<string, string>)[operation] ?? findOperation(operation)!.name;
  }
  if (find('STOP_ADDED')) return 'Прибрати наступним';
  // A guest who finds nothing to order is greeted all the same.
  if (greeted || find('GUEST_LEFT')) return targetId === ENTRANCE_ID ? 'Привітати гостей' : 'Прийняти замовлення';
  return null;
}

function answer(state: GameState, targetId: string, judge: Judge): Pick<PlaceRow, 'text' | 'ready'> {
  const no = (text: string) => ({ text, ready: false });
  const active = state.characters.find(({ id }) => id === state.activeCharacterId)!;
  if (!worksAt(active.id, targetId)) return no(`Це робота ${heroRoles[active.id === 'hero-1' ? 'hero-2' : 'hero-1'].genitive}`);
  const tap = judge.tapOf(targetId);
  if (tap.type === 'PREP_CHOOSER') return { text: 'Заготувати порції', ready: true };
  const words = judge.wordsOf(tap);
  const trial = structuredClone(state);
  const result = dispatch(trial, createPauseController(), tap);
  const { idle, refused } = words(result);
  if (!result.accepted) {
    const stove = targetId === 'stove' || targetId === 'stove2' ? targetId : null;
    return no(stove && offersShelf(state, active, stove) ? 'Руки зайняті · можна відкласти й зняти' : idle ?? refused!);
  }
  if (idle) return no(idle);
  const hero = trial.characters.find(({ id }) => id === active.id)!;
  let events = result.events;
  if (active.walk?.targetId === targetId && isAwaiting(active.walk)) return no('Чекає на гостя');
  // What a walk does, it does on arrival.
  if (tap.type === 'WALK' && hero.walk?.targetId === targetId && !isAwaiting(hero.walk)) {
    hero.cell = spotOf({ cell: hero.cell, path: hero.walk.path });
    hero.walk = null;
    events = [...events, ...useTarget(trial, hero, targetId)];
  }
  const skipped = events.find(event => event.type === 'ACTION_SKIPPED');
  if (skipped) return no(judge.reason(skipped.reason, targetId) ?? findEntry(targetId)!.idle ?? 'Тут зараз нічого робити');
  const action = hero.walk?.targetId === targetId && isAwaiting(hero.walk) ? 'Зачекати на оплату' : actionWords(targetId, hero, events, judge);
  if (action) {
    const number = kitchenMove(state, targetId)?.number;
    return { text: number && active.id === 'hero-1' ? `${action} · замовлення ${number}` : action, ready: true };
  }
  const { task } = hero;
  if (tap.type === 'ASSIGN_TASK' && task) return no(`Уже триває: ${findOperation(task.operationId)!.name.toLowerCase()}`);
  return no(nobody[targetId] ?? findEntry(targetId)!.idle ?? 'Тут зараз нічого робити');
}

/** Every place in the room, those of the hero in front first. */
export function placeRows(state: GameState, judge: Judge): PlaceRow[] {
  return roomOf(state).layout.entries.filter(({ id }) => isInstalled(state, id))
    .sort((a, b) => Number(!worksAt(state.activeCharacterId, a.id)) - Number(!worksAt(state.activeCharacterId, b.id)))
    .map(({ id, name, listName }) => ({ id, name: listName ?? name, ...answer(state, id, judge) }));
}
