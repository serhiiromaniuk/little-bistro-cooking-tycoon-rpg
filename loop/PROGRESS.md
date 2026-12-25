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
  - [ ] [worker] Give workers experience and Міра D12 «Передай далі» (TR §3.3 «T26 staff», «Experience»): XP and level per worker in the saved state, faster passive work up to 1.5×, shown on the card in «Персонал»; with D12 a list there orders each worker's own jobs, and `takeJob` in src/core/staff.ts follows it, the assistant's cutting and the waiter's delivery included. Files: src/core/staff.ts, content/skills.ts and staff.ts, snapshot, StaffTab. Done when: unit tests cover speed, its cap, order of jobs and reload (Q18), and one browser test hires the waiter and the assistant, reorders a job and sees both work.
  - [ ] [worker] (free) Make the Italian book and the containers worth buying (GDD end, «T26, книга й контейнери»): both lose money to waste over 30 days. Find why in tests/unit/simulation.ts first: a bot that buys for all dishes evenly and cuts what nobody orders is a bot fault, else tune dish prices, shelf life or guests' tastes in src/content. No change of saved state. Done when: simulation.test.ts requires a payback day within 30 days for both on seeds 1 and 2 instead of allowing null, the family and hiring runs stay profitable, and the GDD note has the new numbers.
- [ ] T27 Fixed-slot renovation and construction (contract: TR §3.3 «T27 rooms», «T27 works»)
  - [ ] [worker] Build the larger hall in the core (TR §3.3 «T27 works»): saved works and finished projects, `START_PROJECT` at night, the shorter shift, progress, completion and upkeep. Everything that reads `startLayout` for tables, seats, queue, zones or routes asks the layout of the state (`layoutWith`) instead: guests, orders, movement, paths, state, snapshot, `stationIds` of table operations, table count in demand. Done when: unit tests start and finish a project over five closings with reloads at each step, count a day once (Q16), refuse a second or unpaid project, and serve a guest at table-6; a 30-day simulation with the hall keeps every invariant.
  - [ ] [worker] Put the building on screen: a night section «Будівництво» that says price, days, shorter shifts and later upkeep before buying and the progress after; the room, camera framing, tables, signs and tap areas of the finished hall in src/scene (atlas, camera, BistroScene), and a sign of works meanwhile; a short explanation card. Done when: a browser test starts the works, closes the fifth day and serves a guest at a new table in the larger hall, and at 667×320 focus and overview show the whole room with no control covering a table.
- [ ] T36 District events, weather, suppliers, breakdowns (contract: TR §3.3 «T36 district rules»)
  - [ ] [worker] Bring the district into the game: from Day 8 `planDay` takes `forecastFor` and `drawArrivals` for `districtOf(seed, day)` (seed them from `dayStream`; Day 1 stays scripted), and `demandPlan` in ShiftTab uses the same forecast. Show «Районний вісник» in the evening report and at night with tomorrow's weather, news and what they change, and today's headline in the morning. Done when: unit tests show arrivals following a rainy and a fair day, nothing changed before Day 8 but the draw, and a replay after reload; the 30- and 100-day simulations pass; one browser test reads tomorrow's forecast and the same headline next morning.
  - [ ] [worker] Let the player choose a supplier in «Запаси» (TR «Suppliers»; `quoteFor` in src/core/suppliers.ts): `BUY_STOCK` takes the supplier, orders on their way are saved and arrive once at the start of their day, before expiry is judged; the screen compares price, freshness and arrival day, says what is missing for the minimum order and lists what is on its way. Done when: unit tests cover each refusal, D07, a late delivery across reloads and money that adds up (Q19), and one browser test orders from «Оптова база» and finds the goods two mornings later.
  - [ ] [worker] Bring breakdowns into play (TR «Breakdowns»; `breakdownOf`): `out` refuses the station with the reason and the stand-in, `slow` lengthens its work for heroes and staff by `SLOW_PERCENT`, `REPAIR` pays once and ends it at once, only the repair is saved. Warn the evening before beside the district news; mark the broken station in the scene and offer the repair in service and in the morning. Done when: unit tests cover both modes for Лев, the cook and the assistant, repair during work and reload, no dish left uncookable, and one browser test repairs a station.
- [ ] T29 Full seed graph except J01 (contracts: TR §3.3 «T29 substitutes», «T29 respec»)
  - [ ] [worker] (free) Describe D09 «А якщо прикрутити ось це?» and D10 «Це не баг, це особливість» (GDD §8) as data and pure functions in new files src/content/modifications.ts and src/core/modifications.ts, not wired in: 4 to 6 modifications, one per station at a time, each with a price, a gain and a cost the player feels, in the GDD §9 limits of 0.5 to 2.0; for D10 what a temporary fix of a `Fault` costs and how long it holds. Done when: validate:content checks IDs, stations and limits, and unit tests show a station's work time and heat window with and without each. Add the rules in two sentences to TR §3.3.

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

- T26 stays open only for workers' experience and D12; the contracts move to Built_Contracts.md when it is ticked.
- `forecastFor`, `drawArrivals`, `quoteFor`, `breakdownOf`, `respecQuote` and `recipeFor` are finished and tested, but nothing in the game calls them yet.
- The rest of T29 comes after T36: F06 and F08, D08 (shows the forecast), D09 and D10, J02, giving skills back on screen, the auto stop-list item (D12) and hidden perks.
- What a worker holds or walks to must survive a save beside a hero at the same table: `oneOwnerEach` in snapshot.ts.
- Run the browser suite with at most 6 workers here; with 10 the machine is overloaded and WebKit times out.
