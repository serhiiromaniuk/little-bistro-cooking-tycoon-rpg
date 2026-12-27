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
- [ ] T54 Rules, grey layout, standing (`docs/Playtest2.md` §2, §5), 9 turns
  - [ ] [hard] Write the rules. The GDD, RL line 13, Order and (d) names are already edited; apply the other rows of `docs/Playtest2.md` §6 to TR §3–§5 and §8, RL and Playtest1, leaving Built_Contracts to the slices that change the code. Then time the new chains on paper against patience and heat windows for 8, 12 and 20 guests and write the TUNE numbers into §3. Done when: no document still asks for signs, 96×76 boxes, food from an empty burner or ware that jumps to the sink, and `npm run check` passes.
  - [ ] [worker] New kitchen places. `layout.ts` gets the dry shelf, drainer, tea corner, shelf and the rack at (5,4), second approaches at the pass and table 2, and Mira's start and entrance cells; `dish-return` goes. The counter shrinks to 1×1. The rack has separate kitchen and hall approaches with their own owners, like the pass; `HATCH_CELL`, routing, `validateLayout`, camera, session and snapshot change together, while returning a dish still works the old way until T55. Olia starts at (3,5). Draw missing models from existing ones or plain blocks until T60. Every station texts, content validation and both projects follow. Raise `SCHEMA_VERSION`. Done when: `validate:content` proves every approach reachable in all four room combinations and a screenshot at 844×390 and 667×320 shows the unbroken left wall.
  - [ ] [hard] Prove touch and framing before any render. In a harness scene with this layout, polygons from the present alphas and no signs, let `camera.ts` frame silhouettes instead of 96×76 boxes. Measure the largest square each place really wins, with HUD, guests and heroes, in all four room combinations. Done when: a browser test checks 36 px at 844×390 and 30 at 667×320 in zone views, also with Lev standing at each place, and lists the places under 28 px in the overview (T59 lets a tap there open the zone). If a zone view fails, move that place now and record it in Playtest2.
  - [ ] [hard] One person per standing cell. A saved reservation made when somebody sets out, for heroes, staff and guests; next listed cell or retry; routes round standing people, rechecked when a reservation changes; whoever is idle steps aside for the longest waiting. Walking people never block. Done when: a unit test with two heroes, four staff and a full hall runs 20 seeded shifts without two standing people in one cell, and two workers who need each other's places both get them.
  - [ ] [worker] Chairs are furniture. Seat cells become the chair cells with an explicit side, blocked for everybody else; the guest makes the last step onto the chair and the first one off it. Done when: the test of all eight tables finds the drawn chair inside its seat cell and a free floor cell beside it, no route crosses a chair, and the seated pictures at both phone sizes have not changed.
  - [ ] [worker] The till. Three places (9,6), (9,7), (8,7) in order, one payer at the front, others wait on their chairs with the coin; a place is reserved before standing up. The first payer leaves by (9,5) with all three places taken. Late payment, patience, closing and the electronic queue keep their rules. Done when: unit tests cover five payers at once, closing with a full till and a reload in between, and a browser test sees three separate figures and the till model free.
  - [ ] [worker] The door. The line fills strictly in order, a blocked guest waits outside, nobody stops in (10,3), Mira greets from (9,3), leaving guests do not walk through her. Couples keep one place and do not cover their neighbour. Done when: arrivals of six guests in six ticks, with two leaving, pass the standing test in all four rooms.
  - [ ] [worker] Passing side by side. The scene moves two people who cross a quarter of a cell apart, eased in and out, feet on the floor, mirrored hands kept. Only drawing, from positions the core already has. Done when: a browser test of two people on one line in both directions finds their body boxes apart, and a strip at game size was looked at with a couple.
  - [ ] [worker] A crowd to look at. Seeded scenes with a full line, full till, four staff and both heroes in the four rooms at all four RL sizes; fix what looks wrong. Done when: the scenes are part of `seeded-rooms.spec.ts` and the commit names the defects found.
- [ ] T55 Ware is carried (`docs/Playtest2.md` §4, §7), 8 turns
- [ ] T56 Tea, eggs and toast, step by step (§3), 11 turns
- [ ] T57 All other recipes, 8 turns
- [ ] T58 Staff, breakdowns, closing, balance, 11 turns
- [ ] T59 Touch, words and the calm shift screen (with T49), 14 turns
- [ ] T60 Kitchen art, food stages, hands, moving objects, 13 turns
- [ ] T61 The lane outside, 11 turns
- [ ] T62 Whole shifts and tuning, 4 turns
- [ ] T48 People and objects that move (RL (c)), 12 turns; 4 spent on heroes, cues and staff
  - [x] [hard] Load pictures by need (RL (c) «Loading»).
  - [x] [hard] Guests sit, eat and smile, for the four looks each of `student` and `grandma`: the 26 frames of RL (c), with the scene playing them for every guest phase, including the ware a guest returns, in their hand.
  - [x] [worker] Fix C1 and C2 of `docs/Review_2026-12-27.md`: a small HUD sheet instead of the whole icon and portrait pages, `art/budget.py` reads the real page sheets and passes under 96 MB with the full cast; leaving while a person's sheet loads throws nothing.
  - [x] [hard] People look friendly and belong to the room: A1, A2, A5 and A9 of `docs/Review_2026-12-27.md` in `art/people.py`.
  - Later (playtest 2: T56, T59, T60): A3 and A4 of `docs/Review_2026-12-27.md`.
  - [x] [worker] C3 and C5-C9 of `docs/Review_2026-12-27.md`: a failed sheet is retried later, cleanup is tested while a sheet is pending, the weak tests assert what is painted, comics count in the art limit, the unused frame goes.
  - [x] [worker] A8, A11, A13 and A14 of `docs/Review_2026-12-27.md`: whole shadows, a warmer hall, patience bars just above each guest, livelier comic panels.
  - Later (playtest 2: T60, T61): A6, A7, A10, A12 and A15 of the same review. C4 goes to T56.
  - [x] [worker] Give the 26 frames to `office`, `freelancer`, `regular` and `oksana` (10 sheets) through the same clips.
  - [ ] [worker] Give the 26 frames to `couple`, `gourmet`, `critic` and `taras` (10 sheets). `couple()` poses both people; they share one seat, one foot and one dish, on a bench or two chairs that suit the table. Remove the standing fallback for types without clips. Inspect strips and a hall with all ten types at 844×390 and 667×320. Done when: the art unit test asks for the 26 frames of all 28 looks and `python3 art/budget.py`, reading the real sheets instead of the student's, stays within the limits.
  - Later (playtest 2: T60): objects move (RL (c) «Playing»).
  - Later (playtest 2: T60): prove RL 4.
  - Later (playtest 2: T60): the 30-day proof that nobody is without a picture.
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

- Playtest 2 is planned (Opus and Sol agreed): `docs/Playtest2.md`. Next: T54. Later T54–T62 slices are in its §7.
- Planners slice T55 onward from §7; no `(free)` slice from another ticket.
- T48 rest: couple, gourmet, critic, Taras clips, after T62.
- `art/budget.py` projects 95.31/96 MB of textures; T60 starts with the budget.
- Render only changed sheets before packing; `art/out/` may contain stale renders.
- Phone checks and the renderer choice remain provisional.
