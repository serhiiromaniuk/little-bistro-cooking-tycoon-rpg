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

Since playtest 2 ([Playtest2.md](../docs/Playtest2.md)) T54–T62 come first: 100 main turns, 312 to 412. T63, T48 (rest), T50–T53 follow, to 458 (`loop/PLAN.md`). The number after a ticket is its share of turns.

- [x] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 6 turns
- [x] T46 Everything the player sees is drawn (RL (a) «Coverage»), 18 turns including food and two for comics
- [x] T47 Guests who differ (RL (b)), 4 turns
- [x] T54 Rules, grey layout, standing (`docs/Playtest2.md` §2, §5), 9 turns
- [x] T55 Ware is carried (`docs/Playtest2.md` §4), 8 turns
- [x] T56 Tea, eggs and toast, step by step (§3), 9 turns
- [x] T57 All other recipes, 8 turns (Playtest2 §3 «Full chains» and rule 7)
- [x] T58 Staff, breakdowns, closing, balance, 11 turns
- [x] T59 Touch, words and the calm shift screen (with T49), 8 turns

- [ ] T60 Kitchen art, food stages, hands, moving objects, 12 turns

  Playtest2 §7 «T60», RL (a), (c), acceptance 4 and `docs/art/Style_Guide.md`. Render only changed sheets, compare at 844×390, check `art/budget.py` after build and run `touch.spec.ts` for station changes.

  - [ ] [hard] Lev and Ostap take products, carry a tray and pour tea or soup. Match poses to the real take and plate steps, including two sources, in `art/people.py`, `art/game.py`, `src/scene/motion.ts` and `BistroScene.ts`. Keep one load on its mirrored hand, then on the counter, clear of clean stacks. In `hot-sandwich-assemble.png` Lev blocks the bread, and in `soup-plate.png` his head cuts into the bowl. Reuse frames within the budget. Done when: motion and art unit tests cover both directions and `one-food.spec.ts` shows the tray, kettle and plate once each through the handoff.
  - [ ] [worker] Carry the tub and stack each washed piece. Animate Lev and the kitchen help from rack to sink, drainer and counter. In `11-wash.png` the tub hangs outside Lev’s arm. Follow interrupted washing and the clean dishwasher batch. Files: people sheets, `motion.ts`, `BistroScene.ts`, `session.ts`. Done when: `ware-round.spec.ts` and `wet-run.spec.ts` follow the same pieces through the hands and stacks, with no extra tub or lost ware in either direction.
  - [ ] [worker] Staff and guests carry ware in their hands, including the pair returning a plate and Mira at the rack. In `full-pass.png` Mira hides the selected eggs. Use the drawn hand point for each direction and standing fallback. Check the bench, faces, dish and neighbouring guests on both sides in the ten-type hall. Files: `art/people.py`, `art/game.py`, `motion.ts`, `BistroScene.ts`, `seats.ts`. Done when: `guest-clips.spec.ts`, `staff-motion.spec.ts` and `ware-round.spec.ts` show the hand and dish together, clear of the table and pass, with the selected dish visible.
  - [ ] [worker] Animate flame, steam, sizzle, sink water and the fridge door with at most four frames each, in `art/`, `src/scene/art.ts` and `BistroScene.ts`. Follow actual heat, washing and pickup, stop off screen, hold a readable frame under pause and reduced motion. Done when: `room-signals.spec.ts` follows both burners, wash and fridge through start and stop and checks a frozen frame. Leave the entrance for T61.
  - [ ] [worker] Keep hints and notices clear of the people and signs they explain. In `first-day.spec.ts` at 844×390, «чай» and «Продукти» hide Mira and the first guest's order, «брудне» covers the coin and «каса» hides Mira. In `tea-mira.png` the news hides patience, and in `tea-counter.png` the name masks the cup. Fit both zones and their marks around the live top line in `BistroScene.ts`, `camera.ts` and the HUD. Done when: these pictures keep the faces, coin, patience and dish clear of the card and each other at both sizes, and `touch.spec.ts`, `figures.spec.ts` and `shift-hud.spec.ts` still meet RL 1 and 5.
  - [ ] [worker] Finish the colour and grey contact sheets at game size, check every stage and place including lab variants, rerun the winning squares in all rooms with final art. Files: `art/preview.py`, `tests/unit/art.test.ts`, `touch.spec.ts`, `one-food.spec.ts`. Done when: RL 2 passes for the kitchen, the drainer still wins 30 px with Lev at (1,4) and every zone meets Playtest2 §5. Fix any misses and record the actual minima.
  - [ ] [worker] Prove RL 4 with the whole cast. Use `tests/unit/`, `tests/e2e/looks.spec.ts`, `guest-clips.spec.ts` and the stress harness. Check clips over 30 days, two heroes, four staff and over 12 looks, failed loads, 20 scene changes, frame times, feet and mirrored hands. Done when: pauses hold, the stress scene plays real clips, repeated changes leave no errors or growth and `art/budget.py` passes. Record measurements and leave phone checks to the owner.

- [ ] T61 The lane outside, 10 turns
  - [ ] [hard] Compose the starting room, lane, garden, roofs and stream in Blender (Playtest2 §§5, 7). Compare three compositions with `docs/art/style-target.jpg` at 844×390, keep the best in `art/` and pack the picture separately. Reserve space for the taller entrance and its name above the door: the overview now shows the name floating beyond the wall. In the terrace patch keep «Тераса зачинена» whole on screen and clear of table 7 and the HUD. Done when: the chosen picture fits the room at both phone sizes and `art/budget.py` counts it and the moving sheet within RL limits.
- [ ] T62 Whole shifts and tuning, 4 turns
- [ ] T63 Free camera (owner, 28.12), 6 turns. A swipe pans the room, a pinch zooms, as in ordinary mobile games; limits keep the room on screen. A drag or pinch never runs a tap command; taps, silhouettes and the HUD stay right at every zoom; the hero switch still moves the camera to the zone. Mouse drag and wheel on a computer; a button returns to the zone view.
- [ ] T48 People and objects that move (RL (c)), 3 turns after T62; all 28 guest looks have clips
  - Later (playtest 2: T60, T61): A6, A7, A10, A12 and A15 of `docs/Review_2026-12-27.md`. C4 was fixed in T56.
  - Later (playtest 2: T60): moving objects, 30 days of clips and RL 4. Review the full cast in the final room after T62.
- [ ] T50 The other screens (RL (d)), 12 turns. Check the scrolled menu at 844×390 with pancakes and a named recipe. The top line peeks through below the tabs. «Великий текст» must reach these screens too; so far it scales the shift screen and the pause menu.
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
- 2026-12-28: free camera (swipe to pan, pinch to zoom, T63). No highlights of places at all: the player remembers where things are, the 2 s name identifies them.
- 2026-12-27, playtest 2: real steps from product to plate, ware is carried, one person per place, tap areas like the models, names for 2 s only, a living street outside; about 100 more turns.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Lunch guest pairs and Mira seating guests by hand: after the owner's next playtest (`docs/Playtest1.md` (a) 4).

## Handoff

- 391 main turns before this review. After turn 392, 20 remain to 412. T60 has seven slices left, then T61 and T62.
- `SCHEMA_VERSION` is 99. Floor props in `src/content/props.json` block paths. Peak texture estimate 95.79/96 MB after build.
- `npm run check` passed. The 19m40s browser run had 21 failures and one skip. All failed cases passed on targeted reruns after fixture and timing fixes.
- Day 1 served eight guests without wrong taps. First payment took 77.8 s in Chromium and 78.8 s in WebKit at 667×320.
- Zone minima were 39 and 32 px. HUD coverage was 17.51% and 25.82% at 844×390 and 667×320 respectively.
- Phone checks and renderer choice remain with the owner.
