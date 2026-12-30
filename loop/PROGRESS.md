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

Since playtest 2 ([Playtest2.md](../docs/Playtest2.md)) T54–T62 come first, then T63, T48 (rest) and T50, to main turn 462. T51–T53 wait for the owner (decision of 2026-12-29 below, which wins over the numbers in `loop/PLAN.md`). The number after a ticket is its share of turns.

- [x] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 6 turns
- [x] T46 Everything the player sees is drawn (RL (a) «Coverage»), 18 turns including food and two for comics
- [x] T47 Guests who differ (RL (b)), 4 turns
- [x] T54 Rules, grey layout, standing (`docs/Playtest2.md` §2, §5), 9 turns
- [x] T55 Ware is carried (`docs/Playtest2.md` §4), 8 turns
- [x] T56 Tea, eggs and toast, step by step (§3), 9 turns
- [x] T57 All other recipes, 8 turns (Playtest2 §3 «Full chains» and rule 7)
- [x] T58 Staff, breakdowns, closing, balance, 11 turns
- [x] T59 Touch, words and the calm shift screen (with T49), 8 turns

- [x] T60 Kitchen art, food stages, hands, moving objects, 12 turns

- [ ] T61 The lane outside, 10 turns

  Playtest2 §5 «Outside», §7 «T61», RL (a) and `docs/art/Style_Guide.md`. For art changes render only changed sheets and compare at 844×390 with `docs/art/style-target.jpg`. For framing or station changes run camera, touch, figures and first-day specs.

  - [x] [worker] Make arriving and leaving guests visibly cross the threshold.
  - [x] [worker] Check what moves in economy mode and when the camera moves.
  - [x] [worker] Verify that a real style change releases the old painting and replacement sources in both starting and largest rooms.
  - [x] [worker] Measure live texture bytes in the largest room at a real style change and offline reload.
  - [x] [worker] Measure start transfer and frame times against RL and TR §6.1 using tests/e2e/offline.spec.ts and stress-perf.spec.ts.
  - [x] [worker] Soften the frost outlines seen in the 844×390 noon overview.
  - [x] [worker] Inspect the four layouts in clear morning stills at 844×390 beside the style target.
  - [x] [worker] Inspect starting-room weather and light stills at 844×390 beside the target.
  - [x] [worker] Inspect sunny morning and heat evening stills at 844×390 beside the target.
  - [x] [worker] Inspect clear morning stills of all four layouts at the four release sizes.
  - [x] [worker] Check the existing sky and street browser fixtures and inspect the frost still beside the style target.
  - [x] [worker] Watch the lane for ten minutes per room, weather and release size (Playtest2 §7).
- [ ] T62 Whole shifts and tuning, 4 turns

  - [x] [hard] Play days 1–3 at 844×390 from a new game.
  - [ ] [worker] Play a 12-guest shift alone and a 20-guest shift with staff at 844×390, using the same methods and counts. Use tests/e2e/late-game-fixture.ts and the T62 playthrough. Include the busy minute, ware, hand work and staff waits. Done when the two shifts reach their reports by player input and the handoff compares both with days 1–3 and GDD §15 «human pace».
  - [ ] [worker] Tune take, hand work, patience and arrival times from the play notes (Playtest2 §3, §8). Use src/content, src/core and tests/unit/simulation*. Keep both heroes needed. Run the affected shift playthroughs and npm run test:sim. Done when the before and after figures and the long runs support the changes, with the reasons in GDD §15.
  - [ ] [hard] Answer Playtest2 §7's three questions in pictures at 844×390. From a fresh shift find the tea, tap the board beside the pan at first try, then leave a busy room alone for a minute of play. Check all people, dishes and ware against the saved shift and visible signals. Fix misleading pictures or taps in src/scene, src/ui or art and repeat the affected first-day, touch and ware checks. Name the pictures and answers in the commit.
- [ ] T63 Free camera (owner, 28.12), 6 turns. A swipe pans the room, a pinch zooms, as in ordinary mobile games; limits keep the room on screen. A drag or pinch never runs a tap command; taps, silhouettes and the HUD stay right at every zoom; the hero switch still moves the camera to the zone. Mouse drag and wheel on a computer; a button returns to the zone view.
- [ ] T48 People and objects that move (RL (c)), 3 turns after T62; all 28 guest looks have clips
  - Later (playtest 2: T60, T61): A6, A7, A10, A12 and A15 of `docs/Review_2026-12-27.md`. C4 was fixed in T56.
  - Later (playtest 2: T60): moving objects, 30 days of clips and RL 4. Review the full cast in the final room after T62.
- [ ] T50 The other screens (RL (d)), 12 turns. Check the scrolled menu at 844×390 with pancakes and a named recipe. The top line peeks through below the tabs. «Великий текст» must reach these screens too; so far it scales the shift screen and the pause menu.
**Stop before sound (owner, 29.12).** Planners open no slice for T51, T52 or T53. When only they are left, the planner ticks nothing of them, writes «Sound waits for the owner» under "Needs owner" and ends with `<<LOOP:BLOCKED>>`.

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
- 2026-12-29: 50 more turns, to main turn 462, but stop before sound: do not slice T51–T53. When T50 is ticked, say so under "Needs owner" and end with BLOCKED.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Lunch guest pairs and Mira seating guests by hand: after the owner's next playtest (`docs/Playtest1.md` (a) 4).

## Handoff

- T62, first-day.spec.ts, 844×390 Chromium canvas, seed 0. Reacted in 1.5 s, 1 s after switching, swiped the pad. Accepted both new recipes and bought the suggested four servings per dish each night.
- Each evening matched the live state and IndexedDB. Taps include opening, portraits and cards, excluding night and comics. Room commands per minute and peak exclude opening. Waits in seconds, upper median / 90th percentile / worst from order to plate.
- Day 1. 123 taps (89 room, 33 portraits, 1 card), 68 strokes, 0 wrong or unanswered. 8.8/min, peak 12. Paid 8/8, no losses. Waits 46.1/62.1/62.1.
- Day 2. 196 taps (119/74/3), 83 strokes, 0 wrong or unanswered. 9.8/min, peak 13. Paid 11/14, 2 stockouts, 1 left waiting for eggs. Waits 49.7/61.7/65.7.
- Day 3. 187 taps (120/61/6), 91 strokes, 0 wrong, 2 unanswered counter taps after chopping, both recovered. 9.8/min, peak 15. Paid 11/15, 4 stockouts. Waits 54.4/65.9/76.4.
- Longest door to seat / seat to order / meal end to payment by day. 2.2/5.6/9.5, 25.8/8.9/10.3, 36.6/9.9/12.2. Sampled at each look, so approximate.
- Longest time per ticket by cause, days 1/2/3. Between moves 27/30.6/26.3, walking 9.3/10.4/9.9, hand work 9.4/8.6/9.5, heat 12.1/23.5/11.5, delivery 8/20.1/12.8, ware 1.1/15.5/1.6, behind another order 0/6.9/20.4. Includes the lost order.
- Earlier run had two unanswered counter taps on day 2 and a stove and counter tap on day 3. See miss screenshots. Use the three-day test's view, choose, stroke and measure for the next shifts.
- First-day spec passed all four tests. npm run check passed.
