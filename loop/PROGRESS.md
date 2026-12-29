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

  Playtest2 §5 «Outside», §7 «T61», RL (a) and `docs/art/Style_Guide.md`. Render only changed sheets, compare at 844×390 with `docs/art/style-target.jpg`, run `art/budget.py` after the build: the repaint peak is 94.86 of 96 MB, with 1.05 MB of that kept for the moving sheet. A change of framing or of a station runs `camera.spec.ts`, `touch.spec.ts`, `figures.spec.ts` and `first-day.spec.ts`. After these slices a last one looks at every room, weather and size for ten minutes and measures peak memory, offline reload and start (Playtest2 §7).

  - [ ] [worker] Draw the lane behind the room. `lane.webp` is packed but nothing loads it. Load it alone after the first drawn frame, never through `essentials` or `SCENE_FAILED`, with the retry of a missing room; until then, and past its edge, a plain ground colour near its lawn in place of `#29343a`. Top left at (−220, −130), under room and terrace. Files: `src/scene/art.ts`, `BistroScene.ts`, `game.ts`. Check that the menu board, «Повна посадка», door tags and table numbers read over it. Done when: a browser test plays on with a slow and a failed lane, an offline reload draws it, the resource counts of `day.spec.ts` and `stress-perf.spec.ts` hold, and the three views were looked at in all four rooms at 844×390 and 667×320.
  - [ ] [worker] Seat every guest. With six looks in memory the seventh and later seated guests use the standing picture and stand beside their chairs: tables 7 and 8 in `all-types-844.png` of `guest-clips.spec.ts`. Add one seated front frame for each guest type to the standing sheet (about 0.8 MB, `art/game.py`, `art/pack.py`), use it for sit, eat and pleased while the look is missing, mirrored and cut by the table like the others. Files: `src/scene/motion.ts`, `BistroScene.ts`, `art/budget.py`. Done when: a unit test covers all types, `guest-clips.spec.ts` and `looks.spec.ts` find nobody seated in a standing picture, and the peak stays under 96 MB.
  - [ ] [worker] Give the building outer walls, a plinth and ground under it, and guests a real door (review A6, A12). The opening is at least 1.6 units, with a short low wall on each side and a leaf of at most four frames that opens for whoever comes or goes and stops off screen, under pause and reduced motion. The name hangs above it: now it floats beside table 1, and a full queue hides its letters. Files: `art/rooms.py`, `art/stations.py`, `art/game.py`, `BistroScene.ts`. Done when: the name is whole with five in the queue in all four rooms at both sizes, the queue, table 1 and Mira at (9,3) stay clear, and `touch.spec.ts` keeps its squares.
  - [ ] [worker] Lane versions for the larger hall and the terrace, as patches over the same picture: the hall takes the pear tree and the lawn below it, the lane goes round the terrace, and no tree, bed or bush shows through a floor. Load only the patches a room needs, also after works are finished at night. Files: `art/lane.py`, `art/pack.py`, `art.ts`, `BistroScene.ts`. Done when: `seeded-rooms.spec.ts` pictures the four combinations at the four RL sizes without a seam or a stray object, and `art/budget.py` counts the patches.
  - [ ] [hard] Quiet movement, the first of its kind: tree tops, bakery smoke, water glints, laundry and a cloud shadow that never crosses the room, from one 512×512 sheet, slow and small enough to notice only when looked for. Driven by game time, so pause stops it; reduced motion and anything off screen hold a still picture. Files: `art/lane.py`, a small `src/scene/street.ts` without Phaser in its logic, `BistroScene.ts`. Done when: unit tests cover the timing, a browser test finds it still under pause and reduced motion and never under a tap place or a mark, and a strip of frames at 844×390 was looked at.
  - [ ] [worker] Rare visitors: a cat that walks the wall and sits down, sparrows, a cyclist, a neighbour with a basket, a shutter; one at a time, every 20–60 s, from the scene's own random numbers, never the core's. Same sheet, same rules for pause, reduced motion and taps. Files: `art/lane.py`, `src/scene/street.ts`. Done when: a unit test over an hour of game time finds one at a time, the gaps and every visitor, and the pictures of each were looked at.
  - [ ] [worker] Light and weather outside: morning, noon and evening tint, windows and lamps lit from 17:00, rain with ripples, frost with pale edges, following the day's weather of `src/core/district.ts`. Tints and small frames, no second lane picture, and signs, faces and HUD keep their contrast. Done when: a browser test changes hour and weather through a seeded save, and pictures of rain, frost and evening at 844×390 were compared with the style target.
  - [ ] [worker] Guests come up the lane for the last 2–3 s before their arrival tick and go away down it; whoever is refused at the door turns and walks away. Only drawing: the core, the save and the arrival tick do not change, and a reload in between shows nobody twice. Their looks load in time or they stand in the fallback. Files: `src/app/session.ts`, `BistroScene.ts`, `src/scene/street.ts`. Done when: browser tests follow one paying and one refused guest from lane to door and back, with the terrace too, and a pause holds them.
- [ ] T62 Whole shifts and tuning, 4 turns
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

- 407 main turns before this review. T60 is ticked; T61 has eight slices and needs one more, the ten-minute look and measurements. Then T62.
- A zone was framed around the heroes' current faces, so stations moved between visits. It is framed by places and guest cells only; keep it so.
- Dishes on the pass no longer swap places when the choice changes.
- Browser suite: 565 passed and 10 failed in 17.4 min, then 39 passed and 1 failed in 6.1 min for timing. All failed cases passed on reruns after the fixes.
- Most of the other failures came from the game's own pause after a long frame gap on a busy machine. `targetPoint` and `advanceUntil` now go on as a player would. Run one browser job at a time.
- `npm run check` passed before these scene and browser-test fixes; types, build and the affected browser specs passed after them.
- T61 lane: a separate 1400×800 picture at 1×, top left at (−220, −130). Nothing loads it yet.
- Repaint peak 94.86 of 96 MB with six looks. Phone checks and the renderer choice remain with the owner.
