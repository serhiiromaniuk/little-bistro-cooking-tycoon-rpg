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

- [x] T61 The lane outside, 10 turns
- [x] T62 Whole shifts and tuning, 4 turns

- [x] T63 Free camera (owner, 28.12), 6 turns. GDD §4, Built_Contracts «T63 camera».

- [ ] T48 People and objects that move (RL (c)), 3 turns after T63 plus one for WebKit. All 28 guest looks have clips.

  - [ ] [worker] Give the doorway, sign and guest at table 7 room to read separately. Adjust the doorpost and bracket in art/rooms.py and the sign and tag positions in src/scene/BistroScene.ts. Anchor the menu board to the building. Check A6 and A12 in Review_2026-12-27.md. Done when entrance, guest-journey and lane-arrivals show crossings both ways, and the 844×390 expanded dining and overview keep the guest, patience and order clear of the frame. Check stress.png for the bracket through a face. Keep the turning guest off the lettering and show «Повна посадка» once at the door. Check the board against the roof in sky.spec.ts.
  - [ ] [worker] Review the cast in the finished room and correct the poses, hands, seating and signal positions that obscure one another. Use art/people.py, src/scene/{seats,motion,BistroScene}.ts and the T48 review in Playtest2 §7. Check the table 6 tag beside guest 3, the eggs tag on the floor and the order over the till in tables.png. Keep the order readable when the terrace conversation covers it at maximum zoom (touch.spec.ts, WebKit). Bring the tea tag back from the sink to the kettle in first-day.spec.ts. Done when the dense hall, queue, couples, kitchen and full pass at 844×390 read against the target, with motion.test.ts and room-signals.spec.ts covering the affected poses and marks.
  - [ ] [worker] Finish the moving objects and kitchen corrections in art/ and src/scene/art.ts. Check A7, A10 and A15 against the new models, especially the sink rim, dishwasher and plates. Fix any remaining gaps in RL (c) and acceptance 4. Done when motion.test.ts covers 30 days, the room and entrance specs show the doors, water and heat moving and holding, and stress-cast and stress-perf prove clips, failures and 20 replacements within the 96 MB texture budget. Verify the packed sheets with art/budget.py and compare both sizes.

  - [ ] [hard] Profile WebKit Canvas drawing with the finished cast. In src/scene/ separate the cost of static scenery, moving figures and marks, then reduce the measured bottleneck. See RL «T63 smoothness» for attempts already tried. Keep the same picture, input and memory budget. Done when stress-perf.spec.ts and render-cap.spec.ts at 844×390 meet TR §6.1 for the full cast and 120 Hz walk. If the software renderer still misses, record the measured limit and the fastest correct version. Compare Chromium and WebKit at both sharpnesses.

- [ ] T50 The other screens (RL (d)), 12 turns.

  - [ ] [hard] Set the design for the other screens in src/ui/{parts.tsx,parts.css,NightScreen.tsx} and their styles. Give night and «Бістро» the same paper panel, left rail and single column. Keep every available section one tap away and the main action in reach. Carry «Великий текст» through the shell, preserve safe edges, focus return and scroll the body alone. Done when bistro-view.spec.ts and late-game.spec.ts show all sections at both sizes and text settings, including a scrolled menu with pancakes and a named recipe, with no line showing through the rail.
  - [ ] [worker] Make the menu and stock cards in src/ui/{MenuTab,StockTab}.tsx work by day and night. Put the picture, cost and one useful line on each, opening details and choices on tap. Preserve lab names, substitutes, the stop list, shortages, the basket and read-only day views. Done when recipe-basket, new-recipe and bistro-view exercise the same dishes and quantities at both text sizes, including a long name and a scrolled list.
  - [ ] [worker] Apply the cards to the shop, decor and building in src/ui/{ShopTab,DecorTab,BuildTab}.tsx. Put effects and costs first, move previews, requirements, resale and purchase choices into details. Keep the day's spending reachable. Done when shop.spec.ts, decor.spec.ts and the renovation journey show every price, reason and confirmation at 667×320 with large text, and «Бістро» shows the same items without buying.
  - [ ] [worker] Give the staff and shift tabs the same cards and detail actions in src/ui/{StaffTab,ShiftTab}.tsx. Keep pay, skill links, training, work order, time off and shift choices within reach. Done when the staff and worker-priorities journeys hire, assign, change and dismiss staff and shiftLength.spec.ts reaches the next morning, with keyboard focus returning to the right card after a choice.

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

- T48 starts with the doorway, bracket and menu board. Use guest-journey, entrance and sky at 844×390. Keep the terrace route and chair cells.
- The 28 looks, 30-day clip check and moving kitchen objects already exist. Use the three turns for corrections and RL 4.
- WebKit Canvas averaged 44.2 FPS with the full cast and 79.5 callbacks/s on the 120 Hz walk retry. See RL «T63 smoothness». Keep the renderer provisional and phone checks pending.
- T50 follows T48. Stop before sound.
