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

The number after a ticket is its share of the build turns; 19 of the 100 are left for planning and corrections after this plan. Planners compare it with what is spent and shift the rest. Main turns run from 262 to 362 (`loop/PLAN.md`).

- [x] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 6 turns
- [x] T46 Everything the player sees is drawn (RL (a) «Coverage»), 18 turns including food and two for comics
- [ ] T47 Guests who differ (RL (b)), 4 turns
  - [ ] [hard] Draw four looks each of `student`, `grandma` and `office` and show them in the game. `CAST` entries `student-1`…, new hair styles, skins, heights and builds in `person()` where RL (b) needs them; the present design stays look 1 and serves the comics. All four students get the walk and sit frames `student` has now. A pure `lookOf(type, id)` in `src/content/looks.ts` picks the look by RL (b); a type without looks yet keeps its one picture. One portrait per look; the guest book shows look 1. `spriteFrame` still answers with the type. Compare all twelve in colour and grey at 667×320 with `art/preview.py`. Done when: unit tests cover `lookOf` and find a frame and a portrait for every look, and a seeded screenshot shows different students side by side.
  - [ ] [worker] Draw four looks each of `couple` (four paired designs in `couple()`, still one foot), `gourmet` and `freelancer`, with portraits, wired as in the slice above. Remove the fallback for types without looks. Look at all 24 with the named people beside them in grey at 667×320: each type is known at a glance and nobody looks like a named person; fix those that fail, in the first twelve too. Done when: the art unit test requires all 24 looks and portraits, and `python3 art/budget.py` stays within the limits.
  - [ ] [worker] Prove RL 3 and finish the crowd. A 30-day headless run shows all 24 looks, and neighbours in number of one type always differ; one browser test reloads a full larger hall, also after a guest left without a review, and finds every look unchanged. Inspect the seeded rooms at the four RL sizes with mixed guests, compare them with the style target and fix what falls short: clothes that vanish into the floor or chair, clipped hats or bags, faces too dark. Done when: both tests pass and the commit names the pictures and defects.
- [ ] T48 People and objects that move (RL (c)), 12 turns
  - [ ] [hard] Lev works with real motion. Extend `pose_at()` and `person()` with hips, knees, shoulders, elbows, lean, head turn and height, and render his chop, stir, wash and reach, 6 frames each. Replace the two-person `personFrame` with one clip player driven by a table: walk by distance, work by game ticks, idle 2–6 frames a second, first frame in reduced motion. He faces his station; food in his hands is a separate sprite on the stored hand point, mirrored with him. Files: `art/people.py`, `art/game.py`, `src/scene/motion.ts`, `src/scene/BistroScene.ts`. Done when: unit tests map every operation of his to an existing clip of RL (c), a browser test sees a work frame advance, stop in a pause and hold in reduced motion, and you looked at each clip as a strip and in the game.
  - [ ] [worker] Give Mira all 60 frames: idle, walk and carry in two directions, then write, clear, reach and talk, 6 each, through the same player and table; her skirt follows the knees. Dishes and dirty ware she carries sit in the mirrored hand. Done when: the unit tests of the slice above cover her operations, feet stay within one logical pixel of the core's position in all four directions, and strips of every clip were inspected.
  - [ ] [worker] Show the work that ends at once. `session.ts` turns greetings, orders, handoffs, payments and `WORKER_DONE` into a cue for one person by the rules of RL (c) (who gets it with a null `characterId`, `byStaff`, an electronic order); the scene plays it for about 0.5 s or until that person walks or starts other work. Not saved, and the core never waits. Done when: a unit test checks each cue after its task is gone and that a restored save starts with none, and one browser test sees Mira's write clip after an order.
  - [ ] [worker] Move the four staff: 36 frames each by the table of RL (c) (helper clear and wash, waiter write and reach, cook chop and stir, assistant chop and wash), through the same player. `session.ts` gives their walking direction and what they carry, which shows in the hand. Done when: unit tests cover every staff errand, a browser picture shows all four at work in the larger hall at 844×390 and 667×320, and `python3 art/budget.py` stays within the limits.
- [ ] T49 A calm shift screen from shared parts (RL (d)), 8 turns. The present signs and HUD stay until their replacement works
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

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- In the next playtest try the same shift with and without `?shelf=1` in `npm run dev`, and decide whether to keep the shelf (Playtest1 (a) 6).
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Lunch guest pairs and Mira seating guests by hand: after the owner's next playtest (`docs/Playtest1.md` (a) 4).

## Handoff

- T46 is closed. Turns 262–295 are spent; 67 are left for 55 planned and about 12 of planning and corrections, so merge slices rather than add them.
- Still to slice in T48 after the staff: guest clips (24 looks and four named people, under 300 frames a slice), chairs at the seats, object animation, loading by need with the fallback sheet, the first-visit download, and the stress scene of RL 4.
- For T49, seen in the seeded rooms: «Дошка» and «Холодильник» lie under pan tags, the third order is cut off, «Увага» and the conversation cover the room, at 844×390 the conversation covers the fridge, and with orders at 667×320 the terrace view has no room for the dirty count, so the HUD's ware picture must show it.
- After a change of what the camera frames or of the side column, run `camera`, `fullscreen`, `terrace` and `viewport` in both browsers: a restored game is drawn once, so framing may not depend on pictures made later in `create()`.
- Run nothing heavy beside the browser suite (Blender, unit tests, extra workers): it then fails by timeout.
- Phone checks and renderer choice remain provisional.
