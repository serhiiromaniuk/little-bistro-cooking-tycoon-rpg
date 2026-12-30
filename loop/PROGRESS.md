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

Since playtest 2 ([Playtest2.md](../docs/Playtest2.md)) T54–T62 come first, then T63, T48 (rest) and T50, to main turn 462. T51–T53 wait for the owner (decision of 2026-12-29 below, which wins over the numbers in `loop/PLAN.md`). The number after a ticket is its share of turns.

- [x] T45 Sharp, full-screen room and the new art pipeline (RL (a)), 6 turns
- [x] T46 Everything the player sees is drawn (RL (a) «Coverage»), 18 turns including food and two for comics
- [x] T47 Guests who differ (RL (b)), 4 turns
- [x] T54 Rules, grey layout, standing (`docs/Playtest2.md` §2, §5), 9 turns
- [x] T55 Ware is carried (`docs/Playtest2.md` §4), 8 turns
- [x] T56 Tea, eggs and toast, step by step (§3), 9 turns
- [x] T57 All other recipes, 8 turns (Playtest2 §3 «Full chains» and rule 7)
- [x] T58 Staff, breakdowns, closing, balance, 11 turns
- [x] T59 Touch, words and the calm shift screen (with T49), 8 turns

- [x] T60 Kitchen art, food stages, hands, moving objects, 12 turns

- [x] T61 The lane outside, 10 turns
- [x] T62 Whole shifts and tuning, 4 turns

- [ ] T63 Free camera (owner, 28.12), 6 turns. GDD §4, TR §3.3, Playtest2 §5, Built_Contracts «T10 focus» and «T59 touch».

  - [ ] [worker] Pan the room by a finger or mouse drag. Files: src/scene/BistroScene.ts, camera.ts, new scene gesture module. Replace pointerdown actions with a single tap on release. Keep the original hit on the drawn frame for a short tap, even mid-switch. Use CSS pixels, capture and a small slop. Once a drag starts, returning to the start still cannot tap. Clamp against the actual built floor, including either expansion. Done when: gesture and camera unit tests cover jitter, a drag from a station, a return, and all four edges at both canvas scales.
  - [ ] [worker] Pinch to zoom and pan together, and zoom under the mouse wheel. Files: src/scene/camera.ts, gesture module, BistroScene.ts. Keep the world point under the moving midpoint or cursor unless clamped. Fit the whole room at the low end and allow a close view at the high end. Rebase when fingers change, including one left after a pinch. Done when: unit tests prove the anchor, both limits, no jump with coincident fingers or a third finger, and no command from any lift order.
  - [ ] [worker] Return to the active zone with a Ukrainian button or either portrait. Files: src/ui/Hud.tsx, shift CSS, src/app/session.ts, src/scene/BistroScene.ts. Keep free framing local to the scene. A hero switch, overview or reset wins over a drag or tween. Keep the 180–250 ms transition and reduced-motion snap. Cancel captures on pause, modal, blur, pointer loss, resize and teardown. Done when: session and gesture tests cover a same-hero reset, rapid switches, interrupted taps and a fresh tap after each interruption.
  - [ ] [worker] Keep free views playable as the HUD changes. Files: src/scene/BistroScene.ts, camera.ts, src/ui/notices.ts, Hud.tsx. Preserve the chosen view across ticket and panel changes, re-clamp on resize and use what is actually visible for offscreen heat and guest notices. Keep the 8 CSS px margin, guest-to-table tap and small-place fallback. Done when: camera and touch tests prove the same point picks the same visible model at each scale, and notices follow a stove or guest out of view and back.
  - [ ] [worker] Keep signals by their places when the camera moves. Files: src/scene/BistroScene.ts, tests/e2e/first-day.spec.ts and lane-arrivals.spec.ts. Compare the tea corner, hot board, till and refused guest at 844×390 with the target. Keep the tea tag by the kettle, clear of the bin. With no board, anchor «Повна посадка» at the entrance instead of the roof. Reproduce missed counter, stove and pass taps before changing their aim. Done when: the picture play records first taps and the two signals stay by their models, clear of the HUD.
  - [ ] [worker] Keep the full pass legible while Lev works. Files: src/scene/BistroScene.ts, tests/e2e/room-signals.spec.ts. In chopping.png at 844×390 the task panel hides the right half of «→ стіл 2, 3, 4». The current check measures the screen edge before work starts. Keep the tag next to the pass and clear of the work panel, also when the camera moves. Done when: the full-pass test checks the tag against the actual panel during chopping at both sizes and after a pan, with the dishes and names still clear.
  - [ ] [worker] Prove T63 by real browser input. Files: tests/e2e/camera.spec.ts, touch.spec.ts, fixtures.ts, docs/Phone_Checks.md. Exercise touch on Chromium and WebKit and mouse drag and wheel. Start over a station, guest and other hero. Check no walk, switch, task or prompt on drag, pinch or cancellation, then tap the visible target at min, middle and max zoom. Include both sizes, economy, both expansions, HUD interception, reset, manual strokes and the existing mid-switch case. Done when: the browser checks, first-day, figures and shift HUD pass and phone checks are listed.
  - [ ] [worker] Keep panning and zooming smooth with the lane and a full room. Files: src/scene/BistroScene.ts, art.ts, street.ts, tests/e2e/render-cap.spec.ts and stress-perf.spec.ts. Profile the steady room and a moving camera, then remove repeated work on unchanged geometry or offscreen parts where measured. Keep hit tests current and street motion intact. Done when: the 60/120 Hz walks pass at both caps and the full cast meets TR §6.1 on desktop Canvas. Record both engines' frame intervals, FPS and any remaining misses in RL. Keep the phone checks provisional.

- [ ] T48 People and objects that move (RL (c)), 3 turns after T63; all 28 guest looks have clips
  - Later (playtest 2: T60, T61): A6, A7, A10, A12 and A15 of `docs/Review_2026-12-27.md`. C4 was fixed in T56.
  - Later (playtest 2: T60): moving objects, 30 days of clips and RL 4. Review the full cast in the final room after T63. In the 844×390 dining and overview pictures the guest at table 7 blends into the doorpost and the order tag sits across the bracket. Check the doorway with a guest crossing too. The menu board floats over the neighbouring roof in sky.spec.ts. Give it a visible support.
- [ ] T50 The other screens (RL (d)), 12 turns. Check the scrolled menu at 844×390 with pancakes and a named recipe. The top line peeks through below the tabs. «Великий текст» must reach these screens too; so far it scales the shift screen and the pause menu.
**Stop before sound (owner, 29.12).** Planners open no slice for T51, T52 or T53. When only they are left, the planner ticks nothing of them, writes «Sound waits for the owner» under "Needs owner" and ends with `<<LOOP:BLOCKED>>`.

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
- 2026-12-29: 50 more turns, to main turn 462, but stop before sound: do not slice T51–T53. When T50 is ticked, say so under "Needs owner" and end with BLOCKED.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Lunch guest pairs and Mira seating guests by hand: after the owner's next playtest (`docs/Playtest1.md` (a) 4).

## Handoff

- T61 and T62 reviewed. GDD §15 has the shift results. The lane uses 95.98/96 MB at projected repaint peak. Phone checks stay open.
- Desktop Canvas stress averaged 54.2 FPS in Chromium and 37.2 in WebKit. The 120 Hz walk failed twice on both engines, below 108 callbacks/s. Keep the thresholds in render-cap.spec.ts.
- T63 starts with the room pointer handler. Preserve the hit from the drawn frame and defer the command until release. The work pad has its own gesture.
- Check the tea tag by the bin and missed taps before changing the picker. In first-day.spec.ts the solo shift missed the stove at tick 2002 and the staffed shift at 5675. The staffed retry served all 20 without a miss.
- Check chopping.png for the covered pass tag. The table 7 doorway and menu board belong to T48.
