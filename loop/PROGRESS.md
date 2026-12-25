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

- [ ] T22 0.1 content: recipes, guests, items, 13 nodes, seven days (TR §3.3 «T22 recipes», GDD §§5–11)
  - [x] [worker] Protect the ingredients of a started dish, including after refusal or a change of ticket priority.
  - [x] [simple] Add the nine purchasable ingredients and costs of TR §3.3 «T22 recipes», keeping the six Day 1 stock batches and menu.
  - [x] [worker] Let Лев make the salad for Day 2.
  - [x] [worker] Award Лев 25 XP when the next day’s timed recipe unlocks at night, including salad.
  - [x] [worker] Serve pasta, soup and a hot sandwich on Days 3–5 in order, with GDD §5 timings and prices.
  - [x] [worker] Give students and grandmothers the GDD §6 meal lengths, preserving the table and patience until the meal ends and allowing reload near its end.
  - [x] [worker] Bring the office guest, couple and gourmet into the room from Day 2.
  - [x] [worker] Let the player set prices at night from 80% to 150% of the recommendation, in whole ₴, with cost and margin alongside.
  - [x] [worker] Make F02 and F04 useful.
  - [x] [worker] Open the breakfast book with F05 and let Лев mix and fry pancakes.
  - [x] [worker] Put the plant, lamp, record player and professional knife in the shop.
  - [x] [worker] Prepare independent core pan slots
  - [x] [worker] Finish the second burner for 800 ₴.
  - [x] [worker] Let F14 unlock the dishwasher for 2400 ₴.
  - [x] [worker] Add D02 to the book.
  - [x] [worker] Keep D02 useful across long games.
  - [x] [worker] Give Міра D04 after D03.
  - [x] [worker] Add D06 to Міра’s map and show the day's spending and estimated additional sales to cover equipment on the night screen.
  - [x] [worker] Let D07 discount qualifying stock lines after D06.
  - [x] [worker] Give Міра D11 after D03.
  - [x] [worker] Sell the electronic queue for 1200 ₴ after D11.
  - [x] [worker] Let the player sell optional equipment at night for half price and see the proceeds.
  - [x] [worker] Offer the 400 ₴ night loan when cash is below 200 ₴ and stock covers fewer than six portions.
  - [x] [worker] Offer the emergency menu when the loan condition holds but borrowing is unavailable.
  - [ ] [worker] Drop support for old saves, as the owner decided (TR §4.2 «Old saves»): `readSnapshot` accepts only `SCHEMA_VERSION` and answers `unsupported-version` to anything older; remove every `schemaVersion` branch, the upgrade helpers, `tests/fixtures/save-v*.json` and the tests of migrations. Keep the validation of the current state, backup, conflicts, export and import. The title says in plain Ukrainian that the save is from an older version and offers a new game. Files: src/platform/{snapshot,save}.ts, src/ui/StartButtons.tsx, tests/fixtures/, tests/unit/{snapshot,save}.test.ts, browser specs that load an old save. Done when: unit tests refuse an older version in the slot and on import without overwriting it, still refuse damaged current saves, and `schemaVersion <` appears nowhere in `src/`.
  - [ ] [worker] Finish the seven-day story with short Ukrainian scenes and choices for Days 2–6 from GDD §11. Use actual events for shortages, dirty wares and the first write-off. Files: src/content/story.ts, src/core/{story,day,ledger}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{DayReport,NightScreen}.tsx, tests/unit/{story,day,snapshot}.test.ts. Done when: tests play a quiet and a busy week, show each scene once across reloads, explain actual losses and offer a useful next step even when the problem never happened. In the same turn also: Show a Day 7 report from the seven shifts with investment choices and a path to Day 8. Files: src/core/day.ts, src/app/session.ts, src/ui/{DayReport,NightScreen}.tsx, scripts/validate-content.ts, tests/unit/{day,story,stress}.test.ts, tests/e2e/skills.spec.ts. Done when: a seeded seven-day run buys an upgrade, serves orders with both heroes, reconciles the week's figures and continues without a dead end. Both browsers see the report after reload and reach Day 8. Validate the 13 working nodes, 10 items and recipe references. Record the physical Q25 playthrough under Needs owner.
- [ ] T23 First passive worker (cleaner/dishwasher via D11)
- [ ] T24 Save hardening
- [ ] T28 Art/audio pass
- [ ] T33 Headless 30/100-day simulations

## R4: 0.2

- [ ] T25 Mise en place
- [ ] T26 Guest management tools
- [ ] T27 Fixed-slot renovation and construction
- [ ] T36 District events, weather, suppliers, breakdowns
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
- 2026-12-25: larger slices and shorter documents, to move faster.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- T22 stays open. Do the remaining slice.
- Loan and aid: `takeLoan`/`takeSupplies` in `core/day.ts`. Free batches carry `emergency: true`, sit first in `batches` and leave in `closeBooks`; schema 36.
- The evening report's «Минула ніч» is last night's money (`lastNight`, from `history`).
- D11 queue: `queueTask`/`startQueued` in `core/tasks.ts`. Electronic queue: `takeSeatedOrders` in `core/orders.ts`.
- Cash may have kopiykas: show money with `money()` from `ui/NightScreen.tsx`, never a bare `/ 100`.
- Sound and phone checks remain postponed. WebGL is provisional.
