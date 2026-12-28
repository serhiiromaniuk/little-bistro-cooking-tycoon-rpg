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
- [x] T56 Tea, eggs and toast, step by step (§3), 9 turns
- [x] T57 All other recipes, 8 turns (Playtest2 §3 «Full chains» and rule 7)
- [ ] T58 Staff, breakdowns, closing, balance, 11 turns
  - [x] [hard] Play Ostap beside Lev through every taught chain, including a prepared portion.
  - [ ] [worker] Make Olia’s prep and washing follow the player’s priorities (§§3–4). Files: src/core/staff.ts, assistantPrep.ts, wares.ts and staff controls. Done when: assistant tests cover two sources, a competing order, full containers, Lev taking over at the sink and a spent Lev. Verify the batch and clean stacks in the room.
  - [ ] [worker] Play Sofiia and Taras together with Mira. Files: src/core/staff.ts, orders.ts, movement.ts, wares.ts and hall feedback. Keep the family dish priority, share the pass and rack, and release claims when a guest leaves. Done when: waiter and ware tests cover simultaneous service, a departed guest, a three-piece round and Taras meeting Lev at the sink. Check one staffed handoff by taps.
  - [ ] [worker] Make F09 and D11 follow-ups work with loads, exhausted time and breaks. Files: src/core/tasks.ts, commands.ts, shift.ts, clock.ts and the queue controls. Keep the next job visible until it can start or give a reason it fell away. Done when: queue and shift tests cover a full hand, a busy sink, a guest leaving and a break across a heat deadline, with no duplicate action on resumption.
  - [ ] [worker] Play a breakdown with work already on the burner, in the sink or in the dishwasher. Files: src/core/breakdowns.ts, heat.ts, wares.ts, modifications.ts and repair controls. Keep the load and explain what can still be done. Done when: breakdown tests cover repair, an alternate burner and night refit with a finished batch, reconciling costs and all eight pieces. Check a repair by taps.
  - [ ] [worker] Follow early and normal closing through the last payment. Files: src/core/clock.ts, orders.ts, staff.ts, wares.ts, day report and evening screen. Account for every load, guest, plate and loss by reason. Done when: closing tests cover each holder, a waiting till and repeat entry, with only intended overnight stock and ware left. Check an early close and its report in the browser.
  - [ ] [hard] Make the long-run players use the real chains with human delays. Files: tests/unit/simulation.ts, waiting.ts, simulation*.test.ts and the day players. Measure commands per minute, waits, departures by cause and cash for solo and staffed shifts, alone and by hand. Done when: the long runs and a replayed seed finish without stranded work, with stock, ware and ledger reconciled. Record the baseline for §3 tuning.
  - [ ] [worker] Tune days 1–7 against §3 and the old results, starting with work times before patience or prices. Files: src/content, src/core/shift.ts, tasks.ts and the day player tests. Compare five seeds per day, both speeds, with the same menu and stock before and after. Done when: day 1 still serves eight, later queues improve and the handoff gives served share, waits and money for both runs.
- [ ] T59 Touch, words and the calm shift screen (with T49), 14 turns

  Cover the 28.12 review in Playtest2 §7. Also check the sideways jump on opening panels, the payment badge over the face at table 2 and the «Чай» sign away from its corner. Taps on signs do nothing. Tap areas and frames already follow silhouettes.

- [ ] T60 Kitchen art, food stages, hands, moving objects, 13 turns
- [ ] T61 The lane outside, 11 turns
- [ ] T62 Whole shifts and tuning, 4 turns
- [ ] T48 People and objects that move (RL (c)), 3 turns after T62; all 28 guest looks have clips
  - Later (playtest 2: T59, T60): A4 of `docs/Review_2026-12-27.md`.
  - Later (playtest 2: T60, T61): A6, A7, A10, A12 and A15 of the same review. C4 was fixed in T56.
  - Later (playtest 2: T60): moving objects, 30 days of clips and RL 4. Review the full cast in the final room after T62.
- [ ] T50 The other screens (RL (d)), 12 turns. Check the scrolled menu at 844×390 with pancakes and a named recipe. The top line peeks through below the tabs.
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

- T58 Ostap is done. Next is Olia. `cookWaits` in `staff.ts` gives the cook's reason to the ticket, the harness and the line at the top, which stays up while he waits for a burner, ware or the pass.
- Lev's claim (order, products, ware) is `headClaim`. The cook yields to it on setting off and on arrival. Olia's prep does not look at it yet.
- While Ostap walks to collect an order, its ticket still tells Lev to take it, and the tap is refused with «Тут уже працює Остап». T59 tickets should name him.
- At 844×390 only the first ticket shows its step without scrolling (T59).
- T58 still needs late balance, skills and fittings, and the random save stress run after these slices (Playtest2 §7).
- Five seeds, 2 s reaction, served/lost alone then by hand. Day 1 alone served all eight. Day 2 11.4/1.4 then 12.2/0.6. Day 3 11.8/1.2 then 12.6/0.4.
- Day 4 11.4/2.6 then 13/1. Day 5 11.2/3.8 then 12.4/2.6. Days 6 and 7 with pancakes both 11.6/4 then 12.6/3.
- Two tables, one burner. Most losses were in the queue, the rest at closing. The §3 paper run lost none of 12.
- T59 and T60 review notes are in Playtest2 §7. Phone checks pending, renderer provisional.
