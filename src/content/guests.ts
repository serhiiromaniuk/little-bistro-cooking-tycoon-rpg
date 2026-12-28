/** What a visit is judged by (GDD §7). */
export const factors = ['quality', 'speed', 'hospitality', 'atmosphere', 'price', 'reliability'] as const;
export type Factor = typeof factors[number];

/**
 * Guest tuning from GDD §6. Budgets are in minor currency units; `likes` are dish tags; `weights` are percent (GDD §7).
 * `openingWeight` is the share of the type on Day 1, `weight` from Day 2 and `lateWeight` from Day 8, all in percent; a
 * draw goes through the list in this order, so the order must not change. The regular and the critic have no share: each
 * is one person, who comes by their own rule (core/book.ts, core/critic.ts).
 */
export const guestTypes = [
  { id: 'student', name: 'Студент', line: 'Що є ситне й недороге?', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', hearty: 'Обирає ситні страви' }, openingWeight: 55, weight: 30, lateWeight: 27, eatingSeconds: 20, patienceSeconds: 99, budgetMin: 4000, budgetMax: 8000, returnChance: 70, likes: ['hearty'],
    weights: { quality: 20, speed: 15, hospitality: 10, atmosphere: 10, price: 35, reliability: 10 } },
  { id: 'grandma', name: 'Бабуся', line: 'Як пахне домашнім супом!', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', homely: 'Обирає домашні страви', traditional: 'Обирає традиційні страви' }, openingWeight: 45, weight: 25, lateWeight: 22, eatingSeconds: 30, patienceSeconds: 132, budgetMin: 5000, budgetMax: 9500, returnChance: 20, likes: ['homely', 'traditional'],
    weights: { quality: 30, speed: 5, hospitality: 30, atmosphere: 15, price: 10, reliability: 10 } },
  { id: 'office', name: 'Офісний гість', line: 'У мене коротка перерва', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', light: 'Обирає легкі страви' }, openingWeight: 0, weight: 20, lateWeight: 18, eatingSeconds: 15, patienceSeconds: 77, budgetMin: 6000, budgetMax: 11000, returnChance: 40, likes: ['light'],
    weights: { quality: 15, speed: 40, hospitality: 10, atmosphere: 5, price: 15, reliability: 15 } },
  // One guest to the game: one table, one order (GDD §6).
  { id: 'couple', name: 'Пара', line: 'Яке затишне місце', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', homely: 'Обирає домашні страви', light: 'Обирає легкі страви' }, openingWeight: 0, weight: 15, lateWeight: 13, eatingSeconds: 40, patienceSeconds: 121, budgetMin: 9000, budgetMax: 16000, returnChance: 30, likes: ['homely', 'light'],
    weights: { quality: 20, speed: 10, hospitality: 20, atmosphere: 35, price: 5, reliability: 10 } },
  { id: 'gourmet', name: 'Гурман', line: 'Що порадить шеф?', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', traditional: 'Обирає традиційні страви' }, openingWeight: 0, weight: 10, lateWeight: 8, eatingSeconds: 35, patienceSeconds: 110, budgetMin: 10000, budgetMax: 20000, returnChance: 20, likes: ['traditional'],
    weights: { quality: 50, speed: 5, hospitality: 15, atmosphere: 15, price: 5, reliability: 10 } },
  { id: 'freelancer', name: 'Фрилансер', line: 'Є місце біля розетки?', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', drink: 'Обирає напої' }, openingWeight: 0, weight: 0, lateWeight: 12, eatingSeconds: 70, patienceSeconds: 143, budgetMin: 5000, budgetMax: 9000, returnChance: 60, likes: ['drink'],
    weights: { quality: 15, speed: 10, hospitality: 15, atmosphere: 35, price: 15, reliability: 10 } },
  { id: 'regular', name: 'Сусід Марко', line: 'Мені як завжди', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі' }, openingWeight: 0, weight: 0, lateWeight: 0, eatingSeconds: 30, patienceSeconds: 121, budgetMin: 9000, budgetMax: 13000, returnChance: 80, likes: [],
    weights: { quality: 25, speed: 15, hospitality: 30, atmosphere: 10, price: 5, reliability: 15 } },
  { id: 'oksana', name: 'Пані Оксана', line: 'Приємно знову завітати!', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', homely: 'Обирає домашні страви' }, openingWeight: 0, weight: 0, lateWeight: 0, eatingSeconds: 30, patienceSeconds: 121, budgetMin: 9000, budgetMax: 13000, returnChance: 70, likes: ['homely'],
    weights: { quality: 25, speed: 10, hospitality: 30, atmosphere: 20, price: 5, reliability: 10 } },
  { id: 'taras', name: 'Пан Тарас', line: 'Радий бачити знайомі обличчя!', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', traditional: 'Обирає традиційні страви' }, openingWeight: 0, weight: 0, lateWeight: 0, eatingSeconds: 30, patienceSeconds: 121, budgetMin: 9000, budgetMax: 13000, returnChance: 80, likes: ['traditional'],
    weights: { quality: 30, speed: 15, hospitality: 25, atmosphere: 15, price: 5, reliability: 10 } },
  // Also one person, who comes only on the day of the district's news of them (core/critic.ts).
  { id: 'critic', name: 'Критик Вербицький', line: 'Що тут подають найкраще?', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі' }, openingWeight: 0, weight: 0, lateWeight: 0, eatingSeconds: 40, patienceSeconds: 121, budgetMin: 25000, budgetMax: 35000, returnChance: 50, likes: [],
    weights: { quality: 60, speed: 5, hospitality: 10, atmosphere: 10, price: 5, reliability: 10 } },
] as const;
export type GuestTypeId = typeof guestTypes[number]['id'];
