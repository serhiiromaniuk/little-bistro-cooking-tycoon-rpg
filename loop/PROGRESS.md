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
- [x] T47 Guests who differ (RL (b)), 4 turns
- [ ] T48 People and objects that move (RL (c)), 12 turns; 4 spent on heroes, cues and staff
  - [ ] [hard] Load pictures by need (RL (c) «Loading»). Heroes and object sheets first, then today's staff and looks, others when they arrive, two at a time. A new small sheet has a standing figure, front and back, of the ten guest types; it is always in memory and stands in while a look loads or fails. At most 8 look sheets in memory; drop only one nobody in the room uses. `artLoaded` and `SCENE_READY` wait only for what the first frame needs; an unready staff member stands in the same way. Files: `src/scene/art.ts`, `BistroScene.ts`, `art/game.py`. Done when: unit tests cover the choice, order and eviction; browser tests pass for a failed look, a guest who leaves before the picture is ready and a paused restore; a first visit requests no unneeded sheet.
  - [ ] [hard] Guests sit, eat and smile, for the four looks each of `student` and `grandma`: the 26 frames of RL (c), with the scene playing them for every guest phase, including the ware a guest returns, in their hand. Take the chair out of the sit pose and draw it as an object at every seat, empty ones too, terrace included. The guests of tables 3–6 now stand in one crowd: move each with the chair to their own table, facing it. Types without clips keep standing on the floor by their chair. Done when: unit tests map every guest phase to a clip, a browser test sees a guest eat, stop in a pause and hold in reduced motion, and pictures of the full larger hall at 844×390 and 667×320 show who sits where.
  - [ ] [worker] Give the 26 frames to `office`, `freelancer`, `regular` and `oksana` (10 sheets) through the same clips. Skirts, briefcase, headphones, newspaper and basket stay whole when seated and never cross the table. Inspect a strip of every clip and the seated guests in the larger hall at 844×390 and 667×320, in grey too. Done when: the art unit test asks for all clips of these looks and `python3 art/budget.py` stays within the limits; if not, cut in the order of RL "Budgets".
  - [ ] [worker] Give the 26 frames to `couple`, `gourmet`, `critic` and `taras` (10 sheets). `couple()` poses both people; they share one seat, one foot and one dish, on a bench or two chairs that suit the table. Remove the standing fallback for types without clips. Inspect strips and a hall with all ten types at 844×390 and 667×320. Done when: the art unit test asks for the 26 frames of all 28 looks and `python3 art/budget.py`, reading the real sheets instead of the student's, stays within the limits.
  - [ ] [worker] Objects move (RL (c) «Playing»): steam over hot food and pans, flame, sizzle, sink water while someone washes, the fridge and the entrance opening when used; at most 4 frames each, rendered in `art/` into one sheet, played by game ticks from the state the scene already has. Nothing plays off screen; a pause stops it and reduced motion holds the first frame. No effect may hide a heat sign, a tag or hands. Done when: a unit test maps state to effect and frame, one browser test sees the flame and the water start and stop, and you compared the kitchen at 844×390 with the style target.
  - [ ] [worker] Prove RL 4 and finish the ticket. The stress scene plays real clips with 2 heroes, 4 staff and more than 12 looks; 20 scene changes with some failed loads leave no error and no growth in textures, objects or listeners; `budget.py` or the perf summary checks the real texture sizes against 96 MB. Feet stay within one logical pixel and carried food in the mirrored hand for heroes, staff and guests. Measure frame times on this machine and fix what is slow. Done when: these browser tests pass and the seeded rooms at the four RL sizes were compared with the style target.
  - [ ] [worker] (free) Prove that nobody is ever without a picture: a headless 30-day run with all four staff (`staffedRun` in `tests/unit/simulation.ts`) feeds the state of every hero, worker and guest, with cues from `createCues`, to `playClip` every few ticks, and finds each frame in a packed sheet. It also reports which clips of `cast` were never played; explain or fix each. Only new test files and small fixes in `src/app/cues.ts` or `src/scene/motion.ts`. Done when: the test passes in under 30 s.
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

- Fixed in this review: with more than 32 sheets a paused restored game never finished loading its room. The loop now sleeps only after the first frame of a ready scene (`loopHold.ts`).
- T48: 7 slices, about 7 turns. All sheets together hold 69 MB of textures now, and 28 looks of 26 frames do not fit at once, so loading by need comes first.
- The texture projection is 94.98 of 96 MB; run `art/budget.py` after new sheets and cut in the order of RL "Budgets". `python3 art/pack.py --check` checks the packed sheets.
- T49: signs under pan tags, sink frame crosses Lev, station labels and staff captions cover heads and each other in the overview (RL (d) now removes both), third order cut off, notices and conversation over the room, dirty count needs its ware picture in the small terrace view.
- After framing or side column changes run camera, fullscreen, terrace and viewport in both browsers.
- Phone checks and renderer choice remain provisional.
