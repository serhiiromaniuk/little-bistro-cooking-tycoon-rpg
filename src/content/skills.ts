import type { HeroId } from '../core/state.ts';

export interface Skill {
  /** `joint` nodes are learned by both heroes together, and each pays `costSp`. */
  id: string; owner: HeroId | 'joint'; name: string; text: string; effect: string;
  prerequisites: readonly string[]; costSp: number; position: { x: number; y: number };
  /** Something that must have happened in the run first. */
  unlock?: 'write-off' | 'breaks' | 'bulletin' | 'stable-dish';
  /** Not on the map at all, nor its links, until that has happened. */
  hidden?: true;
  /** Its effect is not built yet: it can be read, not learned. */
  comingSoon?: true;
  /** What learning it costs in money, on top of the SP. */
  costMinor?: number;
  /** A new mechanic, hire or purchase: learning it asks once more. */
  large?: true;
  /** While learned: this many percent of the base off the time of every station. */
  quickerPercent?: number;
  /** While learned: added to what an open day costs. */
  upkeepMinor?: number;
  /** What the confirmation says it brings, before it is learned. */
  gains?: string;
}

// What each joint choice adds to a bill, on top of any preparation tip (GDD §8 Keystone). TUNE.
/** J04: a delivery this quick. */
export const FUTURE_TIP = { ticks: 600, minor: 500 };
/** J03: Lev's own dish at least this good. */
export const TRADITION_TIP = { quality: 90, minor: 300 };
/** J05: every visit of one of «свої», who come in place of some of the new guests. */
export const REGULAR_PLACE = { tipMinor: 1000, demandScale: 0.95, guests: ['regular', 'oksana', 'taras'] as readonly string[] };
export const KEYSTONE_TIPS = [FUTURE_TIP.minor, TRADITION_TIP.minor, REGULAR_PLACE.tipMinor] as const;

/** Whose SP the node takes, and gets back. */
export const payersOf = ({ owner }: Pick<Skill, 'owner'>): readonly HeroId[] => owner === 'joint' ? ['hero-1', 'hero-2'] : [owner];

/** Shifts with a break that F12 waits for. */
export const BREAKS_NEEDED = 3;

export const KEYSTONES = ['J03', 'J04', 'J05'] as const;
export const competingKeystone = (id: string, owned: readonly string[]) =>
  KEYSTONES.includes(id as typeof KEYSTONES[number]) ? owned.find(other => other !== id && KEYSTONES.includes(other as typeof KEYSTONES[number])) : undefined;

export const skills: readonly Skill[] = [
  { id: 'F01', owner: 'hero-1', name: 'Точна рука', text: 'За дошкою та стільницею кожен вдалий рух прискорює роботу на 0,7 с замість 0,6 с.', effect: 'stroke', prerequisites: [], costSp: 1, position: { x: 0, y: 0 } },
  { id: 'F02', owner: 'hero-1', name: 'На око', text: 'Під час перемішування та збирання за стільницею вистачає на п’яту частину коротшого руху пальцем.', effect: 'swipe', prerequisites: ['F01'], costSp: 1, position: { x: 1, y: 1 } },
  { id: 'F03', owner: 'hero-1', name: 'Не перша моя сковорідка', text: 'Страва на плиті лишається готовою на 15% довше, перш ніж почне пригоряти.', effect: 'ready', prerequisites: ['F01'], costSp: 1, position: { x: 1, y: 0 } },
  { id: 'F04', owner: 'hero-1', name: 'Вогонь — мій друг', text: 'Лев раніше помічає, що страва ось-ось буде готова, а вікно готовності стає довшим ще на 10%.', effect: 'warning', prerequisites: ['F03'], costSp: 1, position: { x: 2, y: 0 } },
  { id: 'F05', owner: 'hero-1', name: 'Кулінарні спогади', text: 'Відкриває в магазині книги домашніх сніданків та італійської кухні.', effect: 'breakfast-book', prerequisites: [], costSp: 1, position: { x: 3, y: 0 } },
  { id: 'F06', owner: 'hero-1', name: 'З нічого — вечеря', text: 'Коли продукту бракує, на кухні беруть схожий: олію замість масла, воду замість бульйону тощо. Кожна заміна знижує якість страви.', effect: 'substitutes', prerequisites: ['F05'], costSp: 1, position: { x: 3, y: 2 } },
  { id: 'F07', owner: 'hero-1', name: 'Кожному своє місце', text: 'Відкриває в магазині контейнери: Лев нарізає заготовки наперед, до 6 порцій, і вони чекають на замовлення.', effect: 'containers', prerequisites: [], costSp: 1, position: { x: 0, y: 1 }, unlock: 'write-off', large: true },
  { id: 'F08', owner: 'hero-1', name: 'Акуратні заготовки', text: 'Заготовки Лева й Олі зберігаються на день довше, але не довше, ніж найменш стійкий продукт у них.', effect: 'longer-prep', prerequisites: ['F07'], costSp: 1, position: { x: 0, y: 2 }, unlock: 'write-off', hidden: true },
  { id: 'F09', owner: 'hero-1', name: 'Дві справи одразу', text: 'Поки Лев зайнятий, йому можна поставити в чергу ще одну кухонну справу — нарізати, стати за стільницю чи помити посуд. Він візьметься за неї, щойно скінчить поточну.', effect: 'cook-queue', prerequisites: ['F07'], costSp: 1, position: { x: 1, y: 2 } },
  { id: 'F10', owner: 'hero-1', name: 'Старий вовк біля плити', text: 'Уночі в «Персоналі» можна найняти кухаря й навчати його страв, які Лев знає досконало. З кухарем на зміні відкриваються довгі дні.', effect: 'hire-cook', prerequisites: ['F09'], costSp: 1, position: { x: 2, y: 2 }, large: true },
  { id: 'F11', owner: 'hero-1', name: 'Спочатку — чай', text: 'Раз за зміну Лев може перепочити 15 ігрових хвилин і повернути собі 45 хвилин сил. Плита тим часом гріє далі.', effect: 'break', prerequisites: [], costSp: 1, position: { x: 2, y: 1 } },
  { id: 'F12', owner: 'hero-1', name: 'Скрипить, але тримається', text: 'Зручне взуття за 500 ₴: Лев працює на годину довше, і можна відкривати зміни по 8 годин.', effect: 'longer-shift', prerequisites: ['F11'], costSp: 1, position: { x: 3, y: 1 }, unlock: 'breaks', costMinor: 50_000, large: true },
  { id: 'F13', owner: 'hero-1', name: 'Здоровий темп', text: 'Ще година сил, а перерва повертає 60 хвилин замість 45. Можна відкривати зміни по 10 годин.', effect: 'longest-shift', prerequisites: ['F12'], costSp: 1, position: { x: 4, y: 1 } },
  { id: 'F14', owner: 'hero-1', name: 'Сучасна кухня', text: 'Відкриває посудомийку в магазині.', effect: 'dishwasher', prerequisites: ['F05'], costSp: 1, position: { x: 4, y: 0 }, large: true },
  { id: 'D01', owner: 'hero-2', name: 'Цікаві спостереження', text: 'Відкриває книгу гостей: Міра записує, хто повертається, хто лишає страву і що кому смакує.', effect: 'book', prerequisites: [], costSp: 1, position: { x: 0, y: 3 } },
  { id: 'D02', owner: 'hero-2', name: 'Я знаю, чого ви хочете', text: 'Показує замовлення кожного типу гостей, їхні смаки та недорогі й швидко подані замовлення.', effect: 'book-details', prerequisites: ['D01'], costSp: 1, position: { x: 1, y: 3 } },
  { id: 'D03', owner: 'hero-2', name: 'Посмішка нічого не коштує', text: 'Привітаний гість чекає довше: одразу отримує ще 10% свого повного терпіння.', effect: 'greeting', prerequisites: [], costSp: 1, position: { x: 0, y: 4 } },
  { id: 'D04', owner: 'hero-2', name: 'Чесна розмова', text: 'Міра раз за візит підходить до гостя, який чекає на страву, і попереджає про затримку: той чекає довше й тепліше згадує прийом. Кнопка «Попередити» — на замовленні.', effect: 'delay-warning', prerequisites: ['D03'], costSp: 1, position: { x: 1, y: 4 } },
  { id: 'D05', owner: 'hero-2', name: 'Дайте мені п’ять хвилин', text: 'Під час зміни торкнися годинника: Міра може повісити «Повна посадка» або зачинити бістро раніше.', effect: 'early-close', prerequisites: ['D04'], costSp: 1, position: { x: 2, y: 5 } },
  { id: 'D06', owner: 'hero-2', name: 'Я все порахувала', text: 'Уночі в «Запасах» і «Магазині» видно витрати за день і скільки ще продажів окуплять куплене сьогодні обладнання.', effect: 'spending', prerequisites: [], costSp: 1, position: { x: 2, y: 4 } },
  { id: 'D07', owner: 'hero-2', name: 'Копійка до копійки', text: 'Якщо брати одразу 10 або більше одиниць одного продукту, кожна коштує на 5% дешевше.', effect: 'bulk-discount', prerequisites: ['D06'], costSp: 1, position: { x: 3, y: 4 } },
  { id: 'D08', owner: 'hero-2', name: 'Районний радар', text: 'Уночі в «Зміні» видно, скільки гостей чекати завтра: за годинами та типами, з погодою, новинами й рейтингом.', effect: 'demand-radar', prerequisites: ['D02', 'D06'], costSp: 1, position: { x: 2, y: 3 } },
  { id: 'D09', owner: 'hero-2', name: 'А якщо прикрутити ось це?', text: 'Доробки плит, дошки, стільниці, мийки й посудомийки: кожна щось покращує й чимось за це платить.', effect: 'modifications', prerequisites: [], costSp: 1, position: { x: 0, y: 5 }, unlock: 'bulletin', hidden: true, large: true },
  { id: 'D10', owner: 'hero-2', name: 'Це не баг, це особливість', text: 'Тимчасово полагодь сьогоднішню поломку на дві ігрові години за чверть ціни ремонту.', effect: 'temporary-fix', prerequisites: ['D09'], costSp: 1, position: { x: 0, y: 6 }, unlock: 'bulletin', hidden: true },
  { id: 'D12', owner: 'hero-2', name: 'Передай далі', text: 'Уночі в «Персоналі» можна змінювати порядок справ кожного працівника.', effect: 'staff-priority', prerequisites: ['D11'], costSp: 1, position: { x: 2, y: 6 } },
  { id: 'J01', owner: 'joint', name: 'Сімейна кулінарна книга', text: 'Лев пробує заміни у відомих стравах, а Міра дає назви вдалим знахідкам у нічній лабораторії.', effect: 'family-lab', prerequisites: ['F06', 'D02'], costSp: 1, position: { x: 4, y: 3 }, unlock: 'stable-dish', large: true },
  { id: 'J02', owner: 'joint', name: 'Сімейна справа', text: 'Уночі в «Персоналі» можна обрати сімейну страву: кухар та офіціантка беруться за неї першою, коли можуть.', effect: 'family-dish', prerequisites: ['F10', 'D12'], costSp: 1, position: { x: 4, y: 4 }, large: true },
  { id: 'J03', owner: 'joint', name: 'Сімейні традиції', text: 'Страви Лева отримують +8 до якості; за його страву з якістю від 90 гість залишає 3 ₴ чайових, а кухарі не отримують цього бонусу.', effect: 'family-traditions', prerequisites: ['F04', 'D08'], costSp: 1, position: { x: 5, y: 2 }, unlock: 'bulletin', hidden: true, large: true, gains: 'Страви Лева з якістю від 90 приносять по 3 ₴ чайових.' },
  { id: 'J04', owner: 'joint', name: 'Кухня майбутнього', text: 'Час роботи плит, дошки, стільниці, мийки й посудомийки скорочується на чверть для героїв і працівників. За подачу протягом 60 с від замовлення гість залишає 5 ₴ чайових. Утримання бістро дорожчає на 95 ₴ кожного дня.', effect: 'future-kitchen', prerequisites: ['F14', 'D10'], costSp: 1, position: { x: 5, y: 0 }, unlock: 'bulletin', hidden: true, large: true, quickerPercent: 25, upkeepMinor: 9500, gains: 'Швидка подача приносить 5 ₴ чайових.' },
  { id: 'J05', owner: 'joint', name: 'Місце для своїх', text: 'Щодня приходять постійні гості Оксана й Тарас поруч із Марком, і кожен із трьох «своїх» залишає 10 ₴ чайових. Нових гостей на 5% менше. Лише один такий великий вибір до перерозподілу.', effect: 'regular-place', prerequisites: ['F10', 'D08'], costSp: 1, position: { x: 5, y: 4 }, unlock: 'bulletin', hidden: true, large: true, gains: '«Свої» залишають по 10 ₴ чайових, а нових гостей буде на 5% менше.' },
  { id: 'D11', owner: 'hero-2', name: 'Я не можу розірватися', text: 'Поки Міра зайнята, їй можна поставити в чергу ще одну справу в залі — прибрати стіл або оновити дошку. Вона візьметься за неї, щойно скінчить поточну. А вночі в «Персоналі» можна найняти прибиральника, що й посуд носить.', effect: 'queue', prerequisites: ['D03'], costSp: 1, position: { x: 1, y: 5 }, large: true },
];
export const findSkill = (id: string) => skills.find(skill => skill.id === id);
/** How far a finger travels on the pad for one stroke, in CSS px. F02 shortens it for mixing and assembly only. */
export const swipePx = (operationId: string, owned: readonly string[]) =>
  owned.includes('F02') && (operationId === 'assemble' || operationId === 'mix') ? 32 : 40;
