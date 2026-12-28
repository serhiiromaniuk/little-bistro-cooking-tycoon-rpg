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
- [x] T18 Reputation dimensions/weights (contract: Built_Contracts.md «T18 reputation»)
- [x] T19 Tutorial story (contract: Built_Contracts.md «T19 growth», «T19 story»)
- [x] T20 Minimal skills graph + guest book (contract: Built_Contracts.md «T20 skills»)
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
- [x] T26 Guest management tools, shifts, staff learning and priorities
- [x] T27 Fixed-slot renovation and construction
- [x] T36 District events, weather, suppliers, breakdowns
- [x] T29 Full seed graph except J01, hidden perks, joint node J02, respec

## R5 + R6: depth and release

- [x] T34 Content expansion, family lab, 15h shifts
- [x] T35 Release candidate checks

## Repo in English

- [x] T38 Everything in the repo in English except texts the player sees (TR §9)

## Playtest 1

Design and reasons: `docs/Playtest1.md`; "(a) N" in a slice means its section (a) N.

- [x] T39 A short day for testing
- [x] T40 The rating drives the guests (GDD §§6, 7, 10)
- [x] T41 Clear cooking (GDD §§4, 5, 12)
- [x] T42 A day that shows its results (GDD §§7, 12)
- [x] T43 Sections open as they are learned and can be viewed by day (GDD §12)
- [x] T44 Prototype: set one dish aside

## Release: look, interface, sound

Design and limits: `docs/Release_Look_UI_Sound.md` ("RL"). Keep the order of the tickets.

Since playtest 2 ([Playtest2.md](../docs/Playtest2.md)) T54–T62 come first: 100 main turns, 312 to 412. T48 (rest), T50–T53 follow, to 452 (`loop/PLAN.md`). The number after a ticket is its share of turns.

- [x] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 6 turns
- [x] T46 Everything the player sees is drawn (RL (a) «Coverage»), 18 turns including food and two for comics
- [x] T47 Guests who differ (RL (b)), 4 turns
- [x] T54 Rules, grey layout, standing (`docs/Playtest2.md` §2, §5), 9 turns
- [x] T55 Ware is carried (`docs/Playtest2.md` §4), 8 turns
- [ ] T56 Tea, eggs and toast, step by step (§3), 9 turns
  - [ ] [worker] Fix two blockers. (1) A saved `queued` job without a task is refused as `corrupt` and the game stays paused until reload (Mira walks to warn a guest, waiter Sofiia serves the guest first): call `startQueued` again after `advanceStaff` in `src/core/clock.ts`, also cover `WALK` after `CANCEL_WALK`. (2) A spent Lev may not unload and stack (`src/core/tasks.ts` sink job), so clean plates stay in the dishwasher or drainer until closing: refuse only washing; tap and hint follow. Done when: unit tests reproduce both through `readSnapshot` and a spent-Lev shift without Olia.
  - [ ] [worker] Fix: Lev takes plates from the rack while Taras holds the sink and both stall (refuse with `target-reserved`); a spent Lev washes the whole pile (finish the piece, then stack); a finished dishwasher batch blocks sale and refit at night. Make `tests/unit/standing.test.ts` send `PICKUP` and use the dishwasher. One kettle: the kettle Lev carries and boils is the one in the tea corner. Plating button must not say «збирати»; the place is «Продукти» everywhere, not «комора». Done when: unit tests cover the three bugs and the texts.
  - [ ] [worker] Play day 1 as a person would and fix what hurts most. Play by taps at 844×390 and 667×320, reacting in 1–2 s and letting work run alone; count taps, waits and wrong taps per order, and name the three worst delays or mistakes in the commit. Fix those three and play again. Files: what the findings need; `tests/e2e/first-day.spec.ts` has the player to start from. Bigger rework of signs, tickets and cards stays in T59. Done when: a unit bot with a 2 s reaction serves all 8 guests of day 1 on several seeds, `first-day.spec` passes, and the handoff has taps per order before and after at both sizes.
- [ ] T57 All other recipes, 8 turns (Playtest2 §3 «Full chains» and rule 7)
  - [ ] [worker] Salad, tomato pasta and soup in the room (days 2–4). The core already runs them; check what the player sees and reads: tray, cut food on the board, pot on the burner, burnt, plate or deep plate, on the shelf, pass and table; ticket step, portrait, lesson cards and the words over each work («нарізати», «викласти», soup is ladled). Improve pictures in `art/food.py` that do not read at game size (final art is T60). Files: `BistroScene.ts`, `orders.ts`, `story.ts`, `TaskPanel.tsx`, `art/food.py`. Done when: `one-food.spec.ts` follows the three dishes by sprites through every step, sharing its helper with eggs and tea, and the screenshots were looked at beside `style-target.jpg`.
  - [ ] [worker] The same for hot sandwich, pancakes, caprese, bruschetta, mushroom pasta and pizza. Sandwich and bruschetta go board → counter → burner, pancakes and pizza straight to the counter for whisking or dough. Each stage must be told apart from its neighbours; two dishes may share a stand-in only where the food really looks the same. Done when: `one-food.spec.ts` follows a sandwich and a pizza in the browser, a unit test finds a picture, ticket words and next place for every step of all 12 dishes, and a contact sheet of all stages was looked at.
  - [ ] [worker] Prepared portions and substitutes. Containers stand on the shelf and show what is in them. Since T56 the prep chooser opens only in the morning: let an empty-handed tap on the board open it in service too when no order waits to be collected, else keep «Спершу візьми продукти». A substitute (F06) is fetched from the place where it lies, and the ticket names it. A tray may hold the shelf while an order waits for a portion: say so. Files: `session.ts walkTo`, `recipes.ts`, `PrepPanel`, `BistroScene.ts`. Done when: `prep.spec.ts` prepares in the morning and in a quiet service, and unit tests keep costs, FIFO, expiry and the six places through cancel, shelf and reload.
  - [ ] [worker] Lab dishes, book and night screens. Variants follow the base chain with their own products and pictures; the critic and the regular still get their dish. Recipe cards and the lab list the new steps in player words, starting with «Продукти» or the tea corner; menu, basket for 4 portions, report and family book count toast with butter (24 ₴). Files: `MenuTab.tsx`, `LabTab.tsx`, `ShopTab.tsx`, `lab.ts`, `newRecipes.ts`. Done when: unit tests cover a variant for the critic and the regular, and `lab.spec.ts` and `recipes.spec.ts` pass with the night screens looked at at both phone sizes.
  - [ ] [worker] Days 2–7 with each day's new dish, after the four slices above. A bot with a 2 s reaction plays them alone and by hand on several seeds, then play days 2, 4 and 5 by taps; fix what blocks or confuses. Balance numbers stay for T58 unless a day cannot be played. Done when: a test sees each day's new dish served and no day end with stranded food or ware, and the handoff has served and lost guests per day against §3 «paper run».
- [ ] T58 Staff, breakdowns, closing, balance, 11 turns
- [ ] T59 Touch, words and the calm shift screen (with T49), 14 turns

  Seen in play on 28.12, cover these: the cutting board picture mostly taps the stove, Lev takes taps of the station beside him, two highlight frames cover two stations each, the 667×320 lesson card is cut, the room jumps sideways when panels open, the payment badge covers the face at table 2.

- [ ] T60 Kitchen art, food stages, hands, moving objects, 13 turns
- [ ] T61 The lane outside, 11 turns
- [ ] T62 Whole shifts and tuning, 4 turns
- [ ] T48 People and objects that move (RL (c)), 3 turns after T62; all 28 guest looks have clips
  - Later (playtest 2: T59, T60): A4 of `docs/Review_2026-12-27.md`.
  - Later (playtest 2: T60, T61): A6, A7, A10, A12 and A15 of the same review. C4 goes to T56.
  - Later (playtest 2: T60): moving objects, 30 days of clips and RL 4. Review the full cast in the final room after T62.
- [ ] T50 The other screens (RL (d)), 12 turns
- [ ] T51 Sound: discussion, player, controls (RL (e)), 5 turns
- [ ] T52 Sound: effects, music, mix (RL (e)), 9 turns
- [ ] T53 Final pass over the whole release, 5 turns, and whatever is left of the 100 (`loop/PLAN.md`)

## Owner decisions

Planners keep this section and apply it to every slice they write.

- 2026-12-25: one hero must not be able to do everything; the split between Lev (kitchen) and Mira (hall) is the point of the game. GDD §2 LOCK. New content, skills, items and staff keep both heroes needed.
- 2026-12-25: everything the player sees is in Ukrainian, with no English names or IDs.
- 2026-12-25: no support for old saves before 0.1 is released (TR §4.2). A change of the saved state only raises `SCHEMA_VERSION`.
- 2026-12-25: the story is told with comic screens, which also explain the starting money, and new mechanics get light explanations (T37).
- 2026-12-25: larger slices and shorter documents, to move faster.
- 2026-12-26: everything in the repo is written in English: documents, comments, test names, loop files. The game's language stays Ukrainian, so texts the player sees and test assertions on them do not change. Documents quote game strings in Ukrainian; prose calls the heroes Lev and Mira.
- 2026-12-27: the art style is approved (`docs/art/Style_Guide.md`), but the quality of the art is not good enough yet. Cover everything possible with art, with character variations and proper animation.
- 2026-12-27: then a full interface: light, clear, stylish and accessible, without information the player does not need.
- 2026-12-27: sound is no longer postponed. It comes after the interface; Opus and Sol first discuss what is best, then make it.
- 2026-12-27: about 100 loop turns for this release. The owner judges everything afterwards, so do not wait for approvals in between.
- 2026-12-27, playtest 2: real steps from product to plate, ware is carried, one person per place, tap areas like the models, names for 2 s only, a living street outside; about 100 more turns.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Lunch guest pairs and Mira seating guests by hand: after the owner's next playtest (`docs/Playtest1.md` (a) 4).

## Handoff

- Reviewed T56 (all but its play day). Fixed: with F09 a second cut could be lined up behind fetching for a prep, and that save did not load; the work panel now says «викласти» or «налити»; the products card says «Лев → продукти»; at 667×320 the lesson card waits when an order, «Розмова» and an alert fill the column.
- Found by random commands on late saves; the repo's `stress.test.ts` never tries `PREP`, `QUEUE_TASK` or `SHELVE_AND_TAKE` (now in the scope of T58 stress).
- E2E: at most 6 workers and nothing heavy beside it: a frame 0.5 s late pauses the game, and the test then waits behind «Пауза» (this was also the «first fridge tap starts nothing» of `viewport.spec`). `--fully-parallel` works.
- Notes for later tickets moved into `docs/Playtest2.md` §7 (T58 payback, T59 cards and frames).
- A prep tray promises no ware until a portion is taken from the shelf.
- Depth is keyed by a station's near corner, so it covers part of whoever stands at it.
