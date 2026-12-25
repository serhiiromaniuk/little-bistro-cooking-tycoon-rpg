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

- [x] T25 Mise en place, expiry, mastery, containers, reports
- [ ] T26 Guest management tools (contracts: TR §3.3 «T26 shifts», «T26 staff»)
  - [ ] [worker] Add D05 «Дайте мені п'ять хвилин» from the core to the screen (TR §3.3 «T26 shifts»): the node on the map after D04, two commands in service for «Повна посадка» on and off and «Зачинити раніше», opened from the clock in the HUD with their price said before the choice, a sign at the door while seating is stopped, the reliability review and its line in the evening report, a light card. Files: src/core/day.ts, guests.ts, reviews.ts, commands.ts, src/app/session.ts, src/ui. Done when: unit tests show turned-away guests leave no review, an early close gives exactly one review also after a reload, accepted orders can still be finished, and one browser test closes early by taps at 667×320.
  - [ ] [worker] Let the player choose the length of the day (TR §3.3 «T26 shifts»): `shiftHours` at night with what it brings and costs, `serviceTicks(state)` everywhere instead of the day number, Лев's budget with what is left of it on his portrait, his break, F11, F12 (its 500 ₴ and three breaks as an unlock, both shown on the map) and F13, the refused shifts, light cards. Done when: unit tests cover 4, 6, 8 and 10 h (Q01), the evening wave of demand, a budget that ends mid-dish, a break across a reload and once a shift, a shift that falls back; a 6-hour game plays exactly as before; a browser test sets 8 h and sees 17:00 on the clock.
  - [ ] [worker] Hire a cook (TR §3.3 «T26 staff», first two points): F09 (one more kitchen job lined up behind Лев's task, the way D11 does it for Міра) and F10 on the map, the cook in content, core, snapshot, scene and «Персонал», the dishes he knows, teaching one at night, longer shifts opened by him. Files: src/core/staff.ts, orders.ts, recipes.ts, heat.ts, wares.ts, src/platform/snapshot.ts. Done when: unit tests show one order never cooked twice by him and Лев, no lost or doubled food, ware or ingredient through a whole day and a reload at every step, no dish he does not know, one wage, teaching finished once; a browser test hires him and sees his dish on the pass.
  - [ ] [worker] Hire a waiter and a kitchen assistant (TR §3.3 «T26 staff»): their jobs, wages, looks and errands over their heads, and at night the dish and count the assistant keeps cut. Match the waiter's orders to the rules Міра has (board, stock, budget, no greeting). Done when: unit tests cover Міра and the waiter going for one guest or one dish, a guest who leaves while he carries the food, stock an order waits on, a full container and a reload mid-errand; a 30-day headless run with all four workers keeps every invariant and prints its wages and result.
  - [ ] [worker] (free) Measure what the bots do not use yet: give tests/unit/simulation.ts strategies that buy the Italian book and that buy the containers, and compare them with the family run over 30 days on two seeds: payback day, waste, orders lost. If the book or the containers never pay back in 30 days, tune their price or the dishes' prices in src/content, and update the table in GDD §15. Done when: the runs keep all invariants, are part of simulation.test.ts without making it more than half as slow again, and GDD §15 has the numbers.
- [ ] T27 Fixed-slot renovation and construction (contract: TR §3.3 «T27 rooms»)
- [ ] T36 District events, weather, suppliers, breakdowns (contract: TR §3.3 «T36 district rules»)
  - [ ] [worker] (free) Write the demand forecast as a pure function in a new src/core/forecast.ts: `forecastFor` takes reputation, menu size, tables, service ticks and a `District`, and returns the expected guests by hour and by type, using `flow` and `demandPercent`, with the shares of the types moved by the district and the cap of the tables kept. Give it also the seeded draw of a day's arrivals (tick and type) from the same numbers, so that the forecast and the day cannot disagree; nothing calls it yet. Done when: tests show that a quiet day gives today's `demandOffsets` totals, that each event moves the hours and types it names, and that the mean of 200 seeded days is within 5% of the forecast.
- [ ] T29 Full seed graph except J01
  - [ ] [worker] (free) Write the rules of giving skills back (GDD §8 «Перерозподіл»; 0.2) in a new src/core/respec.ts, pure and not wired in: `respecQuote(state, id)` returns the price (200 ₴ a node, TUNE), the SP returned to its owner and everything that needs the node first: nodes that follow from it, owned items and hired workers that require it. A node with anything in its way is refused with the list. Done when: tests go over every node of the graph and show that no allowed return leaves an orphan node, item or worker, and that returning all nodes in some order gives back every SP.
  - [ ] [worker] (free) Describe F06 «З нічого — вечеря» (GDD §8) as data and pure functions in new files src/content/substitutes.ts and src/core/substitutes.ts: sensible swaps between the ingredients there are (butter and oil, cream and milk, mozzarella and cheese and so on), each with the points of quality it costs and a short Ukrainian note, and `recipeFor(dish, batches)`, which returns the ingredients to take, the swaps made and the loss, or null; the real ingredient always goes first and no unit is counted twice. Not wired in. Done when: validate:content checks the refs and tests cover a dish with two swaps, the last shared unit and a dish nothing can save.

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

- T25 is reviewed and ticked. T26 comes first; after its four slices it still needs D12: experience and priorities of workers, the mentor's XP and the auto stop-list (1800 ₴), so the ticket stays open until then.
- T27 is data only (`projects`, `layoutWith`; the hall grows to 12×11). Wiring must replace `startLayout` in state, guests, orders, movement's `paths`, snapshot (`maxPathLength`, seats), camera and the scene, and put the −25% into `serviceTicks(state)` from T26.
- T36 is rules only: `districtOf`, `demandPercent`, `quoteFor` and `breakdownOf` are called by nothing. Wiring needs the delayed delivery and the repair saved, `SLOW_PERCENT` applied, `readBatches` to accept the farmer's longer dates, and equipment bought after the forecast not to change the breakdown.
- Slices marked `(free)` in T36 and T29 are rules and data only; their tickets wire them in later. Skills left for T36: D08, D10; for T29: F06, F08, D09, J02 and giving skills back.
- Тарас never earns back his 120 ₴ while two tables cap the demand: tune hiring after T27. Supplier and repair prices are unmeasured too.
- What is left of 0.1 is the owner's: phone checks, hosting and sound. Until 0.1 is released old saves are refused (TR §4.2).
- A second tap on «Перейти до ранку» must not land on «Відкрити»: keep the button's right margin in main.css (`day.spec.ts` guards it). WebGL remains provisional.
