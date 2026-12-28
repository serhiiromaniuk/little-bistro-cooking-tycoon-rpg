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
- [ ] T55 Ware is carried (`docs/Playtest2.md` §4), 8 turns
  - [x] [hard] Count every piece.
  - [ ] [worker] Mira and the rack. A table tap clears and carries to the rack without a second tap; another dirty table before that adds a stop, up to three; other jobs wait for free hands. Kitchen side and hall side are used at the same time. Done when: unit tests cover one, three and four tables, a busy approach and closing on the way.
  - [ ] [worker] Guests return their dish to the rack on the way to the till, holding both reservations. A guest with a dish leaves the chair only when both are free. The first grandma's cup teaches it. In `guests.ts`, `movement.ts` and `snapshot.ts` keep the rack stop on reroutes and reload; release it on deposit. Done when: two returners and Mira contend for (6,4) through a reload and each deposits once. Extend `tests/e2e/ware-round.spec.ts` in the display slice.
  - [ ] [worker] Lev takes, washes and stacks. One tap on the rack sends Lev to collect up to three pieces, cups first when none is clean, carry them to the sink, wash them one by one onto the drainer and stack them. A tap on the sink resumes interrupted washing or stacking; with nothing to resume it says «Візьми посуд зі стійки». Strokes and F09 work as before. Done when: tests cover an interruption after each piece and the last cup.
  - [ ] [worker] The dishwasher under the drainer: load up to 6 (8 with `double-rack`) from the tub, 12 s, hold the clean load, unload and stack; breakdown and a batch over closing. An interrupted sink job is finished before a new pickup. Done when: `wares.test.ts` covers each case and no piece is lost.
  - [ ] [worker] Show it. Slots on the rack, tub in the hands, pieces on the drainer and stacks on the counter, from the art of `ware.webp`; the two ware signs go. Keep the rack clear of Mira and the pass. Done when: `tests/e2e/ware-round.spec.ts` follows the first grandma's cup in her hand, on the rack and only then in Lev's, and one plate from table to stack by its sprites. A grey picture at 667×320 tells clean from dirty.
  - [ ] [worker] Helper Taras and Olia use the same places and hands; Taras crosses between the zones, nobody else. Done when: the staff unit tests and one staffed browser shift pass with the count of 8.
  - [ ] [worker] Closing and morning: what is on tables, rack, drainer and in the machine stays there overnight, the night screen says how many pieces are dirty, the morning starts with them. Done when: a two-day test passes for a full rack and a running dishwasher.
- [ ] T56 Tea, eggs and toast, step by step (§3), 11 turns
- [ ] T57 All other recipes, 8 turns
- [ ] T58 Staff, breakdowns, closing, balance, 11 turns
- [ ] T59 Touch, words and the calm shift screen (with T49), 14 turns
- [ ] T60 Kitchen art, food stages, hands, moving objects, 13 turns
- [ ] T61 The lane outside, 11 turns
- [ ] T62 Whole shifts and tuning, 4 turns
- [ ] T48 People and objects that move (RL (c)), 3 turns after T62; all 28 guest looks have clips
  - Later (playtest 2: T56, T59, T60): A3 and A4 of `docs/Review_2026-12-27.md`.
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

- T55: `wareCount`/`waresWhole` in `wares.ts` count every place and run in all simulations. Add the tub, drainer and held clean load to `waresInUse`. SCHEMA_VERSION is 86.
- Two shortcuts wait for their slices: `clearTable` puts the piece on the rack without Mira's walk, and `toWash`/`takeDirty` let washers and the dishwasher reach the rack from the sink.
- Lev's rack tap already takes three pieces and a sink tap unloads them; his slice joins both into one job. `load` is on heroes only: Taras's slice adds it to `WorkerState`.
- `session.wares()` draws rack and hands at the sink until the display slice. `tests/e2e/service.spec.ts` got new ware expectations and was not run; planners, check it first.
- Reserve (6,4) and the till together before a returner gets up. Recheck the rack stop on reroutes and reload. Mira and Lev use opposite sides.
- A leaving guest can take a long way round when Mira and the head of the line stand by the door.
- T59 and T60 have the 844×390 picture fixes in Playtest2 §7. T48 still needs RL 4 and the final cast review.
- Desktop only. Renderer provisional. Real sheets give 94.61/96 MB textures and 13.35/15 MB offline.
- T58: the Italian book costs 250 ₴. Four seeds repay it, the 12-seed mean misses it, and team seeds 7 and 31 fail on Sofiia's wages.
