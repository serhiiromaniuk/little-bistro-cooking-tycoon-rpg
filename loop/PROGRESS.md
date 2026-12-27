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

The number after a ticket is its share of the build turns; about 28 of the 100 are left for planning and corrections. Planners compare it with what is spent and shift the rest. Main turns run from 262 to 362 (`loop/PLAN.md`).

- [ ] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 7 turns
  - [ ] [hard] Let the room fill the screen: canvas and zone views by RL (a) «Framing» and «Canvas». Add «Чіткість: висока / економна» to the graphics settings and the one-way drop when slow. Files: src/scene/, src/platform/settings.ts, src/ui/PauseOverlay.tsx, HarnessStart.tsx. Done when: unit tests cover framing, size and drop; a browser test shows at least 1.08 CSS px per world unit in the kitchen without orders at 844×390 (0.77 now), no station of the zone under the HUD; render-cap and camera specs expect the automatic canvas without `?size=`, the exact one with it, and take tap points from the real canvas size.
  - [ ] [hard] Build the art as 3× WebP sheets (RL (a) «Sprites», «Files»): `art/game.py` renders a whole sheet by name at 3× and stores foot, chin and crown points; `art/pack.py` packs only the sheets of that run. `art/textures.py` needs no network when its files are there. Write the sheets of today's models to `art/sheets/`, not to `src/scene/art/`, whose loader takes every WebP there; the game changes in the next slice. Update the Style Guide's commands. Done when: the smoke spec still opens a morning, and `python3 art/pack.py --check` proves one changed sheet with `art/out/` empty and with stale files, an unknown name and an incomplete sheet, and prints art size and texture memory against the budgets.
  - [ ] [hard] Show the new sheets in the game: `pack.py` now writes to `src/scene/art/`; load Phaser atlases, crop the room and keep its colour repaint, leave the canvas atlas only what has no art yet, remove `?art=2x`, `art/sheets/` and the old files. Move first-visit worker registration and show `OfflineNote` in pause too (RL (c) «First visit»). Files: src/scene/, src/app/App.tsx, src/platform/offline.ts, src/ui/. Done when: the scene spec passes in WebGL and Canvas, decor and terrace specs pass, feet and tap areas have not moved, and every fresh install in offline.spec.ts, also for updates and schema, enters a morning first and reads the note in pause; without the scene file the load error comes first, readiness after recovery.
  - [ ] [hard] Make the people read on a phone: scale 1.05, head 1.2 times larger, 64×72 frame (RL (a) «Figures»), clearer eyes, brows, hands and hats in `art/people.py`. Put the couple into `art/preview.py`, compare line-ups before and after and fix what is lost at game size. Move bubbles, patience bars, names, carried food and tap areas to the new height. Done when: a browser test measures hero and head against the sizes of RL 1 with no orders open, and a contact sheet at the 667×320 size, in colour and grey, tells all 16 figures apart.
  - [ ] [hard] Bring the room up to the style target: brick, window, wall lamps with baked warm light, shelves, plinths, fuller corners, richer station tops, better entrance and terrace (RL (a) «Coverage», Room). Both room sizes, four floor and four wall colours. Walking lanes, seats, wall decor spots and state signs stay clear. Files: art/rooms.py, art/stations.py. Done when: the kitchen beside `style-target.jpg` shows the same materials, light and density, tests/unit/layout.test.ts and the decor spec pass, and screenshots of both rooms show free lanes and seats.
  - [ ] [hard] Prove motion and budgets on one hero and one guest before the whole cast: poses in `person()`, Lev's idle, walk and carry clips in two directions, a student's walk and sit, played in the game from distance covered (RL (c) «Making frames», «Playing»). Then project the full release as RL «Budgets» says and write the numbers there; if a limit breaks, take the listed cuts and project again until all hold. Done when: a unit test covers the frame choice, a browser test shows a pause and reduced motion holding the frame, `spriteFrame` still names the character while `spriteClip` names the frame, and the budget script prints a projection within every limit.
- [ ] T46 Everything the player sees is drawn (RL (a) «Coverage»), 10 turns: food; ware; decor and bought things; containers, chalkboard and name sign; room signals; portraits; dish, ingredient and shop icons; skill, status and section icons; comics in two
  - [ ] [worker] Render all food: 16 dishes in a 36×27 frame, raw and half-made food where it is carried. New `art/food.py` using the shared materials; remove the matching canvas drawing. Scale the work and carried sizes to the new figures. Done when: contact sheets at the 667×320 size, in colour and grey, tell all 16 dishes apart, and the service and recipes specs pass.
- [ ] T47 Guests who differ (RL (b)), 4 turns
- [ ] T48 People and objects that move (RL (c)), 12 turns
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

- The release section above is next. Builders read only the section of `docs/Release_Look_UI_Sound.md` their slice names, plus its budgets; it wins over older documents.
- Today's `art/pack.py` stops when any render is missing; the second T45 slice changes that.
- `src/scene/grayboxAtlas.ts` and `characterArt.ts` hold the old placeholders. Remove each part when its art lands.
- Schema 80, and this release does not change it. The shelf stays optional behind `?shelf=1`.
- Five figures took 12 s to render on the CPU.
