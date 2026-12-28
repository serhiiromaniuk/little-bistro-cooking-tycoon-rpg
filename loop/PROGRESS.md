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
- [ ] T58 Staff, breakdowns, closing, balance, 11 turns
  - [x] [hard] Balance the first week and the late days at the human pace of `tests/unit/player.ts` (GDD §15 «human pace»).
  - [x] [worker] Stress the finished kitchen in `tests/unit/stress.test.ts`: 20 guests, four staff, both burners, containers and F09, with `PREP`, `QUEUE_TASK` and `SHELVE_AND_TAKE` among the random commands and a save and restore at random ticks.
- [ ] T59 Touch, words and the calm shift screen (with T49), 8 turns

  Playtest2 §5, §7 «T59» and RL (d). The defects listed in §7 belong to the slice that rebuilds that part. Check pictures at 844×390 and 667×320 against the style target. The tap rule and the frames follow silhouettes since T56.

  - [x] [hard] Take the words off the room.
  - [ ] [worker] Calm marks in the room. Remove every highlight of places, tables and people: rectangles, frames and outlines, also the next-place ones (owner, 28.12; A4 of the review). Nothing replaces them; the 2 s name identifies a thing. State pictures stay: today they cross the payer at table 2 and overlap at tables 4–6. Place order pictures, patience bars, coin, pan stages, pass dishes and departure notices clear of faces, hands, trays and each other: two heat badges cover the board, the order at table 2 covers Mira at the pass, and the pickup tag covers the tray. Bars over standing people are smaller and show below half; bars that would overlap are stacked. Done when: `room-signals.spec.ts` checks the crowded kitchen, full pass and four crowds for overlaps, and the pictures were looked at.
  - [ ] [hard] The shift screen of RL (d): the shared parts in `src/ui/` (button, icon button, chip, card, panel, toast), CSS variables, the bundled font of at most 60 KB with its licence, and the corners: one line top left that opens the day so far, «Бістро» and pause top right, portraits and «Огляд» bottom left, at most three possible actions bottom right with «+2» for more. «Назад», served and lost, «Видача n/m» and «Увага» leave the screen; one urgent signal stays. The repair panel must not cover the broken thing. This sets the quality for T50. Done when: a shift plays with it at both sizes, and RL 5 is measured in a browser test.
  - [ ] [worker] Tickets and the compact mode. Up to three orders with number, dish picture, table and patience; the first says its next step or its reason. A tap opens guest, price, substitution, warning, «Першим», «Попередити» and «Відмовити», which asks once more. More show as «+2». No ticket is cut through a line, as the second is today. What left the screen is in the pause menu or behind the top line. 667×320 and «Великий текст» use the compact form. Done when: browser tests cover one, three and five orders at both sizes and both text sizes without clipping.
  - [ ] [worker] «Місця й дії»: a plain list of every place, table and hero with its action or the reason why not, from the same core answers as a tap (`kitchenMove`, `useRejection`), rows at least 44×44, by touch, keyboard and screen reader. It opens from the shift screen, keeps the focus inside and gives it back. Done when: a unit test compares the list with what a tap does for the states of tea, eggs, ware and payment, and a browser test cooks and serves one order by keyboard through the list.
  - [ ] [worker] Hints, refusals and portraits. One line at a time, panel before message before hint, pointing at the model; when the other hero is needed, point at that portrait first. A blocked tap says why in one short line. No «Викинути» during a pickup, where it is always refused. The bell on a portrait means only that this hero is needed; the other hero's most urgent need takes at most three words, and Mira never says «Готова» with ware in her hands. Done when: `first-day.spec.ts` passes by taps at both sizes, no hint card scrolls, and a unit test covers the portrait words for food, ware, queue and break.
  - Later: a day by taps alone and a day by keyboard at both sizes and text sizes, RL 5 and RL 6 with safe edges, and merging browser tests that repeat each other (the suite takes 24 minutes), 2 turns.

- [ ] T60 Kitchen art, food stages, hands, moving objects, 12 turns
- [ ] T61 The lane outside, 10 turns
- [ ] T62 Whole shifts and tuning, 4 turns
- [ ] T63 Free camera (owner, 28.12), 6 turns. A swipe pans the room, a pinch zooms, as in ordinary mobile games; limits keep the room on screen. A drag or pinch never runs a tap command; taps, silhouettes and the HUD stay right at every zoom; the hero switch still moves the camera to the zone. Mouse drag and wheel on a computer; a button returns to the zone view.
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

- T59: the words are off the room. The next slice is the calm marks. To end T62 at 412: T59 7, T60 12, T61 10, T62 4, planners about 4. Merge, do not add.
- The camera fits model outlines, all chairs and the till (`fitRoom`). Panels and messages never move it; the first place of the work panel (`.panel-spot`) is kept free when that fits.
- At 667×320 there is no width for that: during hand work the panel covers the board and the stove. The shift screen slice should make it smaller or move it.
- The bistro's name still hangs beside the entrance, over the corner of the hall; T61 hangs it on the door. In «Огляд» it costs a tenth of the size, so the board, stove 1 and counter are under 28 px and open their zone.
- The frame of a tap crosses the table number; the frames go in the next slice.
- A picture of a mark's place: `roomSignals().boxes` has tags, bars, heat and `number-table-N`; `placeName()` and `words()` read the names.
- `test:sim` takes about 50 minutes. Nothing heavy may run beside `check`, or its long tests time out. Browser specs: at most 4 workers, or games pause by themselves and short walks are missed.
- A slice that changes work times, costs or phases must also run the browser specs that name them: `decor`, `prep`, `lab`, `recipes`, `history`, `late-game`, and for tips `keystones`.
- Under load the game clock runs on while a test looks for its tap. Use `resumeWithLooks` before a race. `awaitEggs` gives a guest Day 1 patience on any day on purpose.
- A portrait or staff wait added by the T59 hints slice has a guard: the full-kitchen run in `stress.test.ts` reads `levCall`, `miraCall`, tickets and `waitingLine`.
