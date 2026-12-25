# Little Bistro — Technical Requirements & Tasks

**v1.1 · 25.12.2026 · Implementation contract for coding agents**  
Супутні: [GDD](Little_Bistro_GDD.md) · [Roadmap](Little_Bistro_Roadmap.md). GDD визначає поведінку гри; цей документ — як її реалізувати, перевірити й розбити на невеликі задачі. Числа — початкові engineering budgets та acceptance targets, не факти вже виконаного тестування.

## Зміст

- [1. Scope, пріоритети та заборонений overengineering](#1-scope-пріоритети-та-заборонений-overengineering)
- [2. Стек та вибір рендерера](#2-стек-та-вибір-рендерера)
- [3. Архітектура й мінімальні контракти](#3-архітектура-й-мінімальні-контракти)
- [4. Lifecycle, pause/resume і збереження (P0)](#4-lifecycle-pauseresume-і-збереження-p0)
- [5. Mobile shell, rendering, audio, offline](#5-mobile-shell-rendering-audio-offline)
- [6. Performance, energy & thermal: вимірювані вимоги](#6-performance-energy--thermal-вимірювані-вимоги)
- [7. Тестування: одразу з розробкою, без окремого QA-монстра](#7-тестування-одразу-з-розробкою-без-окремого-qa-монстра)
- [8. Обов'язкова матриця приймання (QA IDs)](#8-обовязкова-матриця-приймання-qa-ids)
- [9. Implementation backlog (ordered, executable tickets)](#9-implementation-backlog-ordered-executable-tickets)
- [10. Sample task brief for agents (copy into issue/PR)](#10-sample-task-brief-for-agents-copy-into-issuepr)
- [11. Sources / verification notes](#11-sources--verification-notes)
- [12. Final decision register / limitations](#12-final-decision-register--limitations)

## 1. Scope, пріоритети та заборонений overengineering

- Mobile-first, landscape, single-player, 2D isometric, статичний frontend. Цільові пристрої: **iPhone 14 Plus (Safari), Pixel 10 Pro (Chrome)**; конкретні OS/browser versions записуються при запуску тестів. PWA optional, браузерний запуск обов'язковий. Desktop — розробка/допоміжне керування мишею, не окремий дизайн.
- 100% game logic on client, IndexedDB, offline після першого повного завантаження. No backend, accounts, cloud save, multiplayer, monetization, analytics, third-party runtime APIs/CDN, server simulation, background jobs.
- Найважливіше: stable save/resume, touch accuracy, smooth frame pacing, низьке енергоспоживання, без відчутного перегріву протягом зміни. Нуль нагріву фізично не можна гарантувати; критерій визначено у §6. Якщо 60 FPS та певний ефект не проходять gate, пріоритет — стабільні 30 FPS/нижчі витрати, а не красивий benchmark.
- Без мікросервісів, DI container, generic ECS, Redux middleware orchestration, окремого domain framework, складних event sourcing/CQRS, worker pool, складної фізики, navmesh, runtime shader pipeline, власного рушія без доказу потреби. Без окремого security workstream; перевірка формату сейву, коректність даних і HTTPS для можливостей PWA — вимоги стабільності, не enterprise security.
- Код і конфігурація англійською, UI українською. Один репозиторій, один build, один активний game instance. Мінімум бібліотек; не додавати залежність, якщо коротка звичайна функція достатня.

## 2. Стек та вибір рендерера

| Компонент | Baseline | Рішення |
|---|---|---|
| Runtime | TypeScript strict + ES modules + Vite | SPA, static deploy, lockfile, Node LTS сумісний із обраним Vite |
| Scene | Phaser 4.3.0 (candidate) | Released 10.12.2026; 2D-only, explicit renderer after R0 |
| Alternate | Phaser 3.90.0 або Canvas 2D | Тільки при відтворюваній проблемі; не підтримувати два рушії |
| UI | React + CSS | DOM overlays / strategic panels; не використовувати React для кожного спрайта |
| State | Pure TS state + simple store/subscriptions | `useSyncExternalStore` або малий Zustand adapter тільки за потреби; не два джерела правди |
| Save | IndexedDB через Dexie | Два snapshots в одній DB, atomic transaction, migrations; без хмарного sync |
| Audio | Phaser audio / Web Audio | Один audio owner, не два контексти; gesture unlock |
| Offline | Manifest + service worker | Мінімальний precache build assets; можна Workbox/Vite plugin лише якщо спрощує update flow |
| Testing | Vitest, Playwright | Core unit/integration, браузерний E2E, реальні hardware checks |
| Deploy | Статичний HTTPS hosting | GitHub Pages / Cloudflare Pages як приклади; провайдер поки не фіксується |

Phaser 4.3 має новий WebGL renderer, agent skills і Canvas fallback в AUTO за невдалого створення WebGL [S01–S03].

- **Порівняння.** Не припускати, що v4 або Canvas автоматично економніші. У R0 порівняти WebGL і Canvas однаковим fixture; pin перевірену версію.
- **Сумісність.** Не використовувати v4-only shaders, lighting, 3D чи filters, щоб залишити 2D fallback простим.
- **Вибір.** Зафіксувати renderer mode після фізичних вимірів; в build залишити підтриманий варіант fallback лише якщо він справді проходить функціональні тести.
- **Залежності** версіонувати lockfile.
- **Sizing.** Не копіювати налаштування `resolution` із Phaser 3 у Phaser 4: у v4 інша модель sizing [S04].
- **Документація.** Агенти читають документацію pinned версії; optional vendor skills у package `node_modules/phaser/skills`, не встановлювати необмежений набір зовнішніх агентних правил.

## 3. Архітектура й мінімальні контракти

### 3.1 Структура репозиторію (орієнтир)

```text
/docs/                         # три базові документи, рішення/зміни
/src/
  core/                        # pure TS: state, tick, commands, rules
    state.ts, clock.ts, commands.ts, rng.ts
    tasks.ts, customers.ts, cooking.ts, economy.ts
    progression.ts, staff.ts, construction.ts, events.ts
  content/                     # typed config: recipes, items, guests, skills, dialogue
  scene/                       # Phaser camera, sprites, hit testing, iso geometry
  ui/                          # React HUD, panels, skill map, menus
  platform/                    # lifecycle, persistence, audio, viewport, SW adapter
  app/                         # bootstrap and integration glue
  styles/
/public/                       # original static assets, manifest
/tests/                        # unit, integration, e2e, fixtures
/scripts/                      # content validation, headless simulation (when useful)
```

Це карта відповідальності, не вимога створити всі файли в R0.

- **Ізоляція core.** Геймплейний core не імпортує Phaser, React, DOM, IndexedDB або `Date.now()`.
- **Власник state.** Єдиний власник state — core; UI і scene лише читають/надсилають команди.
- **Оновлення.** Функція `step` може змінювати внутрішній state у контрольованому місці (не deep clone кожного тіка); UI отримує компактні immutable view snapshots за зміною.
- **Події.** Відсутня потреба в event bus бібліотеці — список подій поточного тіка/команди для UI, audio, save.
- **Заборонено у state.** Не зберігати в state Phaser objects, функції, Promise, DOM references або timers.

```ts
// Contract sketch, не вимога копіювати дослівно
interface GameState {
  schemaVersion: number;
  contentVersion: number;
  revision: number;
  tick: number;
  day: number;
  phase: 'morning' | 'service' | 'closing' | 'evening' | 'night';
  phaseStartTick: number;
  seed: number; // fixed at game start
  rngState: number;
  activeCharacterId: string;
  restaurant: RestaurantState;
  characters: CharacterState[]; // heroes and staff
  customers: CustomerState[];
  orders: OrderState[];
  tasks: TaskState[];
  inventory: InventoryState;
  finances: FinanceState;
  progression: ProgressionState; // XP, SP, nodes, recipe mastery, story flags
  guestBook: GuestBookState;
  dayEvents: DomainEvent[]; // bounded history, summarized at close
  settings: SettingsState;
}
interface TickResult { events: DomainEvent[]; changed: boolean; }
// step(state): advance exactly one logical tick when allowed
// dispatch(state, command): validate, apply atomically, return events/result
```

`RestaurantState` має stable restaurantId, slot/layout, station states, table states, construction, open hours, atmosphere, reputation.

- **Один ресторан.** У 1.0 один restaurant, не `Restaurant[]` або generic multi-tenant модель без потреби. Ізоляція домену достатня для 2.0.
- **Каса.** Не дублювати загальну касу в різних store.
- `TaskState`: id, actorId, targetId, taskType, stage (walking/working/done/cancelled), mode (manual/passive), progress, startedTick, duration, path/segment, resource reservations.
- `StationState`: occupancy/reservation, process type, readiness/burn tick, output items.
- `OrderState`: guestId, dishId, price snapshot; стан замовлення виводиться з фази гостя та наявної їжі (§3.3 «T13 orders»), оплачене замовлення видаляється.
- **Inventory batches**: stable ID, ingredientId, count in integer units, unitCostMinor, expiresDay; `expiresDay` починає діяти з T25 (0.2). Резерв не зберігається, а виводиться з розпочатої роботи та непокритих замовлень (§3.3 «T14 stock», «Shared ingredients»).
- **Мутації.** Ресурси віднімаються/резервуються тільки в core.

Дії — прості typed commands (`SELECT_CHARACTER`, `ASSIGN_TASK`, `GESTURE_PROGRESS`, `SET_PASSIVE`, `CANCEL_TASK`, `PLACE_ORDER`, `SERVE_ORDER`, `PAY_ORDER`, `BUY_ITEM`, `ALLOCATE_SKILL`, `NEXT_PHASE` тощо).

- **Дублікати.** Ідентичні тапи на один ресурс у межах тіка не можуть створити дві задачі/дві оплати.
- **Валідація** current phase, actor, target, prerequisites, funds, reservation.
- **Відхилення.** Відхилена команда не змінює state й повертає конкретну причину.
- **RNG** seed зберігається; random choice тільки в core, renderer/audio можуть мати окремий декоративний RNG, який не впливає на результат.
- **RNG contract.** Mulberry32 uses an unsigned 32-bit integer seed and state (0 through 4294967295 inclusive); zero is valid. Each raw draw adds `0x6D2B79F5` modulo 2³² and applies the Mulberry32 integer mixing operations. Bounded draws return an integer in `[0, bound)`, with integer bounds 1 through 2³² inclusive; rejection sampling avoids modulo bias. Invalid seeds or bounds throw, and an invalid bound does not advance state. Persist `rngState` for replay and restore.

### 3.2 Tick та час

Один driver у foreground. `step` кожні 100 мс логічного активного часу (10 Hz); 1 tick = 3 ігрові секунди, 20 ticks = 1 ігрова хвилина.

- **Рендер.** Візуальні 60 або 30 FPS незалежні, інтерполяція позиції за accumulator.
- **Конверсія.** 6 ігрових годин = 7200 ticks, 10 годин = 12000, 15 годин = 18000; 5 годин = 6000. Ранок 30 ігрових хв = 600 ticks; закриття — не більше 600 ticks.
- **Перевірка.** Перевірити integer conversion у тестах.
- **Ніч і вечір.** Ніч/вечір не тікають.
- **Джерело часу.** Одне джерело time, без `setInterval` у кожній системі, без таймерів браузера в core.
- **Render cap.** Навіть якщо rAF викликається 120 Hz, render cap має бути реальним, а не просто `fps.target`.

```text
on frame: if paused/hidden/not timed phase -> no step
  delta = monotonic elapsed (performance.now)
  if gap > 500ms: discard debt; pause for unexpected interruption
  accumulator += min(delta, 250ms)
  while accumulator >= 100ms, max 3 steps:
    step core; accumulator -= 100ms
  render interpolated state when frame cap allows
  emit UI updates only when meaningful values changed
```

Це baseline для перевірки, не другий цикл поверх Phaser.

- **Один loop.** Використати його existing loop або один зовнішній driver, не обидва.
- **Overload.** При overload — не намагатися відпрацювати весь втрачений час; UI може сповільнити симуляцію при стійкому frame drop, але не пропускати інваріанти.
- **Resume.** Установити `accumulator=0` та свіжий monotonic baseline після resume.
- **Заплановані події** виконуються за `dueTick` та стабільним порядком ID.
- **Порядок тіка**: прийняти валідні input commands → завершити рух/дії → процеси станцій → гості/замовлення → auto staff → phase transitions → emit/save hooks.
- **Граничний тік.** Для граничного тіка успішна подача, виконана до перевірки patience expiry, зараховується; за відсутності подачі — departure. Тест на race.
- **Ідемпотентність.** Вечірня статистика і закриття дня ідемпотентні.

### 3.3 Ізометрія та керування

Логічні world coords — ортогональна сітка або прості точки; проєкція ізометрії `screenX=(x-y)*tileW/2`, `screenY=(x+y)*tileH/2`, плюс camera offset і zoom.

- **Depth sort** за `x+y`/foot position, stable tie ID.
- **Статика.** Підлога/стіни precomposed; спрайт персонажа має foot anchor.
- **Сортування.** Не сортувати все кожен кадр, тільки рухомі об'єкти/зміни.
- **Шляхи.** Fixed slots, adjacency graph, BFS для рівних вартостей або Dijkstra якщо відстані різні; кеш шляхів після зміни layout, не щотіка.
- **Актори.** Немає collision physics, актори можуть проходити візуально повз одне одного; exclusive station ownership не допускає конфлікту ресурсів.
- **Рух** займає відстань/швидкість ticks; path і progress відновлюються з сейву, позиція детермінована.
- **Walks (T07).** Heroes start on free cells (hero-1 in the kitchen, hero-2 in the dining room) and take 3 ticks per cell (TUNE). A walk saves the remaining cells, the ticks spent on the current step and the reserved target; the walk itself is the reservation, so arrival and cancel release it. `WALK` rejects a target another hero is walking to and a repeated tap on the same target. Redirect and cancel apply at once to the reservation, but a begun step is always finished so the hero never jumps. `WALK` is accepted only unpaused in a ticking phase. Each hero walks only inside their own zone (T19 roles).

Hit areas більші за дрібні спрайти, priority: modal/HUD → активний персонаж/контекст → frontmost eligible station/table.

- **Overview.** В overview не можна тихо призначити задачу іншому герою.
- **T10 focus.** The active hero’s last reached cell determines the focused zone. The camera stays fixed within that zone. A portrait tap returns to focus, including a tap on the active hero. Overview toggles independently of selection, only while unpaused, in any phase. A tap on the other hero's work moves nobody and offers the switch, in focus and overview alike (T19 roles). The pass is shared. Timed benchmarks keep the full room in view.
- **T10 HUD.** Portraits show idle or walking from the actual walk state. Offscreen reasons share one expandable notice, sorted by urgency then stable ID; the summary takes the highest urgency and all reasons remain inspectable. T12 supplies real heat notices.
- **T11 tasks.** Each hero has `task`: `null` or `{ operationId, targetId, stage: 'walking' | 'working', mode: 'manual' | 'passive', progress, boostTicks, boosted, dishId }` (`boosted` is the progress made under a boost, `dishId` the food being assembled or plated). R1's only work operation was `chop` at `cutting-board`, a practice portion without output. T14 adds the operations of real recipes and retires the practice: a board tap only walks there and says there is nothing to cut, until T22 brings a recipe that needs it. The operation stays in content, so a saved chop still finishes.
  - **Assign.** `ASSIGN_TASK` reserves the station and orders the walk; work starts on arrival, or at once if the hero is already there; progress begins with the next tick. A walk already heading to that station becomes the task's walk. The task holds the station through walking and working, against other heroes' walks and tasks. Finishing, cancelling or replacing the task releases it. A new order replaces an unfinished task and loses its progress. Nothing else is lost, also after T14, so no confirmation is needed. A `WALK` to the hero's own task station changes nothing, and `CANCEL_WALK` drops a task still on its way. `ASSIGN_TASK` for the task the hero already has is the tap on their own station.
  - **Progress.** An integer from 0 to 240 (TUNE). Passive work adds 3 per tick (8 s for a whole portion). A good stroke sets `boostTicks` to 6 and never stacks; while it lasts, each tick adds 8 instead of 3 and uses one up, so five well-spaced strokes finish in 3 s. Nothing is ever subtracted, and a bad stroke does nothing. Completion emits exactly one `TASK_COMPLETED`.
  - **Mode.** Only the active hero in focus view can be `manual`, so there is at most one manual task. A working hero becomes manual on arrival when active in focus, when the view returns to focus on them, and on a tap on their own station. Selecting the other hero, opening overview or `SET_PASSIVE` makes the task passive and clears `boostTicks`, keeping progress. `GESTURE_PROGRESS` is rejected for a task that is not manual and working. It and `ASSIGN_TASK` are also rejected where ticks are frozen; `SET_PASSIVE` and `CANCEL_TASK` are not.
  - **Gesture.** One pointer owns a stroke; other pointers are ignored. A swipe of at least 40 CSS px (32 with F02, see «Skills and equipment») counts once, on release; a short tap on the pad is the fallback and counts the same. `pointercancel`, `lostpointercapture`, blur, resize and pause drop an unfinished stroke. Pointer data is never saved.
- **T12 heat.** `stations.stove` is `null` or `{ food, startTick }` (`{ dishId, startTick }` before T14); the stage is derived from ticks and never stored. R1 has one dish, `fried-eggs`, with the GDD §5 windows: heating 120 ticks, ready 80, overcooking 80, then burnt.
  - **Boundaries.** With `t = tick - startTick`: heating below 120, ready below 200, overcooking below 280, burnt from 280. Doneness is 100 when ready and `100 - floor(60 * (t - 200) / 80)` while overcooking.
  - **Actions.** A stove tap is a `WALK` to the stove and sends the hero to do the one obvious thing on arrival (at once if already there): put the eggs on, take them off, or throw burnt ones away. These are instant, have no minigame and emit `DISH_LOADED`, `DISH_TAKEN` (with doneness) or `DISH_DISCARDED`. During heating the tap is rejected as `not-ready`. The result is judged at the arrival tick. Heating itself reserves nothing: the cook may leave, and only hero 1 takes the pan off (T19 roles).
  - **Notices.** The stove shows its stage in the scene with a shape as well as a colour. While the dining room is framed, ready is a `warning` notice, overcooking `critical` and burnt `info`. Notices are derived from state, so they survive a restore. Sound cues are postponed by the owner.
- **T13 guests.** State adds `arrivals` (the rest of today's plan), `guests` and, later in the ticket, `orders`, `pass` and `cashMinor`. Guest types live in `src/content/guests.ts` with the GDD §6 numbers for 0.0.2.
  - **Plan.** When the morning turns into service, the core draws the day's 8 guests with `drawInt`: id `g<day>-<n>`, arrival tick, type (55 student / 45 grandma), budget and whether they return their dishes. Day 1 arrivals are at 20, 700, 1400, 2000, 2700, 3400, 4100 and 4800 service ticks, each but the first plus `drawInt(200)` (TUNE). From Day 2 the arrivals come from the demand of «T16 day». New games get a random seed; the harness build uses 0 or `?seed=`.
  - **Phases.** `queue → to-table → ordering → waiting-food → eating → to-desk → paying → leaving`, then the guest is removed. Guests walk like heroes, 3 ticks per cell, block nobody and reserve no hero target. They appear at (10,3). The queue has three cells, (10,2), (10,1) and (11,1); a guest who finds it full does not come in (`GUEST_LEFT` with `full`). The line moves up as places free, and a guest always finishes a begun step before turning. The head of the queue sits down as soon as a table is free, lowest table ID first. Seats are (9,2) and (9,5); the desk cell is (9,6). Put these cells in the layout content.
  - **Tables.** A table's state is derived: `reserved` while its guest walks to it, `occupied` while one sits, `dirty` from T14, otherwise `clean`. It has at most one guest.
  - **Patience.** One integer supply per visit: `seconds * 20`, times 1.5 on Day 1. A tick costs 1 in the queue and 2 while ordering, waiting for food or paying; walking and eating cost nothing. A meal takes the guest type’s eating seconds × 10 ticks (GDD §6); the guest keeps the table until it ends. At 0 the guest leaves with reason `queue`, `service` or `food`, which frees the table and drops the order. A paying guest never leaves unpaid; patience just stays at 0.
  - **Tick order.** Hero walks and actions, tasks, the stove, then guests in arrival order. So a dish served on the tick patience would run out counts (Q09).
- **T13 orders.** An order is `{ id, guestId, dishId, priceMinor }` with the price fixed when taken. The list order is the cooking priority; tapping a ticket moves that order to the front, preserving the order of the others.
  - **Dish and price.** The dish comes from the guest's choice (T14 recipes); its price is fixed in the order. Table walks do not reserve the table; the pass and the desk are reserved like any station.
  - **Taps that can do nothing.** A stove or pass tap that could do nothing now is rejected and moves nobody (`not-ready`, `nothing-to-cook`, `hands-full`, `pass-full`). If that becomes true only on the way, the hero arrives and `ACTION_SKIPPED` gives the same reason. A burnt dish can be thrown away with full hands. A pass tap with empty hands and an empty pass, or a desk tap with nobody waiting to pay, is a plain walk. `DISCARD_FOOD` with empty hands is rejected as `empty-hands`.
  - **Food in T13.** `{ dishId, doneness }`, in `carrying` and `pass`; T14 extends it.
  - **Table tap.** A `WALK` by hero 2 whose use is decided on arrival: a guest who is `ordering` gives the order; one `waiting-food` is served if the hero holds the ordered dish. If nothing applies, the hero just stands there and an `ACTION_SKIPPED` event says why (`wrong-dish`, `nothing-to-serve`).
  - **Refuse.** `REFUSE_ORDER` works from the ticket, at any distance, until the dish is served. The guest leaves with `refused`.
  - **Coverage.** Food is not tied to an order. Only an order whose guest is `waiting-food` needs food. It is covered when some food of its dish exists (stove, hands, pass, or a task making it); matching is greedy in list order. A station works on the first order that is not covered. So food left by a guest who went away serves the next order of that dish, and nothing dangles.
  - **Hands and pass.** Each hero holds at most one food (`carrying`). Taking a dish off the stove puts it in their hands and needs them empty (`hands-full`). A pass tap puts plated food down. With empty hands hero 2 takes one (hero 1 takes none): the oldest that a waiting guest ordered, otherwise the oldest. The pass has 3 places (`pass-full`). Without an uncovered order the stove tap is rejected as `nothing-to-cook`. `DISCARD_FOOD` throws away what a hero holds, anywhere.
  - **Paying.** After eating, the guest walks to the desk. A `cash-desk` tap takes the money from the guest who has waited longest, on arrival: `cashMinor` grows once by the order's price, the order is removed and the guest leaves. Cash starts at 90000. Payment is a critical commit: the message and the new sum in the HUD appear after it succeeds. A game that is not being saved shows them at once. T15 replaces the bare sum with the ledger.
  - **HUD.** A left column holds one ticket per order, in list order, above the notice; it scrolls past two. A ticket's state is derived: `waiting`, `cooking`, `ready` (in the pan or in hands), `pass`, `eating` or `paying`; food is matched to tickets furthest along first. «Відмовити» asks once more. A portrait names what its hero holds, with «Викинути» beside it (no confirmation); the scene shows that food and the food on the pass, and the HUD counts the pass. While tickets are shown the camera frames the room beside them, except while the task panel is open. Messages and the switch prompt sit at the top centre.
- **T14 recipes.** `src/content/dishes.ts` describes each dish by ordered steps, price, tags and ware. Tea: heat, plate (cup). Toast: assemble, heat, plate. Fried eggs: heat, plate. Tags: tea `light`, `traditional`; toast `hearty`; eggs `homely`, `hearty`. Students like `hearty`, grandmas `homely` and `traditional`.
  - **Food.** `{ dishId, stepsDone, boosted, worked, doneness, platedTick, costMinor }` (`costMinor` from schema 13, T14 stock). `boosted` and `worked` count the units of finished counter steps, `doneness` is null before the heat and `platedTick` before the last step. The stove holds a food and its `startTick`.
  - **Assemble and plate** are one operation, `assemble`, at the counter: work 210, passive 3, boosted 7 for 6 ticks (7 s passive, 3 s by hand). With empty hands the tap starts the first uncovered order that begins with assembling, and the result lands in the hero's hands. With food in hands it plates it. Unfinished work leaves ingredients, ware and food untouched, so cancelling costs only the progress; throwing the food away cancels its plating. A counter tap with nothing to do is rejected (`nothing-to-cook`, `needs-heat` for assembled food, `hands-full` for plated food). If the order to assemble for has gone before the hero arrives, the task is dropped with `ACTION_SKIPPED`.
  - **Plated only.** The pass and a guest take plated food; anything else is `not-plated`.
  - **Stove.** The tap loads the food in hands if its next step is heat, otherwise the first uncovered order that begins with heat. Windows are in GDD §5. Tea does not burn: after its window doneness falls to 40 over 200 ticks and stays there.
  - **Quality.** Technique is `55 + 45 * boosted / worked` over all counter work on the food. Freshness is 100 for 150 ticks after plating, then falls by 2 per 10 ticks to 40. `Q` is GDD §5 without mastery, rounded down to an integer (on-time passive eggs give 79, just below the high mark of 80), fixed when served and kept on the guest for T18.
  - **Choice.** When a hero takes the order of an `ordering` guest, the guest draws a dish among those within budget, with weight 3 for a liked tag and 1 otherwise.
  - **Older saves (schema 9).** Cooked food in hands counts as not plated yet, the pan holds food still to be heated, and food on the pass counts as plated, passively and at the tick of the load.
- **T14 wares.** `wares: { plate, cup }`, each `{ clean, dirty }`, starting with 6 plates and 2 cups. In use is derived: plated food, a dish being eaten or carried to the hatch by its guest, and a dirty table. Clean + dirty + in use never changes. A guest holds `ware` from being served until the dish leaves them, and `tableWares` has the ware left on each table or null.
  - **Plating** needs a clean ware (`no-ware`) and takes it on completion. Discarding plated food makes its ware dirty.
  - **After eating**, a guest who returns dishes walks past `dish-return`, a hatch to the sink, and the ware becomes dirty there. The others leave it on the table, which stays `dirty` and takes no guest until cleared.
  - **Clear** is a task at the table: work 300, passive 6, boosted 15 for 5 ticks (5 s / 2 s); the ware joins the dirty ones. A table tap starts clearing only when the table is dirty, only one hero clears a table, and cancelling moves no ware. **Wash** is a task at the sink, one ware each, plates first unless no cup is clean: work 180, passive 3, boosted 9 for 5 ticks (6 s / 2 s). Both need no free hands, so a full pair of hands never blocks the kitchen. Tasks store their `targetId`, because one operation can have several stations; `ASSIGN_TASK` takes it.
  - **Older saves (before schema 11).** Until then plating took no ware, so dishes in use come out of the counts on load, clean first: meals, then food in hands, then the pass. If there was more plated food than wares, the rest in hands is to be plated again and the rest on the pass is removed. A plating task without a clean ware is dropped.
- **T14 stock.** Day 1 starts with six units each of tea, water, bread, cheese, eggs and butter. Their unit costs are respectively 500, 100, 700, 1100, 1800 and 600 minor units; each recipe uses one unit of each listed ingredient, giving the GDD §5 costs. Pre-stock saves receive the full starting supply on migration; already existing food is not deducted retroactively. Food in saves before schema 13 took nothing from the stock, so it migrates with cost 0.
  - **Batches.** `batches: [{ id, ingredientId, count, unitCostMinor }]`, used up first in, first out. Ingredients leave the stock when an assembly completes or a dish goes on the stove, and their cost moves to the food. A save with an assembly at work and no ingredients for it is corrupt.
  - **Reserved** is derived: what a dish begun but not yet paid for holds («Shared ingredients») and what the orders not covered by food still need. A requested dish can be ordered only if spare food (of no waiting order) covers it or stock minus reserved is enough. If it is not, the guest loses patience and picks another dish they can afford and the kitchen can make, and otherwise leaves with `stockout` (T17).
  - **Lost food.** Burnt or discarded food may leave an order without ingredients. Its ticket then says so and the player refuses it. Each ticket also names its next step based on the food matched to that order; uncovered orders reserve the remaining stock in priority order for this guidance. A station works on the first uncovered order the stock can still make, and rejects with `no-stock` if there are uncovered ones but none of those.
  - **Shared ingredients (T22).** A first step at work but not yet paid for holds one recipe's ingredients even if the guest leaves. Match it once to a waiting order of that dish, if any. The board, new orders, tickets and the stove must all count that hold without counting the matched order again. Replacing or cancelling the task releases it. A walk alone does not hold stock or cover an order, so its ticket still waits. A tap on the stove that would need held units is rejected (`no-stock`), moves nobody and leaves the work going; cancelling the work frees them. The work takes its ingredients once on completion.
- **T14 scene.** A station being worked at shows its progress bar and a picture of the work: the dish on the counter, foam on the sink, a cloth on a table. A table shows the dish its guest is eating or the dirty one left behind. Signs on the wall over the counter and the sink count the clean and the dirty plates and cups that are not in use.
- **T15 ledger.** State adds `ledger: { openingMinor, entries }` for the current day. An entry is `{ id, day, kind, amountMinor, entityId }` with id `<day>-<n>` and a non-negative integer amount; its kind gives the direction. `sale` and `resale` bring cash in; `purchase`, `equipment` and `upkeep` take it out; `cogs` and `waste` move no cash. `cashMinor` stays as the running sum and always equals `openingMinor` plus sales less the outgoing kinds. One function in `src/core/ledger.ts` posts entries and moves the cash; nothing else writes `cashMinor`.
  - **Once.** `sale` and `cogs` take the order ID as `entityId` and `upkeep` the day; a second entry of the same kind and entity is refused and changes nothing.
  - **Food.** Its `costMinor` becomes `cogs` when it is served and `waste` when it is thrown away, from hands or burnt from the stove (`entityId` is the dish). Never both. Food that cost 0 posts nothing. So the value of all batches bought, less those left and the food that exists, equals `cogs` + `waste`.
  - **Purchase.** `BUY_STOCK { lines: [{ ingredientId, count }] }`, only at night, is atomic: one new batch at the end of the FIFO and one `purchase` entry per line, whose `entityId` is the batch ID. Counts are integers from 1 to 99 and each ingredient is listed once. It is rejected as `wrong-phase`, `empty-basket`, `bad-basket` or `not-enough-money`.
  - **Closing the books.** `closeBooks` throws away the food on the stove, in hands and on the pass (`waste`; its wares become dirty) and posts `upkeep` 10000 once per day. If the till holds less, it takes only what is there, so cash never goes below 0; loans are T22. The upkeep entry is posted even when it is 0, and a second call for the same day changes nothing. A plating task whose food was thrown away is dropped.
  - **Save.** Schema 14. An older save opens its ledger with its current cash and no entries. Reading checks the sum, unique IDs and that no unpaid order has a `sale`.
  - **Shown cash.** Every payment, purchase and closing of the books is a critical commit; the HUD sum follows committed values, up or down.
- **T16 day.** `morning → service → closing → evening → night → morning`. The first three tick.
  - **Morning.** 600 ticks. `OPEN_BISTRO` («Відкрити») starts the service at once; walks and tasks go on.
  - **Service.** 6000 ticks on Day 1 and 7200 from Day 2. Day 1 has 8 guests at 20, 700, 1400, 2000, 2700, 3400, 4100 and 4800, each but the first plus `drawInt(200)`; T14 had squeezed them only because there was no closing.
  - **Demand from Day 2.** The GDD §7 flow per game hour, `2.0 * (0.5 + R/130) * (1 + 0.06 * (dishes - 3)) * wave`, with the menu factor within 0.8–1.3, the wave 1.5 at 12:00–14:00 and 18:00–20:00 and otherwise 0.75, and at most 1.8 guests per table and hour. `R` is the previous evening's reputation on the 0–100 scale and `dishes` is the size of the menu. Guest n arrives when the summed flow reaches n − 0.5, plus `drawInt(200)`, in strictly rising ticks. Day 2 at R=65 with three dishes has 12 guests, whose patience has no Day 1 bonus.
  - **Closing.** At most 600 ticks, and nobody new comes in. Guests in `queue`, `to-table` or `ordering` leave at once with reason `closed`. Accepted orders are still cooked, served and paid. When the last guest is gone the evening begins at once. At the deadline a guest still waiting for food leaves with `closed` and the order is dropped; one who has eaten, or is eating, pays the order's price without the desk, and the ware in use becomes dirty.
  - **Evening.** On entering it, once: walks and tasks are dropped, the books are closed and the report is shown. Dirty tables and wares stay for the next morning. `GO_TO_NIGHT` leads to the night and `START_NEXT_DAY` («Перейти до ранку») to the morning; each works only in its own phase, so a second tap changes nothing.
  - **Next day.** In one change: the finished day joins `history` (the last 30 days), the day number grows by one, the ledger opens with the cash there is, `tally` is emptied, used-up batches are removed and both heroes stand at their starting cells.
  - **Report.** `tally` counts what the events of the day say: guests arrived, paid, lost by reason, and dishes served by ID. The report is derived from `ledger` and `tally`, never stored twice: revenue, COGS, waste, upkeep, operating result (revenue − COGS − waste − upkeep), average check, cash at the start and now, and purchases and equipment of the night as a separate block. A day in `history` keeps these sums, its number, the cash it opened and closed with and the tally, not the entries.
  - **Clock.** 08:30 plus the morning, 09:00 plus the service and then the closing; the evening and the night show no running clock.
  - **Strategy screens.** The evening and the night are DOM screens over a stopped world: no ticks, no draws, no autosave timer. Pause reasons still apply there. The next morning draws again from a fresh time baseline. Each change of phase is a critical commit, and a reload returns to the same phase.
  - **Save.** Schema 15 adds `tally` and `history`; an older save starts both empty. Guest IDs, arrivals, guests and orders may go past 8 from Day 2.
- **T17 shop and menu.** `src/content/items.ts` has two items for 0.0.2, both from GDD §9: `chalkboard` for 25000 and `comfy-chairs` for 25000, which gives a guest who sits down 15% of their full patience.
  - **Buying.** `BUY_ITEM { itemId }`, only at night, once per item (`already-owned`), posts `equipment`. State adds `items`.
  - **Menu.** State adds `menu`, the dish IDs guests may order. `SET_MENU { dishIds }`, only at night, needs at least one known dish (`empty-menu`). T22 adds night price changes (see «T22 prices»).
  - **Asking for a dish.** When the order is taken, the guest draws from the menu dishes within budget that the board does not cross out, whether or not the kitchen can make the dish. If it cannot, the guest loses 25% of their full patience, `DISH_UNAVAILABLE` names the dish, the guest keeps `substituted: true` for T18, and picks once more among those that can be made; with none, they leave with `stockout`.
  - **Board.** With the chalkboard, a tap on the entrance gives hero 2 the task `board` there (4 s passive, 2 s by hand; hero 1 is told it is the daughter's work). Finishing sets `stopList` to the menu dishes the kitchen could not make for one more order at that tick. The next morning wipes it, and a dish taken off the menu at night leaves it too. Without the item the tap is a plain walk.
  - **Informed guests.** A guest reads the board on arrival. If it leaves nothing on the menu within their budget they do not come in: `GUEST_LEFT` with `informed`, which is lost demand and never a review.
  - **Save.** Schema 16 adds `items` and `menu` (none, and all three dishes, in older saves), schema 17 `stopList` and the guests' `substituted`.
- **T18 reputation.** `src/core/reviews.ts`. State adds `reputation`, an integer from 0 to 10000 (hundredths of the GDD §7 rating, starting at 6500), and `reviews`, today's list of `{ guestId, type, scores, score }`. The weights of GDD §7 live in `src/content/guests.ts`.
  - **Who reviews.** A guest reviews once, on leaving, and only what they lived through; `scores` has no key for anything else, and `score` is the weighted mean over the keys present, rounded.
    - `paid`: all six factors.
    - `food`, `refused`, and `closed` with an order: speed, hospitality, atmosphere, reliability 0.
    - `stockout`: the same four, reliability 0.
    - `service`: speed and atmosphere.
    - `queue`: speed.
    - `full`, `informed`, and `closed` without an order: no review, only lost demand.
  - **Factors.** Quality is the served `Q`. Speed is `min(100, floor(200 * patience / full patience))` with what is left at that moment. Hospitality is 70, +15 if greeted, +15 if warned of a delay («D04»), −30 if refused. Atmosphere is 50 plus the decorations (see «T22 equipment»). Price uses the GDD §7 formula with the order price and recommended price, rounded and clamped (T22). Reliability is 100, or 40 when `substituted`.
  - **Greeting.** Hero 2 greets by being there: a guest is greeted when hero 2 takes their order, and everyone in the queue is greeted when hero 2 arrives at the entrance. Once per guest (`greeted: true`), no extra tap. Sending hero 2 to write the board while already standing at the entrance counts as arriving. It emits `GUEST_GREETED`.
  - **Evening.** On entering it, once and after the last guest is settled, `reputation` becomes `0.85 * old + 0.15 * mean score * 100`, rounded once. Without reviews it stays. The next `planDay` uses `reputation / 100` as `R`; nothing changes the flow of the day in progress.
  - **Shown.** Stars are `1 + 4 * R / 100` with one decimal. The report shows them before and after the day, and what moved them. The main factor of a review is the one with the largest weight × |score − 70| (the first of equals in the order of GDD §7); reviews are grouped by it and by its side of 70, so praise and complaints about one factor stay apart. Complaints come first; each group has its count and one line of what to do about it. A guest greeted a moment ago shows a smile for 20 ticks, which is not saved.
  - **Save.** Schema 18 adds `reputation`, `reviews` and the guests' `greeted`; a day in `history` adds `reputation` after it and `reviewCount`. Older saves get 6500, no reviews and nobody greeted, and each of their history days 6500 with no reviews. A guest served before recipes has no `Q`, so their review has neither quality nor price.
- **T19 growth.** `src/core/growth.ts`. State adds `growth`: for each hero `{ level, xp, sp, today }` from `{ 1, 0, 0, 0 }`; `today` is the XP gained since the morning, for the evening report. XP comes only from events, in the same change as the event itself, so a reload never repeats it: `FOOD_SERVED` gives hero 1 5, and 3 more from quality 80; `ORDER_PAID` gives hero 2 5; an evening with a positive operating result gives each 15. Level L takes `30 + 15 * (L - 1)`, the rest carries over, and each level gives 1 SP (`LEVEL_UP`).
  - **Day 1 gift.** If hero 2 has no SP on entering the evening of Day 1, the story gives 1 (`STORY_REWARD`).
  - **Save.** Schema 19 adds `growth`. Older saves start at zero, and hero 2 gets the gift SP if their Day 1 is over.
- **T19 roles** (owner decision, GDD §2 LOCK). Hero 1, Лев, works only in the kitchen and hero 2, Міра, only in the dining room. This wins over any older line here that lets either hero do something.
  - **Rule.** `src/content/heroes.ts` gives each hero a home zone. The core, not the UI, refuses a `WALK`, task or use at an entry of the other zone with one reason, `other-hero`, and changes nothing. The pass is the only shared entry, each hero on their own side: hero 1 puts food there, hero 2 takes it (and may put it back). Routes stay inside the home zone. Hired staff (T23) follow their own capabilities.
  - **Tap.** A refused tap moves nobody and does not switch by itself: a notice names whose work it is, such as «Це робота Міри», with a button that switches. It lasts 4 s of game time, and works the same in focus and overview.
  - **Saves.** Schema 21 holds no hero outside their zone, no walk or task across it and no unplated food with hero 2. An older hero on the wrong side is put on their start cell (one already home stays), and drops the walk and any task that was on its way or is not theirs. Plated food of a cook who was out in the hall or heading there goes to the pass, or stays in his hands if the pass is full. Unplated food of hero 2 becomes `waste`. No order, ware or money is lost.
  - **No dead end.** Whatever a hero can pick up or start, that hero or the other one can finish or discard.
- **T19 story.** `src/core/story.ts` and `src/content/story.ts`. State adds `story: { learned: string[], hints: boolean }`, on in a new game and off in a save from before schema 20.
  - **Hints.** `hintOf(state)` is a pure function: the most urgent thing to do now that is not in `learned`. An event teaches it (`BISTRO_OPENED`, `ORDER_TAKEN`, `DISH_LOADED`, `DISH_TAKEN`, `DISH_PLATED`, `FOOD_PASSED`, `FOOD_SERVED`, `ORDER_PAID` at the desk, a finished `wash` or `clear`, then `STOCK_BOUGHT` and the first skill at night), also while hints are off. So the player may do things in any order, and nothing waits for a hint. A hint names the hero and the station; that station is outlined in the scene. Urgency: open, take, plate, pass, serve, pay, order, load, clear, wash. A hint is only a move the core takes now, by a hero who is not walking or working, at a station nobody else is seeing to; otherwise the next one shows, or none. Cooking, plating, passing and washing are the father's; taking the food from the pass and everything in the hall are the daughter's (T19 roles). Lesson IDs are saved and never renamed.
  - **Night.** At night `hintOf` answers only with `stock` (a dish on the menu has an ingredient for fewer than 4 portions) and then `shop` (an item the till can pay for: the chairs, or the board after a `stockout`), then `skill` (D01 while hero 2 has the SP for it); `ITEM_BOUGHT` teaches `shop` and `SKILL_ALLOCATED` teaches `skill`. No hero is named. The card lies above the night tabs, and first the tab, then what to buy or learn there, is outlined.
  - **Control.** One small card that covers no control, with «Зрозуміло» (skips this hint, `SKIP_HINT`) and «Без підказок» (turns them off, `SET_HINTS`). It stands on the right under «Пауза», or under the ticket when there is one, and waits while there are two or more orders, the task panel, the pause screen or the fullscreen note. The pause screen can turn hints on again and lists all of them to read.
  - **Scenes.** Up to three short lines between Lev and Mira: the first morning, the first payment, the first evening, the second morning. They never stop the clock or block a tap. `sceneOf(state)` names the one whose moment is now and not seen, and it goes to `learned` as soon as it is shown (`SEE_SCENE`), so a reload never repeats it. By day it stays 120 ticks under the messages; the evening's stays on the report. Hints off do not silence scenes.
  - **Pace.** Following the hints, the first guest is served and has paid within 90 s of active play (900 ticks) after opening.
  - **First guest.** `g1-1` is always a grandma who can afford tea, returns the cup and asks for tea, the shortest recipe. The plan and the order still make the same draws, so the other seven guests of a seed do not change.
  - **Save.** Schema 20 adds `story`. Older saves get nothing learned and hints off.
- **T20 skills.** `src/content/skills.ts` has `{ id, owner, name, text, effect, prerequisites, costSp, position }`, for 0.0.2 only F01, F03, D01 and D03, because a node is listed only when its effect works. State adds `skills`, the owned IDs. `ALLOCATE_SKILL { skillId }`, only at night, spends the owner's SP: `wrong-phase`, `unknown-skill`, `already-owned`, `skill-locked` or `not-enough-sp`. It is a critical commit.
  - **F01** makes a stroke last 1 tick longer in `chop`, `assemble` and `mix`. **F03** makes the ready window 15% longer (rounded down). **D03** gives a guest 10% of their full patience when greeted. **D01** opens the guest book. Effects are derived from `skills`, never stored; the save checks for boost ticks and patience must allow them.
  - **Book.** State adds `book: { visits, facts }`: served guests by type, and `{ count, day }` by fact ID, `day` being the first time. Facts per type are `returns`, `leaves` and one per liked tag, 7 in all. They are written only once D01 is owned, from the guest who returns or leaves a dish and from the order of a dish with a liked tag. A new fact gives hero 2 10 XP, once. A fact is typical from 3 sightings, and `returns` and `leaves` only while seen more often than the other.
  - **Screens.** The night has two more tabs. «Навички»: a map with a start for each hero, scrolled by a finger and with + and − for zoom (never so small that a node is under 44 px); a tap on a node opens its details beside the map with the effect, the price and what is missing. Owned, available (prerequisites owned) and locked nodes differ by shape, border and mark, not only by colour. «Перейти до ранку» and the tabs stay put while the tab below scrolls. «Книга»: per type the line from GDD §6, visits, known facts with the day and count, and how many are still unknown; before D01 it says what opens it.
  - **Save.** Schema 22 adds `skills` and `book`, both empty in older saves.
- **T22 recipes (0.1).** Keep the three opening dishes and six starting batches. A night offers the next day's recipes in GDD §5 order. Only the player adds them to the menu. A first step at the board or counter takes all ingredients on completion. The last step at the counter includes plating, even for salad. Soup, hot sandwich and pancakes need the usual plating after heat. The food in hand keeps its completed steps and technique across walks, cancellations and reloads. A step that would finish a dish needs a clean plate. Without heat, quality uses just technique and freshness in the ratio 45:20. Give Лев 25 XP once on first learning each new recipe, including pancakes. A migrated game already past an unlock gets the recipe without retroactive XP.
  - **Salad.** The recipes known are derived from the day and phase (`fromDay`), so nothing new is saved. The board's `chop` carries the `dishId` of the first uncovered order that starts there and gives `DISH_CHOPPED`; with no such order a tap only walks, and a `chop` without a dish (old saves, the bare command) makes no food and takes nothing. A new lesson `chop` points to the board.
  - **Pasta, soup, hot sandwich.** Pasta and soup: chop, heat, plate. Hot sandwich: chop, assemble, heat, plate, so the counter takes chopped food in hand both to assemble and to plate. Tags: pasta `hearty`; soup `homely`, `traditional`; hot sandwich `hearty`. Tickets and hints name the station of the food's next step, and the menu lists each dish's way. Pasta (100 ₴) is above every student and grandma budget, so it is first ordered by the guest types of Day 2 below.
  - **Costs in minor units.** Tomato 1200, cucumber 900, oil 500, pasta 1800, carrot 700, potato 800, broth 1300, flour 400, milk 400. All portions use one of each. The menu lists ingredients and where to work. The book unlock never buys stock.
  - **Guests.** Keep the Day 1 draws. Use the GDD §6 eating times on all days and the five weights and review weights from Day 2. Schema 29 corrects the doubled meal durations. A guest still eating past the corrected limit in an older save finishes on the first active tick. A pair still takes one table and one order. One draw picks the type by the day's shares, in the order student, grandma, office guest, couple, gourmet. Speed, price and quality preferences are not recipe tags, so the liked tags are (TUNE): office guest `light`, couple `homely` and `light`, gourmet `traditional`. The night menu shows each dish's tags. D01 records actual choices and dish returns. D02 adds a breakdown by guest type of what they ordered, including budget and speed tags from actual visits. Starting with D01, record each order with its price, budget and active tick; delivery records its tick. Cheap means at most half the budget, fast means delivered within 300 active ticks (30 seconds); an undelivered or refused order is never fast. D02 reveals these records, while D01 shows only its facts. Schema 28 starts the breakdown empty for older saves. Keep the original fact IDs. For long games retain individual visits for the current day and the previous 29, with lifetime counts by type, dish, cheap and fast. Older detail drops when the next day starts, so Day 31 keeps Days 2–31. The book shows the lifetime counts above the retained visits. Schema 30 adds `book.totals`; an older save counts every recorded visit before dropping the old detail. A guest with no affordable dish leaves before ordering without a review, counted separately from a stockout.
  - **Prices.** At night set a known recipe to a whole hryvnia from 80% to 150% of its recommended price, inclusive. Show recommended price, ingredient cost and gross margin. The board and budget use the chosen price; an order snapshots it for payment and the GDD §7 price score. A guest who cannot afford any menu dish leaves without a review and counts as priced-out demand, separately from stockouts. Schema 23 saves prices; older saves start at the recommendations.
  - **Skills and equipment.** T22 delivers the 13 nodes through 0.1, including D11's two-task queue and the electronic queue. T23 adds hiring to D11. Describe only working effects. F02 reduces the swipe threshold for assembly (`assemble`, plating included) and mixing (`mix`) from 40 to 32 CSS px; chopping and every other operation keep 40, and the tap fallback is unchanged. Its text names both mixing and assembly. F04 gives a warning 20 ticks before readiness and adds 10% of the base ready window (rounded down on its own), additive with F03. Neither changes heating or overcooking time. The warning is only a sign (`soon`): the pan is still heating, so a tap is still `not-ready`. It shows as a message, an outlined ready triangle over the stove and, while the dining room is framed, an `info` notice; like the other stages it is derived, so it survives a restore. F02 needs F01 and F04 needs F03. Keep the shop's ten items from GDD §9, including the record player's atmosphere effect. Sound stays postponed.
  - **D04.** Міра can warn a guest waiting for food once per visit. It takes a walk to that table and 20 active ticks of work. Only a still-waiting guest at completion gets 20% of full patience and +15 hospitality. Apply the visit cap of 1.6 times full patience. A cancellation, departure or delivery before completion gives no bonus. «Попередити» is on the ticket of a waiting guest and orders the hero in front, so Лев is offered the switch like on a table tap. The work is always passive and binds the guest, not the table. The warning is spent only when it completes; a departure or delivery calls the task off, and tapping the table with a dish in hand serves it instead. Schema 31 adds the guests' `warned` and the warning task's `guestId`; older saves have nobody warned.
  - **D06 and D07.** At night D06 shows the day's spending by category and estimates how many more sales at today's average contribution (revenue less COGS per paid order) would cover today's equipment spending. Round up, show zero for no spend and explain when no positive estimate is possible. D06 has no prerequisite (GDD §8). The night's stock and shop tabs show it. Spending is the cash paid out since the morning (stock, equipment and upkeep); COGS and waste are food already bought, so they are not counted again. No positive estimate means no paid order today, or revenue not above COGS while equipment was bought. D07 requires D06 and gives a 5% discount on each ingredient line of 10 units or more, per purchase. Use the discounted unit cost for the basket, cash and FIFO. Keep already purchased batches at their recorded costs. The basket shows the price paid and the saving; money may then have kopiykas, shown after a comma.
  - **D11.** Міра can line up two tasks total, the current one and one explicit follow-up. Only hall work (clearing a table or writing the board) can follow. Recheck when the first finishes, drop invalid work, clear the queue on cancellation, replacement or evening. The electronic queue costs 1200 ₴ and takes the order on seating, using the same budget, board and stock rules. It never greets, serves, clears or collects payment. Міра can still greet at the entrance, and that is the only greeting left to a seated guest: one who missed it gets none, so no +15 hospitality and no D03 patience. It is the item `e-queue`, needs D11 to buy, and schema 33 admits it. Its `ORDER_TAKEN` has `characterId: null`. Queueing is explicit: while Міра has a task, the bottom bar offers «+ стіл N» and «+ дошка», and «Далі: … ✕» takes the job off. Nothing is reserved until it starts. It starts as soon as the current task finishes or its warning is called off, and is judged like a fresh order. Walking elsewhere counts as replacement. Schema 32 stores it as `queued` on the hero.
  - **Second burner.** The second burner costs 800 ₴ and adds a second kitchen target only after purchase. Both pans have independent timers, ticket coverage, stage signs and offscreen notices; closing writes off each remaining pan once. Ingredients held by work or other orders remain reserved. Schema 26 saves both pans; older saves retain their original pan and start with an empty second slot.
  - **T22 equipment.** The plant (80 ₴), lamp (120 ₴) and record player (450 ₴) add 5, 8 and 12 to the atmosphere score (TUNE); the room is 50 bare and at most 100, and a review keeps the score of the moment the guest left. None needs a skill. The professional knife (450 ₴) needs F01 and makes `chop` 192 units of work instead of 240, so it is 20% shorter both left alone and by hand; a chop left unfinished at the purchase keeps its share. The shop shows price, needed skill and the figure without and with the item. The decorations stand along the dining room's back wall and block no cell. Schema 25 admits the four items. F14 needs F05 and opens the 2400 ₴ dishwasher. At the sink Лев loads up to six dirty wares; the batch takes 120 active ticks independently of him. Remaining dirty wares may be washed by hand. A batch persists through closing and frozen evening/night, and schema 27 saves its contents and remaining time.
  - **Recovery.** Use GDD §7. The first repayment is at the close of the third open day after borrowing. After the last payment, seven more open days must finish before a new loan. A night with emergency supplies keeps tea and toast on the menu until morning. A sale cannot remove a running dishwasher. Count portions the current menu can make without spending any one unit twice. Offer the loan or emergency menu before the next morning, and check again if a purchase or menu change leaves the player short. The emergency supply is separate, free, spent before paid stock, and expires at closing. A sale of optional equipment pays half its price once. No sale can leave the menu empty or remove a starting station.
  - **Night loan.** Offered at night while the till is below 200 ₴, the stock covers fewer than six portions of the current menu and `canBorrow` holds. The portions are the best mix of menu dishes, counted up to six, with no unit used twice. The offer is derived, never stored, so a purchase, a sale or a menu change brings it or takes it away. `TAKE_LOAN`, a critical commit, adds 400 ₴ (`wrong-phase`, `loan-unavailable`). Declining is just going on to the morning. A loan taken on the night of day N is first paid at the close of day N+3: after the upkeep, the lowest of 50 ₴, the debt and what the till holds above 200 ₴. Paid off at the close of day P, the next one can be taken on the night of day P+7 at the earliest. The ledger kinds `loan` and `repayment` move cash but are neither revenue nor a cost, so the operating result and the D06 figures leave them out. The evening report shows the day's payment and the remaining debt, and the night's loan under the previous night. State adds `loan: { borrowedDay, owedMinor, repaidDay }` or null; schema 35 adds it, the two ledger kinds and `loanMinor` and `repaymentMinor` in the history.
  - **Emergency menu.** Offered at night when the loan's money and stock conditions hold, `canBorrow` does not and the night has no emergency supply yet; the night of the loan itself counts. `TAKE_SUPPLIES`, a critical commit (`wrong-phase`, `supplies-unavailable`), gives six free units each of tea, water, bread and cheese and puts tea and toast on the menu, where they stay until morning (`emergency-menu`). The offer is derived, and a repeated tap gets nothing. The supplies are batches marked `emergency` at cost 0, placed ahead of paid stock, so any recipe spends them first; what they make adds no COGS or waste. Closing the books removes the rest and leaves purchased units. A later short night without a loan is offered them again. Schema 36 admits the mark.
  - **Selling equipment.** `SELL_ITEM { itemId }`, only at night, pays half the price for an owned item and is a critical commit: `wrong-phase`, `unknown-item`, `not-owned`, `item-busy` (a dishwasher with a batch, a second burner with a pan) or `empty-menu` (the breakfast book while pancakes are the only dish on the menu). The item can be bought again at the full price. The ledger kind `resale` brings the cash in; it is not revenue, so it changes neither the day's result nor the D06 spending and estimate. The book takes pancakes off the menu, the chalkboard takes its crossed-out list with it, and a half-done chop keeps its share of the work without the knife. State adds `soldItems`, the items ever sold back, so a rebought book gives no XP again. The night's shop shows what was sold today; the evening report shows the previous night's stock, equipment and sales, since a day's own night comes after its report. Schema 34 adds `soldItems`, `resale` and `resaleMinor` in the history; an older save has none sold.
- **Phase changes.** The core changes a timed phase at the end of the tick that reaches its boundary, so what happened on that tick still counts. A save standing on a boundary (from before closing existed) moves on at its next step.
- **Камера.** Camera zoom/tween 180–250ms, reduced-motion без tween; hit testing після актуального transform, не старого.
- **Resize.** На resize не робити recreate game instance.
- **Перемикання** активного героя конвертує manual → passive без втрати нормованого progress, один gesture session; passive не генерує input.
- **Мінігра.** Ручна мінігра доступна лише поточному actor на правильній станції.
- **Pointer events** + capture при необхідності, `pointercancel` / `lostpointercapture` / blur припиняють жест без double action.
- **Touch policy.** `touch-action: none` лише на ігровій зоні/жестовому контролі; стратегічні панелі підтримують scroll/pinch, не глобально забороняти zoom [S19].
- **Fallback.** Tap fallback для swipe/drag.
- **Overlays.** DOM overlays не пропускають taps у світ.
- **Feedback.** Кожна команда має immediate feedback (обводка, іконка чи animation) незалежно від часу переміщення.

### 3.4 Моделі контенту й симуляції

Typed data arrays / JSON, стабільні string IDs, ніякого власного DSL.

- **Рецепти** — ordered steps зі stationType, operationType, durationTicks, ingredient amounts, readiness window.
- **Skills** — id, owner (father/daughter/joint), coordinates, prerequisiteIds, costs, level/event condition, typed effects (`unlock`, `modifier`, `grantAction`, `staffPermission`).
- **Effects** розраховуються звичайними функціями на зміну skill/item/стану; не `eval`, не dynamic scripts.
- **Balance config.** Одне місце для balance config: rates, starting funds, pressure, prices, caps, thresholds.
- **Валідація** на build/test: unique IDs, існування refs, ациклічні prereqs, reachable mandatory nodes, positive durations, valid slots, no negative costs, кожен advertised unlock працює.
- **Статус вузла.** Виконані/майбутні nodes не плутати.

Клієнти — state machines, відвідувачі генеруються на основі seed та day plan.

- **Час.** Не тікати у стратегічній фазі.
- **Замовлення.** Order price snapshot при прийнятті; гість, якому відмовлено до входу, не дає негативний відгук; відмова після прийняття записується.
- **Посуд** — окремий bounded resource (clean, in-use, dirty); сума постійна окрім покупки/списання.
- **Атомарність.** Робочі ресурси атомарно переходять між станами.
- **Відхід гостя.** При відході гостя: release table/reservations, якщо страва вже готова — повернення у допустимий запас або списання; ніколи не дублювати.

Економіка — integer minor units, transaction records `id`, `day`, `kind`, `amount`, `entityId`; один валідований mutation на операцію.

- **Витрати.** COGS і waste тільки за спожитими ресурсами, закупівля cash flow; purchase обладнання не COGS.
- **Ledger.** Зберегти ledger дня та агрегати попередніх днів; raw events не накопичувати безмежно.
- **Закриття дня.** `closeDay` перевіряє `closedDayId`, нараховує витрати/XP/репутацію/зарплати один раз, transition атомарний.
- **Нічні покупки** додаються до cash ledger дня.
- **Новий день.** `startNextDay` один раз aging, construction/day counter.
- **Інваріанти.** Тестові інваріанти: inventory >=0, reserved<=available, один payment на order, один day report, staff task capability, valid graph, reconciliation, skill costs не від'ємні.

## 4. Lifecycle, pause/resume і збереження (P0)

### 4.1 Pause controller

Централізований набір причин `manual`, `hidden`, `blur`, `portrait`, `display-change`, `unexpected-gap`, `restored`, `storage-error`, `update-pending` (останні 2 за потреби).

- **Вхід у паузу.** Зміна причини не знімає інші; `visibilitychange` hidden, window blur, `pagehide`, fullscreen/orientation changes → pause, freeze tick, cancel pointer session, stop world animations/rAF render та audio, request save.
- **Вихід.** `pageshow` (включно BFCache), focus/visible/landscape → прибрати лише відповідну причину, але залишити explicit resume latch.
- **Resume.** Продовжити дозволено тільки після user action і коли foreground/landscape.
- **Reason types.** `hidden`, `blur`, `portrait` and `storage-error` are ongoing conditions: only their matching signal clears them (for `storage-error`, a successful save retry), and resume is rejected while any is active. `manual`, `display-change`, `unexpected-gap` and `restored` are one-off reasons that an accepted user resume clears. The controller and latch are session data, never saved.
- **Page visibility.** Keep `hidden` active while the document is hidden or a `pagehide` is awaiting `pageshow`. A visible document alone cannot clear the latter condition.
- **Display changes.** `display-change` covers leaving or re-entering fullscreen and a flip between the two landscape sides. Turns to and from portrait are `portrait`.
- **Startup.** The first fullscreen entry, requested by «Грати», is not an interruption. Neither is opening the game in portrait: it waits for landscape and starts without a resume, unless another reason arrived meanwhile.
- **Loading.** The first draws compile shaders and upload textures and can take longer than the gap limit. Until one frame has arrived within the limit, a long gap adds no ticks and does not pause.
- **Checkpoint hook.** The session reports every new reason, also while already paused, so T06 can save on each interruption.
- **Ніч.** У нічній фазі не створювати окремий таймер.
- **Реальні переривання.** Системні діалоги, блокування телефона, вхідний дзвінок, multitasking, reload мають пройти реальну перевірку.
- **Blur.** `blur` може не означати hidden, але тут conservative pause — явна вимога.
- **Захист.** Не обіцяти, що всі OS overlays дають однакові події; gap detection як додатковий захист.
- **Catch-up.** Ніколи не додавати offline catch-up.

MDN прямо застерігає, що `pagehide` / `beforeunload` не гарантовані на мобільних [S05–S07]. Тому lifecycle save best effort, основа — часті checkpoints під час гри. Не покладатися на `beforeunload`, не блокувати закриття вкладки.

### 4.2 Save contract

IndexedDB з одним active slot і одним попереднім валідним snapshot, окремо settings лише якщо потрібно.

- **Метадані.** `schemaVersion`, `contentVersion`, `saveRevision`, checksum optional для виявлення випадкового пошкодження; формальна валідність/інваріанти обов'язкові.
- `savedAt` лише для UI, не для часу.
- **Envelope.** `{ schemaVersion, contentVersion, saveRevision, savedAt, state }`, current `schemaVersion` 35. The versions and revision live only here, not in `GameState`. `saveRevision` starts at 1 (0 means an empty slot); `savedAt` is an ISO 8601 string. Reading rejects unknown or missing fields and reports another version separately from corrupt data. Elapsed phase ticks are at most 600 in morning and closing, 18000 in service and 0 in evening and night.
- **Schema 2.** Each hero is `{ id, cell, walk }`; `walk` is `null` or `{ targetId, path, stepTicks }` (§3.3). Reading checks free cells, single steps, an anchor of the target at the end and one owner per target. Schema 1 (`{ id }` only) is validated as it was and migrated on read to the starting cells with no walk; storage is rewritten only by the next save. A build that knows only an older schema reports a newer one as unsupported and leaves it alone.
- **Schema 3.** State adds `view`: `focus` or `overview`. Only the choice is stored; the focused zone is derived from the active hero’s `cell` (§3.3), and camera coordinates are never saved. Schemas 1 and 2 have no `view` and are migrated on read to `focus`.
- **Schema 4.** Each hero adds `task` (§3.3 «T11 tasks»). Saved progress is below the operation's work, because a finished task is removed. Reading checks that a walking task has a walk to its station and no progress, that a working one has no walk and stands at the station, that manual belongs to the active hero in focus, that only manual has a boost, and one owner per station across walks and tasks. Schemas 1–3 are migrated on read to no task.
- **Schema 5.** State adds `stations: { stove }` (§3.3 «T12 heat»). Reading checks a known dish and a `startTick` from 0 to `tick`. Schemas 1–4 are migrated on read to an empty stove.
- **Schemas 6 and 7.** State adds `arrivals` and `guests`, then `orders` (§3.3 «T13 guests», «T13 orders»). A guest in `waiting-food` or later has exactly one order until payment. An older save in service gets today's plan without the arrivals that have passed.
- **Schema 8.** Each hero adds `carrying`, the state adds `pass` (at most 3) and `cashMinor`, and each guest adds `sinceTick`: when they began to eat or to wait at the desk, otherwise 0. Older saves are migrated to empty hands, an empty pass and 90000; a pan in them stays and becomes food without an order.
- **Schemas 9 to 13.** 9 has recipe steps on food and tasks, 10 ware counts, 11 wares in use, 12 ingredient batches and 13 the cost of food. How older saves are upgraded is in §3.3 «T14 recipes», «T14 wares» and «T14 stock».
- **Schemas 14 and later** are described with their ticket in §3.3: 14 ledger, 15 tally and history, 16 items and menu, 17 stop list.
- **Вміст snapshot.** Snapshot містить фазу, tick, RNG, активного героя, рух/поточні задачі, cooking readiness, гості/терпіння, order states, staff, inventory batches/reservations, cash ledger, skills/XP, книгу гостей, construction та pending day events.
- **Не зберігати** поточні pointer coordinates або візуальні ефекти; при restore — stable gesture progress, neutral input.
- **Камера.** Відновити камеру за activeCharacter/overview, не raw tween.
- **Фази.** Збереження навіть у ранку/закритті.

**Проста стратегія замість event sourcing:** один atomic transaction переносить попередній snapshot у backup та записує новий.

- **Writer.** Один writer з чергою останнього запиту; при паралельних save requests не перезаписувати новішу revision старою.
- **Snapshot.** Знімок immutable/structured clone на межі commit.
- **Writer queue.** The snapshot is copied when requested; its revision is assigned when written. A pending autosave is replaced by any newer request; critical commits are all written, in order. A request is acknowledged once its state or a newer one is committed. A failed write rejects the waiting requests and stops the queue, keeping it until an explicit retry.
- **Autosave**: кожні 2 секунди активної гри при dirty state + одразу після важливих транзакцій (оплата, покупка, XP/skill, transition, build start, inventory commit) + pause/hidden.
- **Критичні дії.** Дії пов'язані з коштами/ресурсами мають persisted commit перед показом як завершених або rollback/повтор із тим самим ID; не показувати успішний «saved» до transaction complete.
- **Частота.** Для частих taps не робити disk write на кожний raw pointermove; serialize тільки milestones/через 2s.
- Не зберігати snapshot кожні 100 ms.
- **Без журналу.** Не створювати журнал подій поверх snapshots без відтвореної необхідності.

Restore: load primary → validate schema + invariants → migrate old versions sequentially → fallback backup → якщо обидва невалідні, повідомити й запропонувати import/restart (не затерти автоматично).

- **Після restore** pause.
- **Title.** The slot is read before play is enabled: «Грати» when empty; otherwise «Продовжити», or «Нова гра» with a confirmation. Declining writes nothing. A restored game shows its HUD time and stays paused with reason `restored`. The title reads the slot as usual. Timed benchmark sessions start fresh and neither restore nor write the slot.
- **Unreadable slots and conflicts.** If neither slot can be read, block normal play and require confirmation before replacing them with a fresh snapshot; recheck in the transaction so a concurrently repaired save is kept. A fresh random revision makes a collision with an old writer unlikely. Unsupported versions receive a distinct message. A stale revision or unreadable data during a write freezes the session and offers export or reload instead of retry.
- **Unavailable on read.** If storage cannot be opened or read, block normal play and offer a retry of the read; do not treat the slot as empty. Isolated timed benchmark runs remain available.
- **Помилка сховища.** `QuotaExceededError`/storage unavailable → зупинити гру після невдалої критичної транзакції, показати «Не вдалося зберегти», retry/export.
- **Failed write.** Any failed checkpoint freezes the game with `storage-error`; the frozen state stays queued and «Продовжити» is not offered until a retry commits it. If the final write on leaving fails, the title shows the same retry/export instead of any way to play, including timed runs, and keeps that session until a retry succeeds.
- **Rollback.** При unexpected kill можливий rollback до останньої committed revision; ціль R1/R6 — не більше 2–3 секунд звичайного gameplay за нормальних умов, не абсолютна гарантія ОС.
- Критичні committed транзакції не дублюються.
- **Persist.** Запит `navigator.storage.persist()` лише якщо підтримується, обробити false/exception; не вважати його гарантією [S08–S09].
- **Контексти.** Сейв прив'язаний до origin/browser context; Safari tab та Home Screen app можуть мати різні storage contexts — перевірити; експорт/імпорт як міст.
- **Sync.** Ніякого автоматичного sync між телефонами.
- **Ризик втрати.** Private mode або очищення site data може знищити прогрес. UI пояснює це один раз і в Settings.

Export JSON: human-readable envelope з версією, дата UI, state; import перевіряє schema/refs/ranges і migrations, показує summary day/cash, потребує підтвердження заміни; backup поточного перед імпортом.

- **Мережа.** Немає зовнішніх завантажень.
- **Дві вкладки.** Два одночасні tabs не повинні беззвучно перезаписати прогрес: перевірка persisted revision та ідентичності прочитаного snapshot у транзакції та stop/save-conflict UI; якщо простіше, додати BroadcastChannel для попередження, без розподіленого lock service.
- **Backup repair.** A damaged primary can cause a revision to be reused when the backup becomes current. Compare the validated, migrated observed snapshot with the current one inside the write transaction, even when revisions match; an empty observation only matches an empty slot. After a successful write the writer observes its own committed snapshot; a failed write retains the previous observation for retry.
- **Конфлікт.** Залишити поточний сейв доступним через export, запропонувати перезавантаження свіжого.
- **Регресії**: нормальний reload, kill, migration, backup fallback, import invalid, stale revision, tab visibility, offline.

## 5. Mobile shell, rendering, audio, offline

### 5.1 Viewport та fullscreen

`viewport-fit=cover`, CSS safe areas (`env(safe-area-inset-*)`), `100dvh` із fallback, layout based on actual visual viewport/resize, HUD у safe bounds.

- **Орієнтація.** Landscape в обох напрямках; portrait = pause + rotate hint.
- **Start** button викликає `requestFullscreen` лише при support і user gesture; orientation lock після fullscreen, обидва promise handled.
- **Відмова API.** Якщо API не підтримує або відмовляє — не блокувати гру, показати доступну область й optional Home Screen PWA.
- **Підказка.** Якщо fullscreen або orientation lock відсутні чи відхилені — одна коротка немодальна картка з кнопкою закриття, збоку від кімнати (не перекриває станції від 667×320). Без обіцянки встановлення. У вже запущеному з головного екрана (standalone) режимі картку не показувати.
- **iPhone.** На iPhone не припускати generic element fullscreen, підтримка обмежена [S10–S12].
- **Toolbar.** Browser toolbar, dynamic viewport, system edge gestures не повинні обрізати кнопки.
- **PWA** manifest `display: standalone`, `orientation: landscape` як hint, stable scope/start URL; не обіцяти примусовий lock.
- **Тестові viewport.** Landscape viewport tests 667×320, 844×390, 926×428, 915×412 CSS px (synthetic, не твердження про конкретні фізичні viewport). Врахувати меншу фактичну область.
- **Текст.** У DOM текст/контроли crisp незалежно від canvas resolution.

### 5.2 Renderer та UX budget

Єдина scene, camera views, offscreen culling, no offscreen rendering of NPC; логіка продовжується лише поки foreground.

- **Assets.** Atlas textures; статичні підлоги/стіни pre-rendered; sprite animation only when visible, не створювати DOM element per sprite.
- **Ефекти.** Статичні тіні, мінімум particles, без dynamic light/shader/blur/refraction, без full-screen transparent layers, без 3D.
- **Заборонено в loop.** Не робити `getImageData`/canvas screenshots в game loop; не завантажувати текстури кожну зміну.
- **Atlas.** Початковий atlas 1024/2048 px, підбирати після профілювання.
- **Роздільність.** Не використовувати нативний DPR 3×/4× без обмежень: Canvas 960×540 baseline, 1280×720 quality candidate, logical viewport scales; maintain aspect and safe layout.
- **Sizing.** `FIT`/еквівалент або controlled sizing із cap, не створювати GPU buffer на всю physical resolution [S04].
- **Якість** спрайтів має бути достатньою, тексти HUD DOM.
- **FPS modes.** 60/30 FPS modes: explicit cap, не перерисовувати world у нічній фазі, при pause зупинити loop після static frame; DOM transitions лише за потреби.
- **Скло.** Liquid Glass-inspired CSS: opacity, borders, gradients, transform; не постійний `backdrop-filter` над активною сценою [S20].
- **Режими.** Reduce motion / opaque mode.
- **Панелі.** Стратегічні панелі використовують звичайний DOM; skill map може SVG або Canvas після вимірів, не імпортувати графову бібліотеку без потреби.

UI update budget: clock раз на 0.5–1с або зміну показаної хвилини, гроші/репутація/статуси за подією, progress у canvas, React selectors не ререндерять весь app 10/60 разів на секунду.

- **Ліміти HUD.** Макс 5 груп HUD, 2 видимі репліки, 1 critical signal, 1 contextual panel, 1 manual gesture.
- **Дотик.** Interactive target 44 CSS px мінімум де можливо; якщо у загальному огляді неможливо — збільшити камеру/відкрити зону, а не робити 16 px кнопки.
- **Завантаження.** Art/audio resources lazy load лише після core-ready, без runtime external dependencies.

### 5.3 Audio

User gesture на Start/Resume unlock/suspend/resume одного audio context; обробляти відмову autoplay, гра завжди функціонує без звуку.

- **SFX** короткі, locally bundled, compressed; максимум 6–8 одночасно, не створювати тисячі audio nodes/instances.
- **Пріоритет.** Ambient loop і voice barks не повинні перекривати критичні сигнали.
- **Pause/hidden** → suspend/mute і cancel активні loops, resume не програє backlog звуків; context interruption iOS — відновити після жесту.
- **Налаштування.** Незалежні гучності, mute persist; reduced sound не забирає візуальну інформацію.
- **Перевірка.** У тестах перевірити, що фоновий звук реально припинився, не тільки `isPaused=true`.

### 5.4 Offline / static hosting

Manifest + service worker precache core shell, fonts, initial sprites/audio, versioned assets; HTTPS або localhost для dev.

- **Перше завантаження.** First load requires network, status «Офлайн готово» тільки після перевіреного cache completion.
- **Offline reload** і новий/наявний save працюють без зовнішніх requests.
- **Оновлення.** Service worker не оновлює активну зміну насильно: new version pending, пропозиція після safe save у вечір/ніч, activate/reload, migrations, без змішаних build assets.
- **Cache.** Не чистити потрібний cache старої активної версії до безпечного переходу.
- **Помилки.** Виявити failure/partial download, показати зрозуміле повідомлення; відновлення після повернення мережі.
- **Поза scope.** Немає фонового синхронізування, background service logic, push notifications.
- **Хостинг.** Static host SPA path і asset base перевірити на фактичному origin.
- **Nightly.** У nightly offline cache tests і old-save update fixtures.
- **T21 build.** A small Vite plugin in the repo writes `sw.js` with the list of built files and a version from their content; no new dependency. Installing caches the whole list or fails and leaves the old version in charge. Navigation gets the cached `index.html`, listed files come from the cache first, and nothing else is touched. One previous version is kept in the cache, because another tab may still need its lazy chunk. Manifest and icons are our own and relative to the base; its name and short name are Ukrainian («Маленьке бістро», GDD §2). The list names `index.html` as `./`, because some hosts redirect the file name. An activated worker claims the open page, so a chunk asked for later comes from the cache. «Офлайн готово» is shown only when the worker in charge answers that every listed file is cached, fetching a missing one first; a failed download is retried on the next title visit, on `online` and by a button.
- **T21 update.** A new worker waits. The game offers it only on the title, in the evening and at night: the tap commits the save, activates the worker and reloads. No other moment reloads anything. A failed commit cancels the update. The browser looks for a new version on each page load; the evening and the night ask again. The title offers nothing while the game just left is still unwritten. A worker that takes over marks its cache and keeps only the last marked one before it, so a download never activated does not push out the version a tab still runs. T24 adds the migration fixtures.
- **T21 tests.** Playwright blocks service workers by default, so other specs always test the fresh build; the offline spec turns them on. It serves the production build over loopback HTTPS in WebKit for offline play and updates, with a temporary certificate from OpenSSL. Chromium rejects the self-signed worker script, so it uses the secure localhost context. Check the actual HTTPS origin once the owner picks a host.

## 6. Performance, energy & thermal: вимірювані вимоги

### 6.1 Бюджети (початкові targets, підлягають R0 калібруванню)

| Метрика | Target / acceptance |
|---|---|
| Normal render | 60 FPS cap, p50 frame interval ≤18 ms, p95 ≤25 ms у стандартному сценарії |
| Saver render | 30 FPS cap, p50 ≤35 ms, p95 ≤42 ms |
| Sustained FPS | 60 mode ≥55 rendered FPS середнє; saver ≥28; не використовувати лише середнє, перевіряти p95 |
| Jank | Поза loading/explicit transition: <1% frame intervals >50 ms; жодних регулярних >100 ms freezes |
| Input | p95 до першого видимого feedback ≤100 ms (не до завершення задачі) |
| Simulation | 10 Hz; p95 core step ≤3 ms на stress fixture; не пропускати accounting events |
| Startup | Cold load до Start-ready ≤5 s на контрольованому Wi-Fi; cached/offline ≤2.5 s, виміряти на обох телефонах |
| Initial payload | ≤5 MB transfer core + initial art; загальний offline cache MVP ≤15 MB; gzip/Brotli фактична transfer size |
| Canvas | 960×540 / 1280×720 candidate, cap; не native 3× DPR |
| Scene | 2 герої + ≤20 одночасних NPC у stress fixture; не додавати без нових тестів |
| Memory | Немає монотонного росту через 3 повторні 10-хв цикли; після 20 switch/pan/scene transitions кількість живих game instances/listeners/textures повертається до baseline |
| Save | Dirty snapshots ≤2 s інтервал; save write p95 ≤100 ms target (async); без довгих main-thread stalls при serialization |
| Hidden | 0 gameplay ticks, 0 active render frames після паузи, 0 game audio; не постійний polling, worker або offline catch-up |
| Thermal | Не більше помірного тепла; quantitative protocol §6.3, без OS warnings/throttling/dimming attributable to game |

16.7 ms — весь 60 FPS frame budget, не лише JavaScript [S13]. Це внутрішні targets, не універсальні стандарти.

- **Немає API.** Якщо пристрій не підтримує measurement API, позначити N/A та надати альтернативний evidence; не імітувати metrics.
- **Default mode** обрати за фізичними результатами. 60 FPS є бажаною ціллю, не абсолютною умовою якщо 30 FPS objectively smoother/colder й погоджений власником.
- **FPS і час.** Зменшення FPS не повинно змінювати ігровий час або робити ручні задачі повільнішими.
- **Pixel 120 Hz.** На Pixel 120 Hz cap 60/30; не припускати, що `fps.target` фактично обмежує render, перевірити лічильник.
- **Лічильник Phaser.** У 4.3.0 `fps.limit` справді пропускає step і render, але `game.loop.actualFps` рахує rAF callbacks. Фактичні кадри рахувати за подією `POST_RENDER`.
- **60 Hz і cap 60.** За симуляцією Phaser 4.3.0 із похибкою кадрів ±0.5–1 ms близько 1% запусків тримають ≈55.7 замість 60 кадрів/с, бо ліміт дорівнює частоті екрана. Запас до ліміту не додано: він робить інтервали нерівними в усіх запусках. Перевірити лічильником на iPhone.

### 6.2 Діагностика (dev-only / optional local debug)

Мінімальна dev панель: current mode/resolution, rendered frames vs rAF callbacks, p50/p95 frame interval, slow frames, simulation tick duration, input latency estimate, save latency, live objects/textures/active tasks, audio active count, phase/tick.

- **Вибірка.** Bounded sample window (напр. 600–1800 samples), не записувати весь день у memory.
- **Export.** Один export JSON із summary, commit/build, fixture, platform (без зовнішньої телеметрії).
- **Frame interval.** Вимір rendered frame interval, а не просто `requestAnimationFrame` count.
- **Input** metric від pointer до наступного видимого feedback; browser instrumentation лише proxy, фізичне відчуття/відео додатково.
- **Timed run.** У harness стартовий екран або `?run=<хвилини>` (≤60) записує підсумок за весь прогін і за кожну хвилину без raw frames; час із прихованою сторінкою не є кадром і не входить у тривалість, прогін позначається `interrupted`. Ручні сценарії — [Device_Testing.md](Device_Testing.md).
- **Normal build.** Dev overlay disabled у normal build; профілювання окремо від thermal run.
- **Memory** API різняться — під Chrome DevTools heap snapshots, у Safari Web Inspector доступні відповідні timelines [S14–S15]; object counters і repeated-cycle test незалежно від heap API.

**Авто-тюнінг тільки якщо потрібен:** спочатку ручний режим 60/30 + resolution profiles.

- **Saver.** Якщо 60 стабільно падає нижче target >10 s, можлива пропозиція перейти в Saver або auto downgrade з hysteresis; не міняти безперервно якість, не використовувати вигадану температуру з JS.
- **Bottleneck.** Спочатку виміряти bottleneck: GPU fill rate → знизити resolution/overdraw; CPU → profiling, зменшити allocations/update rate; input → hit test / UI; save → smaller snapshot.
- **Не починати з** workers, custom renderer, OffscreenCanvas або складного adaptive algorithm.

### 6.3 Реальні пристрої: thermal / battery protocol (обов'язковий)

Веббраузер не дає надійного кросплатформного доступу до температури корпусу, CPU/GPU thermal state або точного app-specific energy usage. **Не використовувати synthetic температуру, FPS як заміну температурі чи оцінку desktop browser як доказ мобільної енергоефективності.** Apple підтверджує, що графічно інтенсивні ігри можуть нагрівати iPhone [S16]. Потрібен ручний пристрій або підключений реальний hardware, який власник може надати агенту; інакше статус BLOCKED.

1. Середовище: 20–24°C ambient, без сонця, телефон без чохла, не заряджається, приблизно 50% brightness, auto-brightness off за можливості, battery saver OS off для baseline, однакові мережа/звук, рівень заряду 40–80%. Зафіксувати реальні умови, battery health (якщо доступно), OS/browser, mode, commit. Перед кожним тестом дати охолонути до близького baseline. Не тестувати в холодильнику, під зарядкою або штучно форсувати перегрів.
2. Control: 30 хв статичного екрана тієї ж гри/порожньої сторінки при тій самій яскравості, записати battery delta, температуру/відчуття. За відсутності точного вимірювача — позначити qualitative only; відтворювати умови. Контроль не є точним відніманням енергії, лише порівняння.
3. Candidate runs: R0 10 хв кожного профілю на обох phones, потім 30 хв обраного; R3/R6 30 хв стандартний gameplay (2 герої, зміни, жести, HUD, звук) і stress fixture (20 NPC або верхня реально підтримана кількість, та ж логіка). Без USB charging/DevTools screencasting під час thermal measurement; performance traces зібрати окремо. Не ганяти stress simulation у 10× speed як доказ нагрівання.
4. Запис на 0/5/10/20/30 хв: батарея %, температура поверхні в одному й тому самому місці задньої панелі (IR thermometer/contact sensor якщо є, з однаковим методом), ambient, суб'єктивно cool/slightly warm/warm/hot, screen dimming, stutter, OS warning. Android `adb` diagnostics можуть давати battery/thermal readings, якщо доступні; це не температура корпусу і USB може спотворювати результат. iPhone external measurement/manual assessment; не вигадувати внутрішню температуру.
5. Initial acceptance targets для стандартизованого 30-хв run: без OS thermal warning, раптового dimming або стійкого FPS degradation; комфортно тримати, не «hot»; з вимірювачем **Δ surface ≤6°C та surface ≤38°C** при ambient 20–24°C як консервативна проєктна ціль, не медична/офіційна норма; battery drop ≤5 percentage points/30 min як орієнтир, різниця до static control ≤3 pp. Батарея % груба, повторити спірний результат двічі. Якщо даних приладу немає — qualitative gate може пройти лише з явно позначеною відсутністю quantitative evidence і погодженням власника; не стверджувати «пристрій не гріється». Якщо перевищення — профілювати, зменшити render cap/resolution/effects, повторити. За OS warning або discomfort негайно зупинити тест.
6. Hidden test: 5 хв після згортання під час active day; повернутись, tick і логічний state незмінні, game audio відсутнє, frame count не збільшився (після завершення pause overlay), progress не наздоганяє wall time. Додатково 20 lock/foreground cycles без memory leak, unexpected audio чи stuck input.

Evidence template:

```text
Build/commit:             Device/OS/browser:
Mode/resolution:          Fixture/day/seed:
Ambient/brightness/charge/network:
Duration:                 FPS avg / p50 / p95 / >50ms:
Input p95:                Tick p95 / save p95:
Battery start/end:        Static-control battery delta:
Surface T0/T5/T10/T20/T30 (method):
Observed heat / dimming / warnings / stutter:
Lifecycle checks:         Evidence path (JSON/trace/photos):
Result PASS/FAIL/BLOCKED:  Changes / retest required:
```

## 7. Тестування: одразу з розробкою, без окремого QA-монстра

### 7.1 Test layers

| Layer | Tool | Коли / навіщо |
|---|---|---|
| Pure core | Vitest | Кожна зміна правил: ticks, inventory, economy, skills, state transitions, RNG |
| Integration | Vitest + IndexedDB test adapter/fake if needed | Save/restore, full-day, transactions, migrations; реальний браузерний IndexedDB додатково |
| E2E | Playwright Chromium + WebKit | Реальні pointer/tap flows, canvas coordinate hit, DOM, reload, offline, viewport, update |
| Device | Safari Web Inspector / Chrome DevTools, ручні сценарії | Hardware input, Safari toolbar/fullscreen, audio, lifecycle, actual FPS/thermal |
| Balance | Headless runner on core | Fixed seeds, 30/100 days, family vs staff, invariants; без renderer |

Playwright emulation задає viewport, UA, touch; WebKit build не є справжнім iOS Safari [S17–S18]. Не називати browser test «iPhone пройшов».

- **Реальні пристрої.** Реальний iPhone інспектувати з Mac через Web Inspector, Pixel через Chrome remote debugging [S14–S15].
- **Без доступу.** Якщо нема Mac/phone access, браузерні тести все одно виконувати, hardware gate лишається відкритий.
- **Device farm.** Не ставити Appium/device farm як обов'язкову залежність: ручний hardware run з evidence достатній, автоматизація якщо доступна й окупається.
- **Coverage.** Не робити відсоток coverage головним KPI; всі P0 paths мають tests, які справді перевіряють результат.

### 7.2 Commands / fixtures

Перший агент реалізує npm scripts: `dev`, `build`, `preview`, `typecheck`, `test` (non-watch), `test:e2e`, `validate:content`, `check` (typecheck + unit + content + build). `test:sim` після R2.

- **README.** Exact commands можуть змінюватись, README обов'язково оновити.
- **Без CI.** Під час роботи — лише тести зміненого коду; `npm run check` один раз наприкінці ходу. `npm run test:e2e` — один раз за хід планувальника, не для кожної задачі.
- **Production build.** Vite preview production build для E2E, не тільки dev/HMR.
- **Fixtures.** Test fixtures: empty start, first customer, simultaneous tasks, stockout, dirty plates, day-end, prior schema, corrupt primary, staff shift, construction day2/5, stress 20 NPC, late-game skill graph. Stable seeds і deterministic clock.
- **Harness build.** Окрема збірка `build:harness` (production-режим Vite плюс compile-time прапорець) містить test hooks, вибір профілю та dev панель; її використовують E2E і прогони на телефонах. Звичайна збірка цього коду не містить, її перевіряє smoke test.
- **Test-only controls** можуть завантажити fixture або step time; не використовувати їх для підміни користувацьких дій. У production не доступні debug mutations.
- **Artifacts.** Playwright traces/screenshots лише при failure або конкретній перевірці, bounded artifacts.
- **Canvas E2E.** Для canvas E2E tap за реальним transform на відому fixture point; не лише викликати `dispatch()` напряму.
- **Smoke.** Один smoke test має повністю провести guest cycle через UI.

### 7.3 Definition of Done (для кожного ticket)

- Реалізовано конкретні AC, немає stub/placeholder behavior замість функції (арт-placeholder дозволений лише де scope каже graybox).
- Новий тест відтворює проблему/перевіряє правило; відповідні тести фактично запущені, typecheck/build pass, немає нових console errors.
- Продакшн-like preview відкривається, input та інваріанти збережені. Для UI/gameplay — хоча б cross-browser smoke; для lifecycle/render/audio — physical test на milestone або раніше, якщо доступний.
- Зміни save schema мають migration/fixture; зміни контенту проходять validation. Performance regressions оцінені, нові залежності пояснені.
- У PR/summary: ticket ID, commands, PASS/FAIL/BLOCKED, evidence, відомі обмеження. Не заявляти тестування, яке не виконано. Якщо AC потребує hardware і його немає, task може мати code-complete, але gate не PASS.

## 8. Обов'язкова матриця приймання (QA IDs)

| QA ID | Сценарій | Очікування | Layer |
|---|---|---|---|
| Q01 | 6000/7200/12000/18000 ticks | 5/6/10/15 ігрових год; 10/12/20/30 real min | Unit |
| Q02 | Manual pause / hidden / blur / portrait / restored | Tick freeze; explicit resume, ніякого catch-up | Unit + E2E + device |
| Q03 | 20 rapid character switches під час руху/жесту | Один active, correct camera, не губиться progress, no duplicate tasks | E2E + device |
| Q04 | Pointercancel, system edge, multitouch, resize | Gesture safely ends, не виконує зайві дії, input restores | E2E + device |
| Q05 | Manual vs passive progress switch | Залишок часу коректний, ресурси один раз, tap fallback працює | Unit + E2E |
| Q06 | Два актори/worker на одну станцію | Reservation один власник, інший чекає/відхилено; release on cancel | Unit |
| Q07 | Повний guest/order flow | Seat, order, cook, serve, pay, dirty/returned dish; каса один раз | Integration + E2E |
| Q08 | Гість іде у waiting; stockout, sold-out board | Release resources; правильна причина, репутація, no phantom payment | Integration |
| Q09 | Подача на останньому тіку patience | Детермінований порядок; одна outcome | Unit |
| Q10 | Брудний посуд, нема тарілок, cancel tasks | Немає deadlock; clean+dirty+in-use reconciles | Integration + E2E |
| Q11 | Reload mid-walk, mid-gesture, heating, pending payment | Restore last committed state, no duplicate cash/XP/items | E2E + device |
| Q12 | Kill app immediately after save / between autosaves | Primary/backup valid; committed transactions retained, small rollback documented | Device + fault injection |
| Q13 | Quota failure, invalid primary, import old/corrupt | Clear error, retry/backup, migration, no silent reset | Integration + E2E |
| Q14 | Two tabs stale revision | No silent overwrite; prompt reload/export | E2E |
| Q15 | End day twice / reload transition | One report, one salary/XP/reputation event, cash reconciles | Unit + E2E |
| Q16 | Start next day twice / 5-day construction | Day count/expiry/remaining days once, 25% duration, completion one time | Unit + E2E |
| Q17 | Skill locked/insufficient SP/joint/unlock | Correct eligibility, costs, effects, no dead nodes; no XP farm | Unit + E2E |
| Q18 | Staff task priority, training, shift salary | Passive only, valid capability, no conflicts, correct wages | Integration |
| Q19 | Buy item, sell, stock expiry, COGS vs cash | Integer money, no negative resources, report arithmetic exact | Unit + integration |
| Q20 | Browser fullscreen rejected/rotate both directions | No stuck overlay, safe-area HUD visible, game usable without fullscreen | E2E + device |
| Q21 | Audio unlock denied / lock/unlock | Playable muted, no background audio, no piled-up cues | Device |
| Q22 | Offline reload after cache / offline during day | Continue/new game works after cached, no remote calls; clear first-load message | E2E + device |
| Q23 | SW update mid-day, offline update interrupted | No forced reload, safe version switch after save, correct migration | E2E |
| Q24 | 30-min normal + stress on both devices | §6 budgets, stable pacing, no thermal warning; actual evidence | Device |
| Q25 | 7-day first playtest | Clear controls/guest intent, buy upgrade, progression; notes, no blockers | Playtest |
| Q26 | 30/100-day seeded simulation | Inventory/finance/order/task invariants, two viable strategies, no unbounded history | Core simulation |
| Q27 | 20 scene/strategy transitions; hidden 5 min | No active render/audio/ticks, object counts bounded, no leak | E2E + device |
| Q28 | Full skill map / long text / small landscape viewport | Pan/zoom, readable panel, tap size, no overlap; no global scrolling during gesture | E2E + device |
| Q29 | Late game 15h shift / earlier close / emergency recovery | Correct staff coverage, no irreversible dead-end, report and rep accurate | Integration + playtest |
| Q30 | Recipe experimentation and invalid variant | Resources spent once, valid recipe saved, invalid not listed, no rep penalty | Unit + E2E |

Hardware checks Q02/Q03/Q04/Q11/Q12/Q20/Q21/Q22/Q24/Q27 repeat at R1/R3/R6 as applicable; Q24 initially graybox R0 and real content R3/R6. At least one actual run on each specified model, not generic iPhone/Pixel substitute without disclosure. Record differences.

## 9. Implementation backlog (ordered, executable tickets)

Legend: P0 foundational, P1 needed for release, P2 deferred content (none yet). These are task priorities, not the defect severities of Roadmap §11. Dependencies refer to ticket IDs, partial means scoped slice from earlier release. QA IDs reference §8. Each ticket inherits Definition of Done. Deliverable is actual working code + tests, not a second design proposal. Agents may split ticket into smaller changesets without changing scope. No task requires the entire game to be implemented in one shot.

### R0 / bootstrap

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T01 P0 | — | Repo, Vite/TS, minimal shell, npm scripts, Vitest/Playwright, static preview, docs | `npm ci`, check/build/test work; Chromium/WebKit launch; clean console; README commands |
| T02 P0 | T01 | Phaser 4.3 candidate scene; Canvas/WebGL profiles, 2D-only, same art fixture, input, HUD | Same fixture outputs functional in both modes or documented fail; no engine choice based on desktop FPS |
| T03 P0 | T02 | Render cap 30/60, size profiles, dev counters, local perf summary | Counts actual draws, not only rAF; compare normal/stress; Q24 evidence harness |
| T04 P0 | T03, T08(min), T09(min), T31 | Physical spike on both models; renderer decision | R0 protocol, recorded version/profile results, at least one viable candidate; blocked if hardware unavailable |

### R1 / playground

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T05 P0 | T01 | Minimal core, deterministic clock, pause reasons, command/results, seeded RNG | Q01/Q02 (unit); 100 ms steps, no wall-clock in pure core; replay same result |
| T06 P0 | T05 | IndexedDB primary+backup, revision, autosave, explicit restore; atomic critical transactions | Q11/Q12/Q13/Q14 partial; unit fault injection; reload restores active tick; no duplicate save writers |
| T07 P0 | T02,T05 | Isometric projection, anchors, depth order, movement graph, two actor states | Q06; tap selects visible target; stable path, no physics, cancel releases; render and logical positions agree |
| T08 P0 | T01 | Mobile shell, safe viewport, fullscreen fallback, landscape pause | Q20; both rotations, rejected promise, no clipped controls; actual hardware at R0/R1 |
| T09 P0 | T05,T08 | Lifecycle controller wiring, frame/audio stop hooks, resume latch | Q02/Q27; hidden/focus/pagehide/pageshow and long gap; no offline catch-up. Restore in T06, strategy transitions in T16 |
| T10 P0 | T07,T08,T09 | Hybrid camera, active character selection, compact HUD, offscreen alert | Q03; overview does not switch actor; one critical notice; camera hits correct after rapid switch |
| T11 P0 | T05,T07,T10 | Manual/passive task state, swipe/tap minigame, handoff, cancel | Q04/Q05/Q06; normalized progress persists; same resources, no stuck gesture |
| T12 P1 | T09,T11 | Basic cooking readiness/burn, audio unlock and short cues | Q11/Q21; heat timeline stored in ticks; audio muted on pause; no autoplay requirement |

### R2 / vertical slice

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T13 P0 | T05,T07 | Table/customer/order state machines; seeded spawn; two guest types | Q07/Q08/Q09; departure cleans reservations, clear order lifecycle |
| T14 P0 | T11,T12,T13 | Recipe steps, inventory reservations, station outputs, plates and serving | Q05/Q06/Q07/Q10; no phantom food; 3 recipes, correct dish/guest matching |
| T15 P0 | T13,T14,T06 | Cash ledger, FIFO batch cost, COGS/waste, payment, purchase, basic day costs | Q07/Q15/Q19; integer money; duplicate pay rejected; recoverable state |
| T16 P0 | T05,T13,T15 | Morning/service/closing/evening/night transitions; daily report; day counter | Q01/Q15/Q16(partial); full real-time Day 1, report once, next day explicit |
| T17 P1 | T13,T14,T15 | Menu/stock, shop basics, chalkboard/stop-list/availability | Q08/Q19; informed guest refusal no reputation hit; buy item persist |
| T18 P1 | T13,T15,T17 | Reputation dimensions/weights, actionable feedback, demand baseline | Q08/Q09/Q15; no rating on absent factors; bounded demand |
| T19 P1 | T16,T18 | Tutorial story, first guest, first upgrade, XP/SP initial | Q25 partial; first 1–2 min meaningful; narrative not blocking indefinitely |
| T20 P1 | T19 | Minimal skills graph + guest book, stable IDs, locked prereq display | Q17/Q28; F01, F03, D01, D03 work; D01 purchasable on the night of Day 1; no fake advertised unlock |
| T21 P1 | T08,T06 | Offline cache/manifest, initial safe update, loading state | Q22/Q23 partial; no runtime external fetch; production HTTPS fixture |

### R3 / MVP

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T22 P1 | T13–T20 | 6–8 recipes, 12–20 ingredients, 4–5 types, 10–15 items, the 13 nodes marked 0.0.2/0.1 in GDD §8, seven-day content, non-fatal recovery (loan, recovery menu, equipment sale) | Q17/Q25/Q26, Q29 partial; content validation, recipes playable, observation facts reflect events |
| T23 P1 | T15,T20,T22 | First passive worker (cleaner/dishwasher via D11), task capability, wage, hire/assign | Q18/Q19; worker frees manual time, daily report wages, no duplicated resource |
| T24 P0 | T06,T21 | Save hardening, export/import, migration fixtures, stale tab conflict, safe SW updates | Q11–Q14/Q22/Q23; all critical paths restored, no silent resets |
| T28 P1 | T10,T12,T22 | Art/audio pass, Liquid Glass-inspired controls, safe-area and accessibility polish, settings | Q20/Q21/Q24/Q28; original assets; input & visual hierarchy; no expensive effects |

### R4 / management

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T25 P1 | T14,T20,T22 | Mise en place, expiry on existing FIFO batches, recipe mastery, prep containers, reports | Q17/Q19/Q26; first waste opens perk, batch usage correct, cost not duplicated |
| T26 P1 | T16,T18,T20,T23,T25 | Guest management tools, early close, staff learning/priority, shifts up to 10 h, work budget | Q08/Q18, Q29 partial; work coverage, actual effect, no endless patience exploit |
| T27 P1 | T16,T17,T25 | Fixed-slot renovation and construction, 5 days/−25% | Q16/Q19/Q26; valid connected layout, clear cost/duration, single completion after reload |
| T36 P1 | T16,T17,T18 | District news, local events, weather, several suppliers, station breakdowns, demand forecast data (GDD §11) | Q08/Q19/Q26; at most one major negative event per day, 3-day cooldown, forecast before effect; no external APIs |
| T29 P1 | T20,T22,T25,T26,T27,T36 | Full seed graph except J01, hidden perks, joint node J02, respec safe checks; laboratory in R5 (T34) | Q17/Q28; 27 useful seed nodes, no orphan prereqs; two currencies, joint atomic costs; lab not advertised before implemented |

### R5–R6 / depth, release

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T34 P1 | T22,T25–T29,T33 | Content expansion, family lab, 15h shifts, original art/story, graph navigation | Q25/Q28–Q30; different restaurant builds, no new performance regression; split by feature |
| T35 P0 | T24,T28,T32,T33,T34 | Release candidate checks, physical thermal runs, migrations, offline/upgrade, README | Full Q matrix applicable; all P0/P1 pass, no unresolved hardware gate, explicit known limitations |

### Cross-cutting (R0 onward)

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T30 P0 | T01 | Test harness/fixtures, Playwright smoke | Runs on production-like preview; actual pointer actions; no fake PASS; continuous |
| T31 P0 | T02,T03 | Hardware test harness, device manual scripts, perf/thermal log template | §6 evidence; runnable on iPhone Safari and Pixel Chrome; no device available = BLOCKED |
| T32 P0 | T06,T09,T11,T30,T31 | Lifecycle/save stress suite | Q02–Q06/Q11–Q14/Q20/Q21/Q27; regression after each relevant change |
| T33 P1 | T15,T16,T18,T22,T30 | Headless 30/100-day simulations, strategy scenarios, data/invariant validation | Q19/Q26/Q29; deterministic seeds; summarize economy, no deadlock, no inflated XP |

Earliest start: T30 and T31 in R0, T32 in R1, T33 in R3. T28 starts in R3. All are repeated as content grows. T04 intentionally depends on partial mobile shell before full core. Avoid dependency cycles by implementing T08/T09 as thin shell hooks first; T09 full integration follows T05. T36 was added after T35; IDs are stable and never renumbered. T34 scope is not mandatory to finish all potential content: GDD defines feature minimum, no hard node-count release target. Additional R5 tickets should follow same schema, not bundle hundreds of changes. R7 is out-of-scope for these implementation tasks.

### Traceability: GDD → tickets → QA

| GDD | Topic | Tickets | QA |
|---|---|---|---|
| GD-01, §3 | Time and day cycle | T05, T09, T16, T26 | Q01, Q02, Q15, Q16 |
| GD-02, §4 | Space, camera, controls | T07, T08, T10 | Q03, Q04, Q06, Q20 |
| GD-03, §5 | Cooking, dishes, recipes | T11, T12, T14, T25, T34 | Q05, Q10, Q30 |
| GD-04, §6 | Guests, guest book | T13, T20, T22 | Q07, Q08, Q09 |
| GD-05, §7 | Communication, reputation, demand | T17, T18, T22, T26 | Q08, Q29 |
| GD-06, §8 | Heroes and skill tree | T19, T20, T22, T29 | Q17, Q28 |
| GD-07, §9 | Items and modifiers | T17, T22 | Q19 |
| GD-08, §9 | Staff | T23, T26 | Q18 |
| GD-09, §10 | Economy and reports | T15, T16, T25, T33 | Q15, Q19, Q26 |
| GD-10, §3 and §10 | Construction | T27 | Q16 |
| GD-11, §11 | Onboarding, events | T19, T22, T36 | Q25 |
| GD-12, §12 | UX, art, audio | T10, T12, T28 | Q20, Q21, Q28 |

## 10. Sample task brief for agents (copy into issue/PR)

```text
Ticket: T11 — manual/passive task handoff
Read: GDD §4–5; TR §3.3, §4, Q04/Q05/Q06/Q11.
Dependencies: T05/T07/T10.
Goal: player can switch from father cutting to daughter; father completes
      remainder at passive speed, same progress and reserved ingredient.
Out of scope: all other minigames, skill tree, shaders, new framework.
Tests: normal manual completion; switch at 50%; switch back; cancel gesture;
       duplicate tap; save/reload halfway; one resource reservation.
Acceptance: real swipe/tap and portrait switch in preview, no lost progress,
            relevant unit + Chromium/WebKit E2E green; physical evidence or
            explicitly BLOCKED for hardware checks.
Deliver: changeset, test commands/results, evidence, known limitations.
```

First coding agent: R0, meaning T01–T04 with the minimal slices of T08/T09, plus T30 and T31. Do not start writing all gameplay systems at once. The owner deferred phone tests and sound. Continue R1 in the order in `loop/PROGRESS.md` with a provisional renderer. Track physical checks under Needs owner and sound under Later. A completed implementation ticket does not certify the hardware gate. Read GDD first, use the already chosen rules, do not replace them with another generic restaurant game. Never manufacture tests/reports from a design document.

## 11. Sources / verification notes

Checked 25.12.2026. Official docs and primary sources below inform engineering decisions. Project thresholds, architecture and implementation tasks are our proposed requirements, not claims that these libraries or devices guarantee performance.

- S01 [Phaser 4.3.0 release](https://phaser.io/download/release/v4.3.0) — date/version, agent support. [Release announcement](https://www.phaser.io/news/2026/12/phaser-v4-3-0-arrakis-released) describes 2D-only build entry, changes and agent skills; do not adopt 3D.
- S02 [Phaser rendering concepts](https://phaser.io/tutorials/guides/rendering-concepts) — batching, renderer differences, filters; compare on-device.
- S03 [Phaser game configuration](https://www.phaser.io/oss/docs/phaser/concepts/game) — frame cap/config, game events, AUTO fallback behavior in v4.3. [Phaser 3.90](https://phaser.io/download/release/v3.90.0) is alternate.
- S04 [Phaser Scale Manager](https://phaser.io/oss/docs/phaser/concepts/scale-manager) — scaling, v4 resolution behavior, canvas sizing.
- S05 [MDN Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) — visibility, background throttling.
- S06 [MDN pagehide](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event) — mobile lifecycle event limitations and BFCache.
- S07 [MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) — frame callbacks, refresh rates, background behavior.
- S08 [MDN storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) — persistent storage request, eviction, quota.
- S09 [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/) — Safari storage/quota/eviction, persistence support; not proof that two app contexts share data.
- S10 [MDN Fullscreen guide](https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API/Guide) — user gesture/feature handling. [WebKit issue 328773](https://bugs.webkit.org/show_bug.cgi?id=328773) documents iPhone generic fullscreen limitation; runtime support check still required.
- S11 [MDN ScreenOrientation.lock](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock) — limited availability, fullscreen-related restrictions.
- S12 [WebKit Safari 17 features](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/) — manifest/Home Screen web apps.
- S13 [web.dev Rendering performance](https://web.dev/articles/rendering-performance) — 60 FPS frame budget, pixel pipeline.
- S14 [Apple Inspecting iOS and iPadOS](https://developer.apple.com/documentation/safari-developer-tools/inspecting-ios) — remote inspection on Mac and iOS device.
- S15 [Chrome DevTools remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging) — Android browser inspection; separate thermal runs from screencast/debug overhead.
- S16 [Apple device temperature guidance](https://support.apple.com/en-us/118431) — conditions, intensive gaming, warnings; our ΔT/battery targets are separate design criteria.
- S17 [Playwright browsers](https://playwright.dev/docs/browsers) — WebKit not branded Safari.
- S18 [Playwright emulation](https://playwright.dev/docs/emulation) — simulated viewport, touch and browser parameters.
- S19 [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action) and [W3C Pointer Events](https://www.w3.org/TR/pointerevents/) — gesture cancellation, touch policies.
- S20 [Apple HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials) — glass as controls/navigation layer; use low-cost approximation.

## 12. Final decision register / limitations

Confirmed product decisions: client only, mobile landscape, 2D iso, character switch, hybrid camera, manual faster / passive autonomous, staff passive only, minimal HUD, day/night cycle, save/reload, priority thermal/stability, no enterprise security or overengineering.

- **Engineering baseline.** Author-selected engineering baseline: Phaser 4.3 candidate vs 3.90 fallback; simple store, Dexie, fixed 10 Hz ticks, 2-second dirty snapshots, static HTTPS, optional PWA, first 960×540 candidate, release gate targets and device protocol.
- **Not tested yet**: there is no implementation or connected target phone in this document preparation task, so real FPS, battery, temperature, Safari behavior, game balance and user retention remain unverified.
- **Release blockers.** The roadmap intentionally treats those checks as blockers before release, not as facts already established.
- **Changes.** Update these requirements only with concrete evidence and a recorded rationale.
