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
  - [x] [worker] Define the v1 save envelope and validate unknown data on read per TR §4.2. Include schemaVersion, contentVersion, saveRevision, UI-only savedAt and a detached GameState. Check tick/phase bounds, seed and RNG, both unique hero IDs and active hero. Files: src/platform/snapshot.ts, tests/unit/snapshot.test.ts. Done when: a JSON round trip preserves the next draw and tick, and corrupt values, missing fields and unsupported versions are rejected without mutating the input.
  - [x] [worker] Add Dexie and a fake-indexeddb test dependency. Read the primary then valid backup, distinguish empty from corrupt, and compare the observed revision inside one transaction that rotates the last valid snapshot and writes the next primary. Preserve a good backup when repairing a corrupt primary. Files: package*.json, src/platform/save.ts, tests/unit/save.test.ts. Done when: Q12–Q14 tests reopen the database after an injected abort between writes, recover a valid backup and reject a stale second connection without changing either slot.
  - [x] [worker] Serialize writes through one writer with one latest pending autosave and immutable snapshots captured at request time. Keep critical commits ordered and acknowledge them only after transaction completion. Files: src/platform/writer.ts, tests/unit/writer.test.ts. Done when: delayed writes prove no overlap, no stale overwrite, and no dropped critical commit. An aborted commit leaves the last durable state intact and retry commits it once.
  - [x] [worker] Connect the writer to src/app/session.ts and a new src/app/checkpoints.ts. Track dirty state, request a checkpoint every 20 active ticks and on each new pause reason or leave, and drain before another session starts. Files: these paths, tests/unit/checkpoints.test.ts. Done when: injected frames prove exact autosave boundaries, no writes from idle frames, pause saves between intervals, and a delayed leave cannot race a new session.
  - [x] [worker] Wire the single slot to the title and game. Files: src/app/App.tsx, src/app/session.ts, src/ui/HarnessStart.tsx, tests/e2e/{clock,lifecycle}.spec.ts. Load before enabling play, keep «Грати» for an empty slot, offer «Продовжити» or confirmed «Нова гра» for a save, and restore the HUD minute and state paused with reason restored. Keep timed benchmark runs isolated and make repeated visits in the lifecycle test choose a new game explicitly. Done when: both browsers reload an active tick, hold it until a real resume tap, and preserve the save when a new game is declined.
  - [x] [worker] Handle unavailable storage on title read in src/app/, src/ui/ and tests/e2e/save-errors.spec.ts. Block normal play, show an error and retry the read. Done when: an unavailable database cannot be mistaken for an empty slot and retry restores an existing save.
  - [x] [worker] Handle failed writes in src/app/, src/core/pause.ts, src/ui/ and tests/e2e/save-errors.spec.ts. Block resume until retry succeeds, show «Не вдалося зберегти» with JSON export. Done when: quota fault proves no silent overwrite and retry preserves the frozen state, including a failed final write.
  - [x] [worker] Handle corrupt slots and stale revisions in src/app/, src/ui/ and tests/e2e/save-errors.spec.ts. Offer reload/export on conflict and explicit restart for unreadable saves. Done when: two tabs and both-invalid fixtures prove no silent overwrite or reset.
  - [x] [worker] Exercise real IndexedDB in Chromium and WebKit. Files: tests/e2e/save.spec.ts, docs/Device_Testing.md, loop/PROGRESS.md. Done when: reload after autosave, pause and rapid leave/re-entry restores the last committed tick without catch-up, a damaged primary recovers from backup, and a timed run leaves the slot untouched. Record Q11/Q12 phone steps under Needs owner.
- [ ] T07 Isometric projection
  - [x] [worker] Build a cached four-neighbor BFS over free cells of startLayout with stable tie order and a reachable anchor on the actor's side of the pass. Files: src/core/paths.ts, tests/unit/paths.test.ts. Done when: both zones reach their anchors, paths avoid every footprint, equal routes repeat, and disconnected targets fail cleanly.
  - [x] [worker] Give both heroes saved starting cells and tick-based walks. Add typed walk and cancel commands with exclusive target reservations, atomic redirection and release on arrival or cancel. Files: src/core/{state,commands,clock,movement}.ts, src/platform/snapshot.ts, tests/unit/{clock,movement,snapshot}.test.ts. Done when: Q06 tests reject a second claimant and duplicate taps, allow crossing, and prove a validated mid-walk round trip reaches the same cell with the same timing. Migrate v1 saves to the new schema with a fixture.
  - [x] [worker] Render hero feet from core positions and driver interpolation using scene/iso.ts and stable depth ties. Wire visible target taps to walk commands with immediate feedback. Files: src/app/session.ts, src/platform/driver.ts, src/scene/{game,BistroScene}.ts, src/app/harness.ts, tests/e2e/{scene,render-cap}.spec.ts. Done when: real taps under zoom select the front target, only the active hero walks, and projected feet agree with logical positions at rest and during movement. Keep synthetic motion confined to explicit benchmark fixtures and retain the draw-rate checks.
  - [x] [worker] Exercise walking, pause and reload in both browsers and at both caps. Files: tests/e2e/{movement,pause,lifecycle,render-cap}.spec.ts. Done when: Q11 reload mid-walk restores the committed path and reservation, pause freezes a moving hero, and measured walking speed agrees across caps.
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
- T09: after wiring, verify Q02/Q27 on both phones with a 5 min interruption and 20 lock cycles. Check frozen tick, draws and explicit resume. Also: notification shade, app switcher, Safari back/forward (BFCache), leaving fullscreen and turning the phone 180° each pause and «Продовжити» works after each; starting with «Грати» (upright too) shows no pause. Also tap «Пауза» and «Продовжити» on both: the static frame stays on screen, stations ignore taps while paused, and «Назад» then «Продовжити» works.
- T06: on both phones (also from the Home Screen app), check that «Експорт JSON» on the «Не вдалося зберегти» screen saves a readable file. A full disk is hard to force on a phone; the screen is covered by injected faults in desktop Chromium and WebKit only.
- T06: Q11/Q12 on both phones: follow `docs/Device_Testing.md` §7 (reload, fast leave/re-entry, closing the browser after a save, 3 forced restarts between autosaves; iPhone also from the Home Screen app) and fill in its table. Covered so far only by Playwright Chromium and WebKit on the desktop.
- T07: on both phones, tap overlapping targets under zoom and check that the active hero walks to the selected target and feet track the path. Also pause, lock and reload mid-walk: the hero stays put and finishes the same route after «Продовжити». No physical device test has been run.
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21): postponed by the owner.

## Handoff

- T07 slices are all ticked; the parent waits for the planner. No app code changed in the last slice.
- Walk e2e: movement (reload mid-walk), pause, lifecycle (hide + reload) at 30/60 caps in both browsers; `render-cap` @timing checks 10/3 cells/s. Helpers are in `tests/e2e/fixtures.ts`.
- From the code, not asserted: resume drops the sub-tick remainder (TR §3.2), so a walking hero is redrawn up to 1/3 cell behind the paused frame. A new walk can likewise start up to 1/3 cell ahead. Change in the driver only if it shows on a phone.
- The temporary morning limit at tick 600 still freezes existing walks and rejects new ones until T16.
- Renderer and phone checks remain with the owner.
