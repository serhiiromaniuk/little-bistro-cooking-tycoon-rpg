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
- [ ] T59 Touch, words and the calm shift screen (with T49), 8 turns, two left

  Playtest2 §5, §7 «T59» and RL (d). Check pictures at 844×390 and 667×320 against the style target.

  - [ ] [worker] Nothing on the shift screen is cut or lost. (1) `portraitWords` cuts a cue at three words and CSS cuts it again: at 844×390 «Зніми з п…», «Немає ч…», «Мало тер…», «Віднеси посу…». Shorten the wording at its source (`notices.ts`, `miraCall`, `levCall`) or allow two lines, at both sizes and with «Великий текст», within RL 5. (2) A tap on the till while the payer is still walking there is lost once Mira arrives: she waits for them and takes the money, in the core with a unit test. (3) The 2 s name «Стіл 1» covers the guest's face at 667×320: keep `syncPlaceName` off all faces (`keepClear`). Done when: a browser test lists every cue the content can give and finds none cut in Chromium and WebKit, and the pictures of both sizes were looked at.
  - [ ] [worker] A whole day by keyboard, and access checks (RL 5, RL 6). A browser test plays Day 1 from the title to the night with keys only, through «Місця й дії», without harness commands except the clock, as `first-day.spec.ts` does by taps; fix what blocks it. Check the shift screen, its panels and the pause at both sizes and text sizes, with safe edges: contrast, 44×44 controls, clipping, focus return, spoken names, Ukrainian only. Then merge browser tests that repeat each other: the suite has 670 tests and takes 30 minutes; the slowest files are `first-day`, `one-food`, `room-signals`, `viewport` (64 tests), `touch`, `tickets`, `fullscreen` (37). Done when: the day passes in both browsers and the suite takes at most 20 minutes with no behavior left untested; name in the commit what was merged.

- [ ] T60 Kitchen art, food stages, hands, moving objects, 12 turns

  Playtest2 §7 «T60», RL (a) and `docs/art/Style_Guide.md`. Render only what changes and compare at game size. Outlines of new models change taps: run `touch.spec.ts` after every change of a station.

  - [ ] [hard] The wet run in final art, and room for it in memory. First free the room's source and mask after `paintRoom` (`src/scene/art.ts`) and load them again only for a change of style, dropping the painted copy before that; `art/budget.py` counts this and the peak of a style change. Then A15: the dishwasher is a plain grey box. Build it as a green cabinet with a steel door that stands flush under the drainer (`DISHWASHER_SIZE` goes), with three states told apart in grey at 667×320: empty, running, clean but not unstacked. Give the sink a thin crisp rim with inner depth and draw the carried tub in the room's projection, not from the front. Done when: `budget.py` shows the memory won, a browser test sees the three states and a style change without errors, and the kitchen was compared with the style target.
  - [ ] [hard] Food stages for tea, eggs and toast, which set the quality for the rest. The tray of raw products is drawn from the front: turn it to the room's projection. In the pan, raw, ready and burnt look different (now raw and ready share one picture): clear egg white turning white, pale bread turning golden, a still and a steaming kettle. Keep the frame IDs' order of steps and let the scene choose by `stoveStage`. Pans, pots and kettles sit on the ring and match on the burner and in hands; at the tea corner two kettles and the clean stacks stay apart at 844×390. Done when: `one-food.spec.ts` follows each stage by its frame, a contact sheet in colour and grey was looked at, and stages are told apart at 667×320.
  - [ ] [worker] The same stages for the other nine dishes and the lab variants, with the tools of the slice before. Check the hot sandwich at the counter, where the clean stack hides the bread, the soup bowl beside the plates, and make the pizza lid legible at 844×390. Update RL «Coverage» counts and the budget. Done when: the art test finds every stage of every dish and variant in the sheet, and one contact sheet at game size was compared dish by dish; name the defects found in the commit.
  - [ ] [worker] A fuller kitchen and a clear pass (A7, A10). About twenty bare tiles fill the middle of the kitchen: bake a second runner by the counter, a floor drain and worn, slightly varied tiles into both room pictures, and put crates, sacks or a broom only on cells no route, standing place or container uses. On the pass three dishes touch and hang over the edge: draw them at about 0.7, spread `passSpot`, keep the pick frame on its dish. In the ten-type hall check the couple's bench, dish and both faces. Done when: a test proves the props stand on no used cell in all four rooms, three passed dishes do not overlap by their silhouettes, and the seeded rooms were compared with the style target.
  - Later: hero and cook clips (take, tray, pour, tub, stack), staff and guests with ware in hands; flame, steam, sizzle, water and fridge door in at most 4 frames; then contact sheets, the tap squares again with final art, 30 days of clips, the stress scene and 20 scene changes (RL 4).

- [ ] T61 The lane outside, 10 turns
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

- The T59 slices left 30 browser specs behind the new screen; all are repaired. After a change of the HUD, hints or wording, run every spec that reads them, not only your own: `npx playwright test /name.spec --no-deps` (a bare `cook` matches the repository path).
- Found and fixed: leaving a shift could hang the page for good (the area measured 0×0, the canvas NaN); the hint card covered «Продукти»; Lev's hours spilled out of his portrait; the room moved when the work panel opened or the clock changed its digits.
- `seedSave` removes the backup too, so a refused seed now fails loudly instead of loading an earlier game.
- `test:e2e` runs the timing tests even when others fail. In a test, give guests fixed arrivals instead of searching a seed for them.
- Run no heavy work beside `check` (7 minutes); `test:sim` takes about 50 minutes.
