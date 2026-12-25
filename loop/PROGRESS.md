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
- [ ] T05 Minimal core
  - [x] [worker] Start a serializable pure GameState per TR §3.1–3.2 with day 1, morning, tick and phaseStartTick 0, hero-1 active, hero-1 and hero-2 IDs and a stored seed. Implement step and integer clock conversions at 100 ms per tick, 3 game seconds per tick, 20 ticks per minute. Step advances once in morning/service/closing and freezes in evening/night. Leave phase transitions to T16. Files: src/core/state.ts, src/core/clock.ts, tests/unit/clock.test.ts. Done when: Q01 tests step through 6000/7200/12000/18000 ticks and verify both clocks, 600 ticks for morning and a JSON round trip with no wall clock.
  - [x] [worker] Add a deterministic seeded PRNG with state in GameState and a bounded integer draw for future guest selection. Document the algorithm and seed range, handle zero and reject invalid bounds without consuming a draw. Files: src/core/rng.ts, src/core/state.ts, tests/unit/rng.test.ts. Done when: unit tests pin a known sequence, check bounds and distinct seeds, and a JSON round trip midway gives the same remaining draws and state.
  - [x] [worker] Add a pure pause controller for TR §4.1. Track independent reasons and an explicit resume latch outside the saved game. Make repeated signals idempotent, clear only the matching reason, and require a user resume after all blockers clear. Gate step on the controller. Files: src/core/pause.ts, src/core/clock.ts, tests/unit/pause.test.ts. Done when: Q02 tests freeze the entire state under manual, hidden, blur, portrait, unexpected-gap and restored pauses, including overlapping reasons, rejected early resume and exactly one tick on the next step after resume.
  - [x] [worker] Implement typed dispatch for SELECT_CHARACTER and manual pause/resume with concrete rejection reasons, changed flag and events per TR §3.1. Reject unknown heroes and gameplay commands while paused, make repeat selections harmless and leave rejected state intact. Files: src/core/commands.ts, tests/unit/commands.test.ts. Done when: unit tests replay a mixed sequence of commands, steps and seeded draws from the same initial state and compare every result and final state, including rejected commands and a resumed run.
- [ ] T09 Lifecycle controller wiring
  - [x] [worker] Add a foreground frame driver with injected monotonic timestamps per TR §3.2. Accumulate up to 250 ms per frame, step at most three times, discard debt and latch unexpected-gap above 500 ms, reset baseline and remainder on pause/resume. Files: src/platform/driver.ts, tests/unit/driver.test.ts. Done when: tests compare 30/60/120 Hz schedules over equal time, exercise 250/500/501 ms boundaries, and prove a five-minute gap and the first resumed frame add no ticks.
  - [x] [worker] Own one core session per game in src/app/ and drive it from Phaser's existing loop in src/scene/game.ts using performance.now(). Expose read-only tick, phase and pause snapshots in src/app/harness.ts and update src/ui/Hud.tsx from the core on displayed minute changes, starting at 08:30 per GDD §3. Stop at the 09:00 morning boundary (600 ticks) until T16. Files: these paths, src/ui/DevPanel.tsx, src/platform/perf.ts, tests/e2e/clock.spec.ts, tests/e2e/perf.spec.ts. Done when: both browsers show advancing ticks at both caps, the HUD changes at tick 20, a fresh visit starts a fresh session, exported tick and phase match the session and the production harness exclusion test passes.
  - [x] [worker] Wire the HUD pause button and Ukrainian «Продовжити» overlay to the controller. Stop world animation, input and draws after the last frame, reset sampler baselines, wake only on allowed resume and clean up even when leaving paused. Handle long gaps before the scene advances. Files: src/app/App.tsx, src/scene/game.ts, src/scene/BistroScene.ts, src/ui/, src/styles/, tests/e2e/pause.spec.ts, tests/e2e/scene.spec.ts. Done when: real taps in both browsers freeze tick, sprite and draw count, block station taps, resume without catch-up, and allow leave/re-entry. Update the HUD isolation test to exercise pause and resume.
  - [x] [worker] Route portrait, visibilitychange, pagehide/pageshow (including BFCache), window blur/focus, fullscreen and orientation changes through the same controller. Preserve viewport fitting and timed-run interruption counts. Treat initial fullscreen entry as startup, latch later changes, clear only matching blockers, and expose a pause hook for T06 checkpoints. Files: src/platform/viewport.ts, src/platform/lifecycle.ts, src/app/App.tsx, src/scene/game.ts, tests/e2e/{viewport,fullscreen,timed-run,pause}.spec.ts. Done when: both browsers freeze ticks and draws across overlapping interruptions, require a real resume tap after return, and still hit the correct station. Update the old automatic-resume expectations and keep the portrait-start and interrupted-export regressions.
  - [ ] [worker] Exercise Q02/Q27 on the integrated shell. Files: tests/e2e/lifecycle.spec.ts, docs/Device_Testing.md, loop/PROGRESS.md. Done when: both browsers survive 20 leave/re-entry cycles with bounded objects, textures and one game, and an injected monotonic five-minute gap freezes progress until explicit resume. Update the owner's hidden/lock steps for the live tick and resume button and list physical checks under Needs owner. T32 repeats this with saves and gameplay.
- [x] T04 Physical spike on both models (owner checks pending)
- [ ] T06 IndexedDB primary+backup
- [ ] T07 Isometric projection
- [ ] T10 Hybrid camera
- [ ] T11 Manual/passive task state
- [ ] T12 Basic cooking readiness/burn
- [ ] T32 Lifecycle/save stress suite

## R2: vertical slice

- [ ] T13 Table/customer/order state machines
- [ ] T14 Recipe steps
- [ ] T15 Cash ledger, costs, payment
- [ ] T16 Morning/service/closing/evening/night transitions
- [ ] T17 Menu, stock, shop, chalkboard
- [ ] T18 Reputation dimensions/weights
- [ ] T19 Tutorial story
- [ ] T20 Minimal skills graph + guest book
- [ ] T21 Offline cache/manifest

## R3: 0.1

- [ ] T22 0.1 content: recipes, guests, items, 13 nodes, seven days
- [ ] T23 First passive worker (cleaner/dishwasher via D11)
- [ ] T24 Save hardening
- [ ] T28 Art/audio pass
- [ ] T33 Headless 30/100-day simulations

## R4: 0.2

- [ ] T25 Mise en place
- [ ] T26 Guest management tools
- [ ] T27 Fixed-slot renovation and construction
- [ ] T36 District events, weather, suppliers, breakdowns
- [ ] T29 Full seed graph except J01

## R5 + R6: depth and release

- [ ] T34 Content expansion, family lab, 15h shifts
- [ ] T35 Release candidate checks

## Needs owner

- T04: hardware gate pending. Run the preview on iPhone 14 Plus and Pixel 10 Pro after T09, record versions and profile results, then confirm the renderer. WebGL is provisional.
- T03: on both phones, check with the dev panel that real draws stay near 60 and 30 (see TR §6.1, 60 Hz note).
- T31: follow `docs/Device_Testing.md` on both phones (profile runs, 30 min normal and stress runs for Q24, 5 min hidden, 20 lock cycles) and fill in the empty results; this also covers the T03 and T04 checks.
- T08: check safe areas, rotation, touch and browser chrome on both phones; no physical device test has been run. Also tap «Грати» on each: Pixel Chrome should go fullscreen and landscape with no note; iPhone Safari should show the Home Screen note (none when opened from the Home Screen); leave fullscreen and confirm the game still takes taps.
- T09: after wiring, verify Q02/Q27 on both phones with a 5 min interruption and 20 lock cycles. Check frozen tick, draws and explicit resume. Also: notification shade, app switcher, Safari back/forward (BFCache), leaving fullscreen and turning the phone 180° each pause and «Продовжити» works after each; starting with «Грати» (upright too) shows no pause. Also tap «Пауза» and «Продовжити» on both: the static frame stays on screen, stations ignore taps while paused, and «Назад» then «Грати» works.
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21): postponed by the owner.

## Handoff

- All lifecycle signals go through `src/platform/lifecycle.ts` (portrait via `watchViewport`) into `session.interrupt/clear`; returning always needs «Продовжити».
- Startup exceptions (first fullscreen entry, opening in portrait) are in TR §4.1.
- T06: save from `session.onPause(reason => ...)`; it fires for every new reason, also while already paused.
- Tests: `setHidden` is in `tests/e2e/fixtures.ts`; stub `requestFullscreen` before resizing, since leaving fullscreen now pauses.
- `docs/Device_Testing.md` §5–6 do not mention «Продовжити» yet; the Q02/Q27 slice updates them.
- A `vite preview` from this repo, started before the last turn's work, still held port 4318 (PID 377070) and was left running. If `test:e2e` says the port is used, check it; e2e then ran via a temporary config on 4418 with `--bypass-lock`.
- Physical checks remain under Needs owner; renderer selection is provisional. Sound is postponed.
