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
- [ ] T46 Everything the player sees is drawn (RL (a) «Coverage»), 18 turns including food and two for comics
  - [ ] [worker] Seat the bought knife on the board beside the food, clear of the fitted blade. Move the dirty count off Lev and the sink frame, and keep the pickup, table and twin burner tags clear of one another and of the heat marks. Files: BistroScene.ts, art/decor.py if needed. Done when: decor, ware, room-signals and order-of-work browser cases show the knife with and without work, the two pans and three dishes on the pass. Check the tag and count bounds at 667×320 and 844×390.
  - [ ] [worker] Make the 16 served dishes distinct in grey at the size of a tag and on a table. Give the milk soup and cream pancakes silhouettes distinct from their bases and check the two salads and toasts. Make the empty table mat read as woven fabric instead of a plate. Files: art/food.py, stations.py, preview.py. Done when: grey sheets at actual tag and table size and the three-place pass and ware browser pictures show distinct dishes, counted clean and dirty ware and the ready triangle at 667×320.
  - [ ] [worker] (free) Draw and pack the skill, status and section icons with the existing icon sheet. Use them in SkillTab, the hero buttons and NightScreen and BistroScreen section controls, keeping words and state shapes. Add dish pictures to new-recipe cards and PrepPanel. Files: art/icons.py, art/game.py, Icon.tsx, these screens and their CSS. Done when: art.test.ts enumerates the IDs from skills, hero states and sections, and browser checks at 667×320 and 844×390 cover the longest rows, the busy HUD, the chooser and both section bars.
  - [ ] [hard] (free) Render the four intro panels in Blender with the cast and the bistro set from art/title.py, using only its materials. Set up art/comic.py and WebP output in src/ui/art/ for 960×672 panels. Use these in Comic.tsx and content/comics.ts with Ukrainian lettering overlaid in the page. Keep the other strips playable. Done when: comics.test.ts checks the intro pictures and money, and the intro plays, skips and replays at 667×320 with the same buttons and text.
  - [ ] [worker] Render the other 13 panels with the same cast and sets, remove the old SVG drawings and keep all Ukrainian sign and ledger text live, including both paths in the first-week choice. Files: art/comic.py, content/comics.ts, Comic.tsx, Comic.css, comics.test.ts and comic.spec.ts. Done when: the six strips have 17 distinct pictures, all load and fit at the four RL sizes, and replay and offline first play work. Check every panel against the style target.
  - [ ] [worker] Close the RL 2 gaps. Extend art/preview.py to include the title, app icons and comics in colour and grey at display size. Check all packed frame bounds, trim and foot points against the actual sheets in art/pack.py and art.test.ts, including clip IDs and the shared table. Inspect all contact pages and the seeded rooms at the four RL sizes, fix any clipped pictures or unreadable states. Done when: the checks and art/budget.py pass and the handoff records what can be told apart at 667×320.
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

- Main turn 282 after this plan. Six more T46 slices leave 19 turns for planning and corrections. Stay in art until T46 passes RL 2.
- The dirty count covers Lev at 844×390. At 667×320 it crosses the sink frame, and the stove marks and tags crowd each other. Check the bought knife with food and the pendulum blade.
- The name sign and board sit to the right of the hall by design. T49 needs to clear the ticket column, station names and ware counts from heroes and work, including the busy shift in portraits.spec.ts.
- Use python3 art/preview.py -- sheets for the 667×320 contact pages. The current 272 frames and 16 mirrored poses fit on 27 pages per colour mode.
- The title set uses its own materials. For the comics preserve the six strip IDs and the first-week lettering tested in comics.test.ts.
- The canvas can be 389.9375 CSS px high at 844×390. Use four browser workers and alone('webgl') for software WebGL.
- Schema 80 stays. The shelf is optional behind ?shelf=1. A missing «Продовжити» can mean an illegal seeded save.
