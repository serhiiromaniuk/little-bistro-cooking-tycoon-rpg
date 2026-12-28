// The comic strips and their pictures (GDD §11 «Comic and explanations», TR §3.3 «T37 comic»). The pictures are
// rendered by art/comic.py, without words: the page letters the signs and ledgers.
// Node may run content files directly, so keep this one free of runtime imports.

export interface Panel {
  /** A WebP in src/ui/art/. */
  picture: string;
  /** Text centred at (x, y) on a 320×224 grid over the picture. A caption is light text, for a dark ground. */
  lettering?: readonly { x: number; y: number; words: string; caption?: boolean }[];
  text: string;
}

export interface Strip {
  /** Saved in `story.learned` once closed, so never renamed. */
  id: 'intro' | 'first-evening' | 'first-helper' | 'first-dish' | 'first-week' | 'first-month';
  /** What the pause screen calls it. */
  title: string;
  panels: readonly Panel[];
}

export const strips: readonly Strip[] = [
  { id: 'intro', title: 'Як усе почалося', panels: [
    { text: 'Лев довго був шефом, а тоді пішов на пенсію: чай, тиша, крісло. Тиша йому набридла приблизно у вівторок.',
      picture: 'intro-1.webp' },
    { text: 'Донька Міра вже все порахувала: район затишний, приміщення вільне. «Тату, тут буде наше маленьке бістро».',
      picture: 'intro-2.webp', lettering: [{ x: 160, y: 78, words: 'ВІЛЬНО' }] },
    { text: 'Домовилися швидко. Леву — кухня: чай із чайного кутка, їжа з «Продуктів», і мийка теж його. Мірі — зал: гості, каса й порядок.',
      picture: 'intro-3.webp', lettering: [
        { x: 83, y: 28, words: 'КУХНЯ' },
        { x: 237, y: 28, words: 'ЗАЛ' },
      ] },
    { text: '900 ₴ — заощадження Лева. Мають вистачити на продукти на наступні дні, 100 ₴ утримання щодня й першу покупку для залу.',
      picture: 'intro-4.webp', lettering: [
        { x: 160, y: 64, words: '900 ₴' },
        { x: 160, y: 191, words: '100 ₴' },
        { x: 70, y: 212, words: 'продукти', caption: true },
        { x: 160, y: 212, words: 'щодня', caption: true },
        { x: 250, y: 212, words: 'покупка', caption: true },
      ] },
  ] },
  { id: 'first-evening', title: 'Перший вечір', panels: [
    { text: 'Перший день позаду: посуд ходив зі стійки в мийку, на сушарку й назад у стос. Ноги в Лева гудуть голосніше за чайник.',
      picture: 'first-evening-1.webp' },
    { text: 'Ніч — для планів: докупити продукти, зазирнути в «Магазин». Лев наполягає, що перший пункт плану — чай.',
      picture: 'first-evening-2.webp', lettering: [
        { x: 182, y: 28, words: 'ПЛАН' },
        { x: 182, y: 47, words: '1. Чай' },
        { x: 182, y: 63, words: '2. Продукти' },
        { x: 182, y: 79, words: '3. Покупки' },
      ] },
  ] },
  { id: 'first-helper', title: 'Перший помічник', panels: [
    { text: 'Знайомтеся: Тарас. Прибирає столи, носить посуд і запевняє, що гори тарілок його не лякають. Перевіримо.',
      picture: 'first-helper-1.webp' },
    { text: 'Зміна Тараса коштує 120 ₴. Він не готує, не подає й не бере грошей — Леву й Мірі роботи вистачить.',
      picture: 'first-helper-2.webp', lettering: [
        { x: 191, y: 26, words: '120 ₴' },
        { x: 191, y: 44, words: 'за зміну' },
      ] },
  ] },
  { id: 'first-dish', title: 'Перша сімейна страва', panels: [
    { text: 'Лев пробує заміну: страва знайома, а один продукт інший. Куштує раз, удруге — і вуса схвально ворушаться.',
      picture: 'first-dish-1.webp' },
    { text: 'Міра відкриває сімейну книгу й пише назву. Тепер удалу знахідку не загублять між чеками.',
      picture: 'first-dish-2.webp', lettering: [
        { x: 160, y: 25, words: 'СІМЕЙНА КНИГА' },
      ] },
    { text: '«Пропоную в меню», — Міра стукає олівцем по дошці. Додати страву можна вночі у вкладці «Меню».',
      picture: 'first-dish-3.webp', lettering: [
        { x: 160, y: 26, words: 'МЕНЮ', caption: true },
        { x: 160, y: 95, words: '+ наша!', caption: true },
      ] },
  ] },
  { id: 'first-week', title: 'Перший тиждень', panels: [
    { text: 'Тиждень! Таблиця Міри вже довша за меню, а Лев досі певен, що смак у стовпчик не запишеш.',
      picture: 'first-week-1.webp', lettering: [
        { x: 154, y: 20, words: 'ТИЖДЕНЬ', caption: true },
      ] },
    { text: 'Більша команда чи сімейний рецепт? Обидва шляхи починаються в «Героях», а далі — «Персонал» або «Лабораторія».',
      picture: 'first-week-2.webp', lettering: [
        { x: 81, y: 17, words: 'КОМАНДА' },
        { x: 81, y: 77, words: 'Герої →' },
        { x: 81, y: 92, words: 'Персонал' },
        { x: 239, y: 17, words: 'РЕЦЕПТ' },
        { x: 239, y: 77, words: 'Герої →' },
        { x: 239, y: 92, words: 'Лабораторія' },
      ] },
    { text: 'Це вже не пробний запуск, а ваша сімейна справа. Попереду нові страви й плани. Але спершу — чай.',
      picture: 'first-week-3.webp', lettering: [
        { x: 160, y: 62, words: 'Маленьке бістро' },
      ] },
  ] },
  { id: 'first-month', title: 'Перший місяць', panels: [
    { text: 'Місяць тому тут було тихо. Тепер двері бістро знають гостей за кроками, а Лев — за апетитом.',
      picture: 'first-month-1.webp', lettering: [
        { x: 160, y: 61, words: 'БІСТРО' },
      ] },
    { text: 'Міра зводить рахунки й вітає гостей. Лев готує: за плитою завжди є місце для ще однієї доброї ідеї.',
      picture: 'first-month-2.webp', lettering: [
        { x: 270, y: 34, words: 'РАХУНКИ' },
      ] },
    { text: 'Увечері вони нарешті сідають за чай. Бістро стало місцем, куди хочеться повернутися — і завтра теж.',
      picture: 'first-month-3.webp' },
  ] },
];

export const findStrip = (id: string): Strip | undefined => strips.find(strip => strip.id === id);
