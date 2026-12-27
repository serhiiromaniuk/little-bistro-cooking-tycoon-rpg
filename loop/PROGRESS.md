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

The number after a ticket is its share of the build turns; 27 of the 100 are left for planning and corrections. Planners compare it with what is spent and shift the rest. Main turns run from 262 to 362 (`loop/PLAN.md`).

- [x] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 6 turns
- [ ] T46 Everything the player sees is drawn (RL (a) «Coverage»), 12 turns including food and two for comics
  - [ ] [hard] Draw ware and make counts visible on the furniture. In art/stations.py remove baked stacks, add a ware sheet via art/game.py and swap grayboxAtlas.ts for it in BistroScene.ts. Show clean and dirty cups and plates at the counter and sink, empty when zero, dirty ware on tables, foam and cloth at work. Keep counts legible beside the stacks. Fix Mira hiding table 1's place setting on the first morning through the art or staging, keeping feet and paths true. Done when art.test.ts covers all variants and a browser shift shows taking, returning and washing both kinds at 667×320 in grey.
  - [ ] [worker] Replace all bought decor and equipment drawings in grayboxAtlas.ts and BistroScene.ts with a decor sheet in art/game.py. Use decorSpots, keep the knife clear of food, and give the dishwasher, fittings and purchases visible homes wherever they appear. Keep the wall repaint and the window, lamps and people readable with everything owned. Done when art.test.ts checks the content IDs and decor.spec.ts shows the furnished hall after reload and sale, with no floating pieces.
  - [ ] [worker] Give containers, chalkboard and name sign their own art in art/game.py and BistroScene.ts. Keep the contents, portions, prices and Ukrainian name live. Show the dish set aside on the counter without hiding the work or clean stack. Done when the prep, shelf and decor browser cases show the boxes, a full board and the longest accepted name at 667×320 with both hall sizes.
  - [ ] [hard] Replace the last placeholders with one signals sheet via art/game.py, art.ts and BistroScene.ts. Cover bubbles, heat, patience, progress, order and departure tags, selection and hints per Style Guide. Move the pickup label clear of the selection outline and the counter and ware signs out from under tickets. Keep all state shapes, text and moving fills, leave station names until T49. Remove grayboxAtlas.ts. Done when room-signals, order-of-work and departures show the states, including all three pass spots and ready versus dirty in grey at 667×320.
  - [ ] [worker] (free) Make art/preview.py produce RL 2 contact sheets for every packed atlas, including rooms and every clip and food stage, in colour and grey at actual game size. Preserve the phone and food views. Read packed JSON and WebPs directly, restore trim offsets and feet, and paginate without shrinking. Done when a run on the committed sheets accounts for every frame once per colour mode, including the mirrored carry poses, and the 667×320 food view shows served and partial dishes on the two floor colours. Keep output in art/out/.
  - [ ] [hard] (free) Give the production title and app icons a shared original bistro motif with a small Blender set in art/title.py using render.py and the cast, without room textures. Pack the title WebP and generate all public icons, including the maskable safe area and Apple size, replacing the old SVG reference in index.html. Show it beside the live name in App.tsx and title CSS, leaving controls reachable. Done when smoke.spec.ts checks the loaded picture and play button at 667×320 and the manifest icons open offline. Keep the full interface redesign for T50.
  - [ ] [hard] Render the 16 portraits from CAST and couple() in art/people.py with 64×64 frames and the same faces as the game. Pack through art/game.py and expose the sheet to the DOM without loading it as a room texture. Use it beside the heroes in Hud.tsx and in the guest book and staff screens. Done when art.test.ts checks the cast against the portrait IDs and the browser shows the right faces and intact controls at both sizes. Leave the look choice to T47.
  - [ ] [worker] Give all 19 ingredients, 18 items and 16 dishes their own icons with the portrait sheet's DOM treatment. Render through art/game.py, reuse the food art where legible, and use the pictures in stock, shop, menu and order rows. Keep Ukrainian labels and prices. Done when art.test.ts enumerates each content ID, including family variants, and the shop and recipe browser cases show the right icons at 667×320. Next plan covers skill, status and section icons and the 17 comic panels in two batches.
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

- Turn 270 of 362. T45 used six builds. T46 has one done and eight open. Next plan adds skill, status and section icons, then comics in two batches.
- Food uses foodFrame and setFood. The three pass spots now follow the runner. Check the pickup label, counter and ware signs with orders open.
- Use art/pack.py --check and art/budget.py after the build. The trial has just 2.53 MB of texture headroom. Keep DOM art out of loadArt.
- The hall repaint uses a half-size mask and TINTED in art/rooms.py. Keep tall pieces clear of walking cells.
- Use alone('webgl') for software WebGL. Schema 80 stays. The shelf is optional behind ?shelf=1.
