# Progress

Tickets in build order. Details: `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9.
Planners add slices under a ticket, tagged `[simple]`, `[worker]` or `[hard]`. Builders tick slices; only planners tick tickets.

## R0 + R1: playground

- [x] T01 Repo, Vite, scripts, tests
- [x] T30 Test harness/fixtures
- [x] T02 Phaser 4.3 candidate scene
- [x] T03 Render cap 30/60
- [x] T31 Hardware test harness
- [x] T08 Mobile shell
- [x] T05 Minimal core
- [x] T09 Lifecycle controller wiring
- [x] T04 Physical spike on both models (owner checks pending)
- [x] T06 IndexedDB primary+backup
- [x] T07 Isometric projection
- [x] T10 Hybrid camera
- [x] T11 Manual/passive task state
- [x] T12 Basic cooking readiness/burn (sound postponed)
- [x] T32 Lifecycle/save stress suite

## R2: vertical slice

- [x] T13 Table/customer/order state machines
- [x] T14 Recipe steps
- [x] T15 Cash ledger, costs, payment
- [x] T16 Morning/service/closing/evening/night transitions
- [x] T17 Menu, stock, shop, chalkboard
- [x] T18 Reputation dimensions/weights (contract: TR §3.3 «T18 reputation»)
- [x] T19 Tutorial story (contract: TR §3.3 «T19 growth», «T19 story»)
- [x] T20 Minimal skills graph + guest book (contract: TR §3.3 «T20 skills»)
- [x] T21 Offline cache/manifest (contract: TR §5.4 «T21»)

## R3: 0.1

- [x] T22 0.1 content: recipes, guests, items, 13 nodes, seven days (Q25 by the owner pending, Q26 with T33)
- [x] T23 First passive worker (cleaner/dishwasher via D11)
- [x] T24 Save hardening (contract: TR §4.2 «T24 copy and import»)
- [x] T37 Comic story screens, starting money, light explanations
- [x] T28 Art and controls (sound postponed, phone checks pending)
- [x] T33 Headless 30/100-day simulations

## R4: 0.2

- [ ] T25 Mise en place (contracts: TR §3.3 «T25 expiry», «T25 mastery», «T25 prep»)
  - [ ] [worker] Let bought food expire (TR §3.3 «T25 expiry»), from the core to the screen. Files: src/content/ingredients.ts, src/core/stock.ts, day.ts, story.ts, src/platform/snapshot.ts, src/ui/StockTab.tsx, DayReport.tsx. «Запаси» shows until which day each batch is good and warns about what will be thrown away by morning; the report names expired waste as its own cause, and a light card explains it the first time. Teach the bots in tests/unit/simulation.ts to buy for the shelf life, and keep their own books exact. Done when unit tests prove one write-off across a repeated START_NEXT_DAY and a reload, a night whose stock all expires is offered the loan, and the 30 and 100-day runs reconcile; update the table in GDD §15.
  - [ ] [worker] Add recipe mastery (TR §3.3 «T25 mastery») and the Italian cookbook (GDD §9: 650 ₴, F05): four new dishes, at least two of them beginning at the board, at most four new ingredients with a shelf life, priced so that office guests, couples and gourmets want them. Replace the special case of `pancakes` by a book field on the dish. «Меню» shows each dish's stage, its bonus and the servings to the next one, and the evening names a dish that moved up. Add the dishes to GDD §5 and pictures to the scene. Done when unit tests cover the stage borders in `Q`, buying and selling both books, and a reload, `validate:content` passes, and one browser test buys the book and serves a new dish.
  - [ ] [worker] Build prepared portions in the core (TR §3.3 «T25 prep»): the prep command and task, the containers (600 ₴, F07), F07 on the skill map with its first write-off condition, coverage, reservations, expiry and closing. Files: src/core/recipes.ts, tasks.ts, orders.ts, heat.ts, stock.ts, src/content/skills.ts, items.ts, src/platform/snapshot.ts. Also give a hint when a hero holds food nobody waits for and the pass is full: today only «Викинути» frees them and nothing says so. Done when unit tests prove that ingredients are paid once through cancel, reload and expiry, the oldest prep goes first, tickets and new orders count preps, and a bot that preps every morning survives 30 days with exact books.
  - [ ] [worker] Put prepared portions on screen (TR §3.3 «T25 prep»): the choice of dish and count at the board, with what it costs and how long it takes; the containers in the kitchen with the dish and portions left, told apart without colour; their last day at night and in the morning; tickets that say a portion is ready to cook; a light card for the first write-off, F07 and the containers. Files: src/ui, src/app/session.ts, src/scene/BistroScene.ts. Done when one browser test at 667×320 preps in the morning, serves two orders from the container without the board, reloads in between and sees the rest expire in the report.
  - [ ] [worker] (free) Add «Останні дні» to the evening report: the kept days (`history`, at most 30) as a small inline SVG chart of revenue and result, with a switch between 7 and 30 days, and under it the totals, the average check, guests lost by reason, waste by cause, missing dishes and the best sellers of that period. It opens by a tap and never hides «До ночі». Files: a new src/ui/HistoryReport.tsx with its own CSS, a pure summary in a new src/core/history.ts, one line each in DayReport.tsx and session.ts. No change to the saved state. Done when unit tests check the sums against the day records, losses below zero and a single day, and a browser test opens it at 667×320.
- [ ] T26 Guest management tools
- [ ] T27 Fixed-slot renovation and construction (contract: TR §3.3 «T27 rooms»)
  - [ ] [worker] (free) Describe the first building project as data: the larger hall with four more tables (GDD §3: 3500 ₴, 5 open days, −25% of the shift, +80 ₴ a day afterwards), in a new src/content/projects.ts, and a pure `layoutWith(projects)` that adds its tables, seats, queue places and floor to the start layout. Follow TR §3.3 «T27 rooms». Do not wire it into the game and do not touch layout.ts. Extend scripts/validate-content.ts to check every combination of projects. Done when unit tests prove that no old cell or entry moved, guests reach every seat, the desk and the dish return, Міра reaches every table inside the hall, and a blocked variant is refused.
- [ ] T36 District events, weather, suppliers, breakdowns (contract: TR §3.3 «T36 district rules»)
  - [ ] [worker] (free) Write the district's weather and news as content and pure rules: a new src/content/district.ts with at least four kinds of weather and ten events (fair, football night, roadworks, school holidays, a critic and so on; GDD §11), each with a Ukrainian headline, a forecast line and typed effects on demand by hour and guest type, and a new src/core/district.ts with `districtOf(seed, day)`. Do not wire it into demand yet. Done when unit tests over many seeds and 200 days prove determinism, the cooldown and the Day 8 start, bounded effects and that every event does occur, and content validation covers the texts and ranges.
  - [ ] [worker] (free) Write the rules of suppliers and breakdowns as content and pure functions, in new files src/content/suppliers.ts, src/core/suppliers.ts and src/core/breakdowns.ts. Three suppliers with real trade-offs (the market at today's prices; a wholesaler, cheaper, with a minimum order and one day's delay; a farmer, dearer but fresher, only some goods) and a quote for a basket: price, delivery day, last good day, reason for refusal, on top of D07. Breakdowns pick a station, a day, a repair cost and what still works, and never leave the kitchen without a way to cook. Do not wire them in. Done when unit tests cover whole kopiykas, the minimum, the delay and 200 days on many seeds under TR §3.3 «T36 district rules».
- [ ] T29 Full seed graph except J01

## R5 + R6: depth and release

- [ ] T34 Content expansion, family lab, 15h shifts
- [ ] T35 Release candidate checks

## Owner decisions

Planners keep this section and apply it to every slice they write.

- 2026-12-25: one hero must not be able to do everything; the split between Лев (kitchen) and Міра (hall) is the point of the game. GDD §2 LOCK. New content, skills, items and staff keep both heroes needed.
- 2026-12-25: everything the player sees is in Ukrainian, with no English names or IDs.
- 2026-12-25: the game is still very raw. Go for playable depth and content first; the owner will discuss the interface and looks later, so do not spend slices on polishing them before T28.
- 2026-12-25: no support for old saves before 0.1 is released (TR §4.2). A change of the saved state only raises `SCHEMA_VERSION`.
- 2026-12-25: the story is told with comic screens, which also explain the starting money, and new mechanics get light explanations (T37).
- 2026-12-25: larger slices and shorter documents, to move faster.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- R3 is built; what is left of 0.1 is the owner's: phone checks, hosting and sound. 0.1 is not released, so old saves are still refused (TR §4.2).
- R4 has begun with T25. Slices marked `(free)` in T27 and T36 are rules and data only; their tickets wire them in later.
- Balance: Тарас halves losses for a slow player but never earns back the 120 ₴ wage (GDD §15). Two tables cap the demand, so tune hiring after T26 (longer shifts) and T27 (more tables), not before.
- A second tap on «Перейти до ранку» must not land on «Відкрити»: keep the button's right margin in main.css (`day.spec.ts` guards it).
- WebGL remains provisional.
