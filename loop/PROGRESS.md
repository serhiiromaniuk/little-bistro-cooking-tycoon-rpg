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
- [ ] T06 IndexedDB primary+backup
  - [x] [worker] Prevent a stale writer from overwriting a repaired primary. Carry the observed snapshot identity through title, writer and transactional comparison, including after each successful write. Revisions alone collide when backup 1 repairs damaged primary 2. Files: src/platform/{save,writer}.ts, src/app/App.tsx, tests/unit/{save,writer,checkpoints}.test.ts, docs/Little_Bistro_Technical_Requirements_and_Tasks.md §4.2. Done when: Q14 with two connections holding different snapshots at revision 2 rejects the old writer with SaveConflictError, keeps both repaired slots intact and lets the repairing writer continue. Retain v1 migration, retry and empty-slot races.
- [x] T07 Isometric projection
- [ ] T10 Hybrid camera
  - [x] [worker] Persist overview as a view choice and derive the focused zone from the active hero's last reached cell. Toggle «Огляд» without changing actor or walks, and return to focus on any portrait tap, including the active one. Files: src/core/{state,commands}.ts, src/app/{session,App.tsx}, src/ui/Hud.tsx, src/platform/snapshot.ts, tests/unit/{commands,snapshot}.test.ts, tests/fixtures/, docs/Little_Bistro_Technical_Requirements_and_Tasks.md §4.2. Done when: paused input is rejected, v1/v2 migrate to focus, and a v3 overview round trip retains both walks and the selected hero without storing camera coordinates.
  - [x] [worker] Frame kitchen, dining and overview from projected layout bounds and HUD clearances. Retarget from the current transform over 200 ms on the existing scene loop and snap for reduced motion or initial restore. Files: src/scene/{camera,BistroScene}.ts, src/app/harness.ts, tests/unit/camera.test.ts, tests/e2e/{camera,scene,render-cap,movement,lifecycle,pause,fullscreen,viewport}.spec.ts. Done when: tests cover both profiles, interrupted switches, resize without recreation, a stationary zone during movement and correct framing on the first paused draw. Keep timed benchmarks full-room and update existing tests to open overview when they need both zones.
  - [x] [worker] Resolve taps against the last drawn camera transform, including during a switch. Give the active hero priority over overlapping stations, then use frontmost depth. In overview a foreign-zone tap prompts a portrait switch without issuing a walk. Keep the pass shared. Files: src/scene/BistroScene.ts, src/app/{session,App.tsx}, src/ui/Hud.tsx, tests/e2e/{scene,camera,render-cap,movement,lifecycle,pause}.spec.ts. Done when: real taps at both zooms select the visible target, the prompt leaves both heroes unchanged, and a same-zone tap moves only the active hero. Use in-zone routes for speed and reload tests and the shared pass for contention.
  - [x] [worker] Show one compact status per portrait and aggregate offscreen notices by urgency with stable ties. Use real idle/walking state, an icon and Ukrainian text alongside color, and allow inspection of all reasons. Files: src/app/session.ts, src/ui/{Hud.tsx,notices.ts}, src/styles/main.css, tests/unit/notices.test.ts, tests/e2e/{viewport,scene,movement}.spec.ts. Done when: two critical fixtures yield one visible alert with both reasons accessible, walking updates on departure and arrival, and controls fit at 667×320 with either inset. Reserve real heat alerts for T12.
  - [x] [worker] Exercise Q03 with 20 rapid portrait switches while both heroes walk, then tap a station during the last transition and reload in overview. Files: tests/e2e/fixtures.ts, tests/e2e/camera.spec.ts, loop/PROGRESS.md. Done when: Chromium and WebKit at both caps prove a single active hero, uninterrupted progress, correct final framing and tap ownership, and a paused overview restore. Add Q03 phone steps under Needs owner.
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
- T09: after wiring, verify Q02/Q27 on both phones with a 5 min interruption and 20 lock cycles. Check frozen tick, draws and explicit resume. Also: notification shade, app switcher, Safari back/forward (BFCache), leaving fullscreen and turning the phone 180° each pause and «Продовжити» works after each; starting with «Грати» (upright too) shows no pause. Also tap «Пауза» and «Продовжити» on both: the static frame stays on screen, stations ignore taps while paused, and «Назад» then «Продовжити» works.
- T06: on both phones (also from the Home Screen app), check that «Експорт JSON» on the «Не вдалося зберегти» screen saves a readable file. A full disk is hard to force on a phone; the screen is covered by injected faults in desktop Chromium and WebKit only.
- T06: Q11/Q12 on both phones: follow `docs/Device_Testing.md` §7 (reload, fast leave/re-entry, closing the browser after a save, 3 forced restarts between autosaves; iPhone also from the Home Screen app) and fill in its table. Covered so far only by Playwright Chromium and WebKit on the desktop.
- T07: on both phones, tap overlapping targets under zoom and check that the active hero walks to the selected target and feet track the path. Also pause, lock and reload mid-walk: the hero stays put and finishes the same route after «Продовжити». No physical device test has been run.
- T10: check kitchen, dining and overview framing, portrait switches, resize and reduced motion on both phones; tap stations at both zooms and during a switch, and in overview tap the other zone (a prompt appears, nobody walks); no physical device check has been run.
- T10: on both phones, inspect portrait status during departure and arrival and check the compact notice and controls with safe-area insets; no physical device check has been run.
- T10 Q03 on both phones: walk hero 1 to the pass and hero 2 to the cash desk, then order a long walk for each. Tap the two portraits alternately 20 times as fast as you can: exactly one stays highlighted, the camera ends on that hero's zone and neither hero stops or jumps. Repeat, tapping a station right after the last switch: only the highlighted hero goes to the station you saw under your finger. Then tap «Огляд», reload and tap «Продовжити» on the title: the game waits paused in overview with both heroes where they were (a walk may repeat its last seconds); «Продовжити» again finishes the walks. No physical device check has been run.
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21): postponed by the owner.

## Handoff

- All T10 slices are ticked; the planner reviews the parent. Phone checks, Q03 included, are under Needs owner.
- Q03 is in `tests/e2e/camera.spec.ts`. It seeds long walks with `seedSave`; tap-ordered in-zone walks (at most 2.1 s) are too short for 20 taps under parallel load.
- `gateFrames`/`holdMidSwitch`/`releaseFrames` freeze a camera transition. Release within 500 ms.
- Session walking status notifies subscribers on departure, cancellation and arrival, not every frame.
- T12 supplies real heat notices; the harness query `notice-fixture` is for browser checks only.
- Filtered Playwright runs need `--no-deps`; timing projects use `--workers=1`.
- The morning limit at tick 600 freezes walks until T16; resume drops the sub-tick remainder.
- WebGL remains provisional. Phone checks and sound are deferred.
