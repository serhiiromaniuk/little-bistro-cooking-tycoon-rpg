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
- [x] T18 Reputation dimensions/weights (contract: TR §3.3 «T18 reputation»)
- [x] T19 Tutorial story (contract: TR §3.3 «T19 growth», «T19 story»)
- [x] T20 Minimal skills graph + guest book (contract: TR §3.3 «T20 skills»)
- [x] T21 Offline cache/manifest (contract: TR §5.4 «T21»)

## R3: 0.1

- [x] T22 0.1 content: recipes, guests, items, 13 nodes, seven days (Q25 by the owner pending, Q26 with T33)
- [x] T23 First passive worker (cleaner/dishwasher via D11)
- [ ] T24 Save hardening (TR §4.2 «T24 copy and import»)
  - [ ] [worker] Make a mixed pair of slots recoverable. Today one readable slot plus one unsupported version offers Continue but every write conflicts. In src/platform/save.ts, src/app/App.tsx and src/ui/StartButtons.tsx show the problem on the title, let the player keep either copy, and require explicit confirmation to keep the readable game and discard the incompatible slot, start over or import. Recheck both slots inside the transaction, preserve the readable backup on replacement, and keep normal writes blocked until resolution. Done when save.test.ts and save-errors.spec.ts prove both slot orders, cancellation, intervening writes, and continued play after recovery.
- [x] T37 Comic story screens, starting money, light explanations
- [ ] T28 Art and controls (GDD §12, TR §5.1–5.2)
  - [ ] [worker] (free) Give the room and each station its own recognizable silhouette, wooden surfaces, pastel greens and static shadows. Files: src/scene/grayboxAtlas.ts, room and station drawing only. Preserve the atlas frame names, feet, signs and hit areas. Done when the room is readable in both focus views and overview in scene.spec.ts screenshots and taps still select the right stations on both renderers.
  - [ ] [worker] (free) Draw distinct Лев, Міра, Тарас and all five guest types for the atlas. Files: src/scene/characterArt.ts, the actor block of grayboxAtlas.ts and actor frame selection in BistroScene.ts. Keep feet and guest bubbles aligned, with distinct silhouettes at overview scale. Done when scene.spec.ts and staff.spec.ts show the right people through a walk, a seated order and a helper shift.
  - [ ] [worker] (free) Finish the four strips in src/content/comics.ts in the warm wood and pastel green style of GDD §12. Keep the story, IDs and panel counts, match the heroes across panels and make the action legible at 667×320. Done when comics.test.ts and comic.spec.ts pass and screenshots of the four strips show the pictures and text clear of the controls.
  - [ ] [worker] (free) Give the skill map and its details panel clear, readable nodes and connectors, with drawn marks for locked, available and learned states. Files: src/ui/SkillTab.tsx and its own CSS. Done when skills.spec.ts covers all 13 nodes at minimum zoom, the longest details, pan and zoom without page scroll, and reachable controls at 667×320 with side insets (Q28).
  - [ ] [worker] Add Ukrainian graphics settings on pause, with 30/60 FPS, reduced motion, opaque controls and the data-loss note. Files: src/scene/profile.ts, src/scene/game.ts, src/app/App.tsx, src/ui/PauseOverlay.tsx, src/platform/settings.ts. Persist preferences separately from the game, respect system motion by default and keep harness overrides. Done when a browser test switches modes, checks actual draws and camera motion, reloads and resumes the same save, and storage denial keeps play possible.
  - [ ] [worker] Finish the HUD, pause, title and strategy controls in src/styles/main.css and src/ui per GDD §12 and TR §5.1–5.2. Use cheap glass only on controls and navigation, with an opaque option. Resolve overlaps and clipped text, especially the pause list with four strips, a night loan beside a card and the fullscreen note. Done when viewport, fullscreen and skills specs cover both inset sides, all four landscape sizes, long text, 44 px targets and no global scrolling, with new art inside §6 budgets. Queue the real-device runs in Phone_Checks.md.
- [ ] T33 Headless 30/100-day simulations
  - [ ] [worker] (free) Extend tests/unit/simulation.ts and simulation.test.ts with genuinely different strategies at the same pace, one family-run and one hiring through D11 with the dishwasher. Reconcile cash and operating result independently, count unique payments and wages, bound stock, book and history, and account for each hero’s XP and SP from events (GDD §8). Include a short-till recovery and replay a seed to prove determinism. Done when both strategies survive 30 days and a 100-day run finishes without deadlock, with a concise comparison of results and helper work in GDD §15.

## R4: 0.2

- [ ] T25 Mise en place
- [ ] T26 Guest management tools
- [ ] T27 Fixed-slot renovation and construction
- [ ] T36 District events, weather, suppliers, breakdowns
- [ ] T29 Full seed graph except J01

## R5 + R6: depth and release

- [ ] T34 Content expansion, family lab, 15h shifts
- [ ] T35 Release candidate checks

## Owner decisions

Planners keep this section and apply it to every slice they write.

- 2026-12-25: one hero must not be able to do everything; the split between Лев (kitchen) and Міра (hall) is the point of the game. GDD §2 LOCK. New content, skills, items and staff keep both heroes needed.
- 2026-12-25: everything the player sees is in Ukrainian, with no English names or IDs.
- 2026-12-25: the game is still very raw. Go for playable depth and content first; the owner will discuss the interface and looks later, so do not spend slices on polishing them before T28.
- 2026-12-25: no support for old saves before 0.1 is released (TR §4.2). A change of the saved state only raises `SCHEMA_VERSION`.
- 2026-12-25: the story is told with comic screens, which also explain the starting money, and new mechanics get light explanations (T37).
- 2026-12-25: larger slices and shorter documents, to move faster.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- T23 and T37 reviewed. T24 needs mixed-slot recovery. T33 has two speeds of one bot, so Q26 still needs distinct strategies and XP checks.
- Browser fixtures use the real skip control. Keep the dedicated intro, replay, evening, hiring and week checks.
- Queue the T28 food, ware, work and equipment art pass after the room and actors.
- Sound and real phones are postponed. WebGL remains provisional.
