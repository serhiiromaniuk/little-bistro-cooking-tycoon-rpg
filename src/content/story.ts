// What the first service teaches (TR §3.3 «T19 story»). A text must fit the small hint card.
// Node may run content files directly, so keep this one free of runtime imports.
import type { GuestTypeId } from './guests.ts';

export interface Lesson {
  /** Saved in `story.learned`, so never renamed. */
  id: string;
  title: string;
  /** Said on the card and listed on the pause screen. */
  text: string;
  /** What the card says instead at a particular station. */
  at?: Readonly<Record<string, string>>;
}

/** In the order the pause screen lists them: the way of one order, then the chores. */
export const lessons = [
  { id: 'open', title: 'Відкриття', text: 'Торкнися «Відкрити», щоб пустити гостей.' },
  { id: 'order', title: 'Замовлення', text: 'Торкнися стола гостя, щоб прийняти замовлення.' },
  { id: 'load', title: 'Плита', text: 'Торкнися плити, щоб готувати замовлене.', at: { counter: 'Тост спершу збирають: торкнися стійки.' } },
  { id: 'take', title: 'Готовність', text: 'Готово! Торкнися плити, щоб зняти страву.' },
  { id: 'plate', title: 'Викладка', text: 'Торкнися стійки, щоб викласти страву.' },
  { id: 'pass', title: 'Видача', text: 'Торкнися видачі, щоб передати страву в зал.' },
  { id: 'serve', title: 'Подача', text: 'Віднеси страву гостю: торкнися стола.', at: { pass: 'Забери страву з видачі.' } },
  { id: 'pay', title: 'Оплата', text: 'Торкнися каси, щоб прийняти гроші.' },
  { id: 'clear', title: 'Брудний стіл', text: 'Торкнися брудного стола, щоб прибрати.' },
  { id: 'wash', title: 'Миття', text: 'Торкнися мийки, щоб помити посуд.' },
] as const satisfies readonly Lesson[];

export type LessonId = typeof lessons[number]['id'];

export function findLesson(id: string): (Lesson & { id: LessonId }) | undefined {
  return lessons.find(lesson => lesson.id === id);
}

/** How a hint calls the station it points at. */
export const stationNames: Readonly<Record<string, string>> = {
  stove: 'плита', counter: 'стійка', sink: 'мийка', pass: 'видача', 'cash-desk': 'каса', 'table-1': 'стіл 1', 'table-2': 'стіл 2',
};

/** The guest who opens a new game: patient, hands the cup back and asks for the shortest recipe. */
export const firstGuest: { id: string; type: GuestTypeId; dishId: string } = { id: 'g1-1', type: 'grandma', dishId: 'tea' };
