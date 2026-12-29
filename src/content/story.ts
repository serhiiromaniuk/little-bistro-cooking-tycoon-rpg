// What the first service and night teach, and the short scenes of Lev and Mira (TR §3.3 «T19 story»).
// A lesson text must fit the small hint card, and a scene three short lines.
// Node may run content files directly, so keep this one free of runtime imports.
import type { HeroId } from '../core/state.ts';
import type { GuestTypeId } from './guests.ts';

export interface Lesson {
  /** Saved in `story.learned`, so never renamed. */
  id: string;
  title: string;
  /** Said on the card and listed on the pause screen. */
  text: string;
  /** What the card of a shift says, where `text` would not fit its two lines. */
  short?: string;
  /** What the card says instead at a particular station or about a particular item. */
  at?: Readonly<Record<string, string>>;
}

/** In the order the pause screen lists them: the way of one order, the chores, then the night. */
export const lessons = [
  { id: 'open', title: 'Відкриття', text: 'Торкнися «Відкрити», щоб пустити гостей.' },
  { id: 'order', title: 'Замовлення', text: 'Торкнися стола гостя й прийми замовлення.' },
  { id: 'tea', title: 'Чайний куток', text: 'Тут чайник і заварка.' },
  { id: 'products', title: 'Продукти', text: 'Тут Лев бере все для страви.' },
  { id: 'load', title: 'Плита', text: 'Постав на плиту чи прибери згоріле.', at: { shelf: 'Забери готову порцію з полиці.' } },
  { id: 'assemble', title: 'Стільниця', text: 'Тут страву складають чи замішують.' },
  { id: 'chop', title: 'Нарізання', text: 'Овочі спершу наріж на дошці.' },
  { id: 'take', title: 'Готовність', text: 'Готово! Зніми з вогню.' },
  { id: 'plate', title: 'Викладка', text: 'Виклади страву, налий чай або суп.' },
  { id: 'pass', title: 'Видача', text: 'Передай страву в зал.' },
  { id: 'serve', title: 'Подача', text: 'Віднеси страву гостю.', at: { pass: 'Забери страву з видачі.' } },
  { id: 'return', title: 'Зайва страва', text: 'Її вже не чекають: постав на видачу.' },
  { id: 'pay', title: 'Оплата', text: 'Прийми гроші на касі.' },
  { id: 'discard', title: 'Видача повна', text: 'Її не чекають: натисни «Викинути».', at: { pass: 'Забери зайву страву й викинь.' } },
  { id: 'clear', title: 'Брудний стіл', text: 'Прибери брудний стіл.' },
  { id: 'rack', title: 'Брудний посуд', text: 'Віднеси посуд зі стійки й помий.' },
  { id: 'wash', title: 'Миття', text: 'Лев миє по одному. З панеллю швидше.', at: { sink: 'Склади помитий посуд біля мийки.', rack: 'Лев без сил: поверни посуд на стійку.' } },
  { id: 'stock', title: 'Запаси', text: 'Мало продуктів: «Запаси», «+», купи.' },
  { id: 'shop', title: 'Магазин', text: 'Купи стільці в «Магазині»: чекатимуть довше.', at: { chalkboard: 'Купи дошку: на ній видно, чого нема.' } },
  { id: 'skill', title: 'Герої', text: 'У Міри є очко: «Герої», «Цікаві спостереження».' },
] as const satisfies readonly Lesson[];

export type LessonId = typeof lessons[number]['id'];

/** Explanations add context beyond the move-by-move hints. */
export const explanations = [
  { id: 'stacking', title: 'Складання', text: 'Помите Лев складає в стос. Страву кладуть лише в посуд зі стосу.', short: 'Страву кладуть лише в посуд зі стосу.' },
  { id: 'passive-work', title: 'Робота сама', text: 'Перемкни героя: робота триватиме сама, але повільніше. Руками швидше.', short: 'Перемкни героя: робота триватиме сама.' },
  { id: 'prices', title: 'Ціни', text: 'Уночі в меню можна змінити ціни. Дорожча страва приносить більше, але не кожному гостю по кишені.', short: 'Ціни в меню змінюють уночі.' },
  { id: 'rating', title: 'Рейтинг', text: 'Рейтинг змінюється ввечері за враженнями гостей і вирішує, скільки їх прийде. Зали й персонал додають гостей лише за доброго рейтингу. Стеж за їжею, обслуговуванням і затишком у звіті.', short: 'Рейтинг вирішує, скільки прийде гостей.' },
  { id: 'board', title: 'Дошка меню', text: 'Міра пише біля входу, чого немає. Оновлюй дошку після змін запасів.', short: 'Онови дошку, коли зміняться запаси.' },
  { id: 'expired', title: 'Прострочені продукти', text: 'Прострочене вранці викидають, це списання. Строки видно в «Запасах».', short: 'Прострочене списують: «Запаси».' },
  { id: 'write-off', title: 'Перше списання', text: 'Щоб нарізане наперед не пропадало, у «Героях» відкрилась навичка Лева «Кожному своє місце».', short: 'Є нова навичка «Кожному своє місце».' },
  { id: 'prep-skill', title: 'Заготовки', text: 'Тепер купи контейнери в «Магазині»: у них чекатимуть нарізані порції.', short: 'Для заготовок купи контейнери.' },
  { id: 'containers', title: 'Контейнери', text: 'Торкнися дошки Левом, щоб нарізати наперед. За страву із заготовки, подану за 60 с від замовлення, гість дасть 20 ₴ чайових.', short: 'Торкнися дошки Левом і наріж наперед.' },
  { id: 'patience', title: 'Терпіння гостя', text: 'Поки гість чекає, терпіння спливає. Якщо воно скінчиться, гість піде.', short: 'Коли терпіння скінчиться, гість піде.' },
  { id: 'freelancer', title: 'Фрилансер', text: 'Любить напої й довго сидить за столом: чашка й місце звільняться не скоро.', short: 'Сидить довго: місце звільниться не скоро.' },
  { id: 'critic', title: 'Сьогодні прийде критик', text: 'Замовить страву, яку тут вміють найкраще, і судитиме передусім смак. Відгук важить, як п’ять звичайних: Леву варто готувати руками, а Мірі — зустріти.', short: 'Готуй руками й зустрінь гостя Мірою.' },
  { id: 'regular', title: 'Постійний гість', text: 'Прийми замовлення Мірою, і Марко дістане «як завжди». Добрий візит частіше приведе його знову. Електронна черга за нього не замовляє.', short: 'Замовлення Мірою дає «як завжди».' },
  { id: 'machine-burner', title: 'Друга конфорка', text: 'На двох конфорках можна гріти дві страви одночасно. За готовністю кожної треба стежити окремо.', short: 'Тепер гріються дві страви. Стеж за обома.' },
  { id: 'machine-dishwasher', title: 'Посудомийка', text: 'Біля мийки запусти посудомийку: вона сама вимиє до шести предметів. Оля теж може її завантажити.', short: 'Посудомийка сама миє шість предметів.' },
  { id: 'machine-queue', title: 'Електронна черга', text: 'Гість замовляє сам, щойно сяде. Міра й далі вітає гостей, подає страви та приймає оплату.', short: 'Гості замовляють самі, щойно сядуть.' },
  { id: 'queued-job', title: 'Наступна справа', text: 'Поки Міра працює, постав їй у чергу прибирання стола або оновлення дошки. Вона почне після теперішньої справи.', short: 'Постав Мірі наступну справу в чергу.' },
  { id: 'delay-warning', title: 'Попередження про затримку', text: 'На замовленні натисни «Попередити»: Міра підійде до гостя. Він чекатиме довше; попередити можна раз за візит.', short: '«Попередити»: почекає довше.' },
  { id: 'early-close', title: 'Кінець зміни', text: 'Торкнися годинника: там «Повна посадка» і «Зачинити раніше». Ціну кожного видно до вибору.', short: 'Годинник: тут зачиняють раніше.' },
  { id: 'shift-length', title: 'Довші зміни', text: 'Тепер Лев витримає довший день: у вкладці «Зміна» обери години. Більше гостей, а утримання й зарплата ті самі.', short: 'Довший день обирають у вкладці «Зміна».' },
  { id: 'late-shift', title: 'Пізня зміна', text: 'Коли Лев відпрацює, готуватиме Остап. Якщо він не на зміні чи не знає всього меню, день скоротиться, доки це не виправиш.', short: 'Пізно готує Остап, інакше день коротший.' },
  { id: 'break', title: 'Перерва', text: 'Коли Лев нічим не зайнятий, натисни «Перерва» під портретом: 15 хвилин відпочинку повернуть йому сил.', short: 'Вільний Лев може взяти «Перерву».' },
  { id: 'spent', title: 'Лев відпрацював', text: 'Нових страв і миття він уже не починає, а почате доведе до видачі. Після зачинення дверей знову вільний.', short: 'Лев нового не починає, лише доробить.' },
  { id: 'helper', title: 'Помічник', text: 'Тарас сам прибирає столи й носить брудний посуд до мийки під час зміни, але не миє. Зарплату сплачують наприкінці дня; змінами керують у «Персоналі».', short: 'Тарас прибирає столи й носить посуд.' },
  { id: 'pass-order', title: 'Видача', text: 'Черга — для кухні. Міра спершу бере найдавніше з того, що ще чекають гості.', short: 'Міра бере найдавнішу потрібну страву.' },
  { id: 'cook-queue', title: 'Друга справа Лева', text: 'Поки Лев працює, постав йому в чергу нарізання, стільницю чи мийку. Він візьметься за неї після теперішньої справи.', short: 'Постав Левові наступну справу в чергу.' },
  { id: 'cook', title: 'Кухар', text: 'Остап готує чай, тости та яєчню й носить на видачу. Остап дає Левові 20 с на перше замовлення, коли той вільний або доготовлює страву. Плиту, за якою він стежить, не займай. Нових страв його вчать уночі в «Персоналі».', short: 'Остап готує чай, тости та яєчню.' },
  { id: 'works', title: 'Будівництво', text: 'Бістро можна розширити. Платиш одразу, кілька днів зміни коротші, а прибудови підіймають денне утримання. Усе видно в «Будівництві».', short: 'Розширення в «Будівництві», платиш одразу.' },
] as const satisfies readonly Lesson[];
export type ExplanationId = typeof explanations[number]['id'];
export function findExplanation(id: string): (Lesson & { id: ExplanationId }) | undefined {
  return explanations.find(explanation => explanation.id === id);
}


export interface Scene {
  /** Saved in `story.learned` once seen, so never renamed. */
  id: string;
  lines: readonly { hero: HeroId; text: string }[];
}

export const scenes = [
  { id: 'first-payment', lines: [
    { hero: 'hero-2', text: 'Перша оплата! Заношу в таблицю.' },
    { hero: 'hero-1', text: 'Спершу в рамку. Таблиця зачекає.' },
  ] },
  { id: 'second-morning', lines: [
    { hero: 'hero-2', text: 'День другий. Я все спланувала.' },
    { hero: 'hero-1', text: 'А гості про твій план уже знають?' },
  ] },
  { id: 'third-morning', lines: [
    { hero: 'hero-2', text: 'Перевірмо, чи вистачить продуктів.' },
    { hero: 'hero-1', text: 'Вистачить, якщо всі не захочуть одного.' },
  ] },
  { id: 'fourth-morning', lines: [
    { hero: 'hero-1', text: 'Мийка дивиться на мене. Я вдаю, що не бачу.' },
    { hero: 'hero-2', text: 'Чистий посуд — теж частина страви.' },
  ] },
  { id: 'fifth-morning', lines: [
    { hero: 'hero-2', text: 'Рахую порції. Зайве нам ні до чого.' },
    { hero: 'hero-1', text: 'Не кажи «зайве» при моїй яєчні.' },
  ] },
  { id: 'sixth-morning', lines: [
    { hero: 'hero-1', text: 'Удома по неділях пахло млинцями.' },
    { hero: 'hero-2', text: 'То згадуй. Буде чим оновити меню.' },
  ] },
  { id: 'seventh-morning', lines: [
    { hero: 'hero-2', text: 'Сьомий день. Увечері все порахуємо.' },
    { hero: 'hero-1', text: 'Спершу нагодуємо людей.' },
  ] },
  // These wait for the thing itself to happen, on whatever day it does.
  { id: 'first-shortage', lines: [
    { hero: 'hero-2', text: 'Гість просив, а в нас порожньо.' },
    { hero: 'hero-1', text: 'Запиши, чого бракує. Уночі докупимо.' },
  ] },
  { id: 'first-dirty', lines: [
    { hero: 'hero-1', text: 'Чистий посуд скінчився. Мийко, я йду.' },
    { hero: 'hero-2', text: 'Столи приберу я. Кожному своє.' },
  ] },
  { id: 'first-waste', lines: [
    { hero: 'hero-1', text: 'Шкода. Це вже не врятувати.' },
    { hero: 'hero-2', text: 'Зате знатимемо чому: глянь у звіт.' },
  ] },
  { id: 'critic-praise', lines: [
    { hero: 'hero-2', text: 'Критик нас похвалив. Збережу вирізку.' },
    { hero: 'hero-1', text: 'А я збережу рецепт. Про всяк випадок.' },
  ] },
  { id: 'critic-blame', lines: [
    { hero: 'hero-2', text: 'Критик залишив зауваження. Прочитаймо.' },
    { hero: 'hero-1', text: 'Прочитаємо. А потім спробую краще.' },
  ] },
  { id: 'larger-hall', lines: [
    { hero: 'hero-2', text: 'Нова зала відкрита. Столів побільшало!' },
    { hero: 'hero-1', text: 'Тоді й каструлю дістану більшу.' },
  ] },
  { id: 'terrace-open', lines: [
    { hero: 'hero-2', text: 'Тераса готова. Гостей зустріну надворі.' },
    { hero: 'hero-1', text: 'А я подбаю, щоб чай дійшов гарячим.' },
  ] },
  { id: 'first-late-shift', lines: [
    { hero: 'hero-2', text: 'Сьогодні працюємо допізна. Стежу за залом.' },
    { hero: 'hero-1', text: 'А я за плитою. І за годинником теж.' },
  ] },
  { id: 'first-named-sale', lines: [
    { hero: 'hero-2', text: 'Нашу сімейну страву замовили й оплатили!' },
    { hero: 'hero-1', text: 'Отже, я недарма куштував тричі.' },
  ] },
  { id: 'first-joint-skill', lines: [
    { hero: 'hero-2', text: 'Домовилися: цю справу робимо разом.' },
    { hero: 'hero-1', text: 'Ти знаєш зал, я знаю кухню. Чудова угода.' },
  ] },
  { id: 'marko-loyal', lines: [
    { hero: 'hero-2', text: 'Марко знову прийшов. Ми йому справді рідні.' },
    { hero: 'hero-1', text: 'Його улюблене вже на плиті. Майже.' },
  ] },
] as const satisfies readonly Scene[];

export type SceneId = typeof scenes[number]['id'];

export function findScene(id: string): (Scene & { id: SceneId }) | undefined {
  return scenes.find(scene => scene.id === id);
}

export function findLesson(id: string): (Lesson & { id: LessonId }) | undefined {
  return lessons.find(lesson => lesson.id === id);
}

/** The guest who opens a new game: patient, hands the cup back and asks for the shortest recipe. */
export const firstGuest: { id: string; type: GuestTypeId; dishId: string } = { id: 'g1-1', type: 'grandma', dishId: 'tea' };
