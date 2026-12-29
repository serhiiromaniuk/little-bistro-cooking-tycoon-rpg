# Little Bistro — Technical Requirements & Tasks

**v1.1 · 25.12.2026 · Implementation contract for coding agents**  
Related: [GDD](Little_Bistro_GDD.md) · [Roadmap](Little_Bistro_Roadmap.md). The GDD defines game behavior; this document explains how to implement it, test it, and split it into small tasks. Numbers are initial engineering budgets and acceptance targets, not results of completed tests.

## Contents

- [1. Scope, priorities and prohibited overengineering](#1-scope-priorities-and-prohibited-overengineering)
- [2. Stack and renderer choice](#2-stack-and-renderer-choice)
- [3. Architecture and minimal contracts](#3-architecture-and-minimal-contracts)
- [4. Lifecycle, pause/resume and saving (P0)](#4-lifecycle-pauseresume-and-saving-p0)
- [5. Mobile shell, rendering, audio, offline](#5-mobile-shell-rendering-audio-offline)
- [6. Performance, energy and thermal requirements](#6-performance-energy-and-thermal-requirements)
- [7. Testing alongside development](#7-testing-alongside-development)
- [8. Required acceptance matrix (QA IDs)](#8-required-acceptance-matrix-qa-ids)
- [9. Implementation backlog (ordered, executable tickets)](#9-implementation-backlog-ordered-executable-tickets)
- [10. Sample task brief for agents (copy into issue/PR)](#10-sample-task-brief-for-agents-copy-into-issuepr)
- [11. Sources / verification notes](#11-sources--verification-notes)
- [12. Final decision register / limitations](#12-final-decision-register--limitations)

## 1. Scope, priorities and prohibited overengineering

- Mobile-first, landscape, single-player, 2D isometric, static frontend. Target devices: **iPhone 14 Plus (Safari), Pixel 10 Pro (Chrome)**; record OS and browser versions when testing. PWA is optional, browser play is required. Desktop supports development and mouse control, not a separate design.
- All game logic runs on the client, with IndexedDB and offline play after the first complete load. No backend, accounts, cloud save, multiplayer, monetization, analytics, third-party runtime APIs/CDN, server simulation, or background jobs.
- Priorities: stable save/resume, touch accuracy, smooth frame pacing, low energy use, and no noticeable overheating during a shift. Zero heating cannot physically be guaranteed; §6 defines the criterion. If 60 FPS and an effect fail the gate, prefer stable 30 FPS and lower costs to a beautiful benchmark.
- No microservices, DI container, generic ECS, Redux middleware orchestration, separate domain framework, complex event sourcing/CQRS, worker pool, complex physics, navmesh, runtime shader pipeline, or custom engine without demonstrated need. No separate security workstream; save format validation, data correctness and HTTPS for PWA capabilities are stability requirements, not enterprise security.
- Code and configuration are in English; UI is in Ukrainian. One repository, one build, one active game instance. Keep libraries to a minimum; do not add a dependency when a short ordinary function suffices.

## 2. Stack and renderer choice

| Component | Baseline | Decision |
|---|---|---|
| Runtime | TypeScript strict + ES modules + Vite | SPA, static deploy, lockfile, Node LTS compatible with the chosen Vite |
| Scene | Phaser 4.3.0 (candidate) | Released 10.12.2026; 2D-only, explicit renderer after R0 |
| Alternate | Phaser 3.90.0 or Canvas 2D | Only for a reproducible problem; do not support two engines |
| UI | React + CSS | DOM overlays / strategic panels; do not use React for every sprite |
| State | Pure TS state + simple store/subscriptions | `useSyncExternalStore` or a small Zustand adapter only if needed; no two sources of truth |
| Save | IndexedDB via Dexie | Two snapshots in one DB, atomic transaction, migrations; no cloud sync |
| Audio | Phaser audio / Web Audio | One audio owner, not two contexts; gesture unlock |
| Offline | Manifest + service worker | Minimal precache of build assets; Workbox/Vite plugin only if it simplifies update flow |
| Testing | Vitest, Playwright | Core unit/integration, browser E2E, real hardware checks |
| Deploy | Static HTTPS hosting | GitHub Pages / Cloudflare Pages as examples; provider not yet fixed |

Phaser 4.3 has a new WebGL renderer, agent skills and a Canvas fallback in AUTO if WebGL creation fails [S01–S03].

- **Comparison.** Do not assume v4 or Canvas is automatically more efficient. Compare WebGL and Canvas with the same fixture in R0; pin the tested version.
- **Compatibility.** Avoid v4-only shaders, lighting, 3D and filters to keep a 2D fallback simple.
- **Choice.** Fix the renderer mode after physical measurements; keep a supported fallback in the build only if it actually passes functional tests.
- **Dependencies.** Version them in the lockfile.
- **Sizing.** Do not copy `resolution` settings from Phaser 3 into Phaser 4: v4 has a different sizing model [S04].
- **Documentation.** Agents read the pinned version's documentation; optional vendor skills are in `node_modules/phaser/skills`. Do not install an unlimited set of external agent rules.

## 3. Architecture and minimal contracts

### 3.1 Repository structure (guide)

```text
/docs/                         # three base documents, decisions/changes
/src/
  core/                        # pure TS: state, tick, commands, rules
    state.ts, clock.ts, commands.ts, rng.ts
    tasks.ts, customers.ts, cooking.ts, economy.ts
    progression.ts, staff.ts, construction.ts, events.ts
  content/                     # typed config: recipes, items, guests, skills, dialogue
  scene/                       # Phaser camera, sprites, hit testing, iso geometry
  ui/                          # React HUD, panels, skill map, menus
  platform/                    # lifecycle, persistence, audio, viewport, SW adapter
  app/                         # bootstrap and integration glue
  styles/
/public/                       # original static assets, manifest
/tests/                        # unit, integration, e2e, fixtures
/scripts/                      # content validation, headless simulation (when useful)
```

This is a map of responsibilities, not a requirement to create every file in R0.

- **Core isolation.** The gameplay core does not import Phaser, React, DOM, IndexedDB or `Date.now()`.
- **State owner.** The core is the sole owner of state; UI and scene only read it and send commands.
- **Updates.** `step` may mutate internal state in a controlled place (no deep clone on every tick); the UI receives compact immutable view snapshots on change.
- **Events.** No event bus library is needed: provide a list of events from the current tick or command for UI, audio and save.
- **Forbidden in state.** Do not store Phaser objects, functions, promises, DOM references or timers in state.

```ts
// Contract sketch, not a requirement to copy verbatim
interface GameState {
  schemaVersion: number;
  contentVersion: number;
  revision: number;
  tick: number;
  day: number;
  phase: 'morning' | 'service' | 'closing' | 'evening' | 'night';
  phaseStartTick: number;
  seed: number; // fixed at game start
  rngState: number;
  activeCharacterId: string;
  restaurant: RestaurantState;
  characters: CharacterState[]; // heroes and staff
  customers: CustomerState[];
  orders: OrderState[];
  tasks: TaskState[];
  inventory: InventoryState;
  finances: FinanceState;
  progression: ProgressionState; // XP, SP, nodes, recipe mastery, story flags
  guestBook: GuestBookState;
  dayEvents: DomainEvent[]; // bounded history, summarized at close
  settings: SettingsState;
}
interface TickResult { events: DomainEvent[]; changed: boolean; }
// step(state): advance exactly one logical tick when allowed
// dispatch(state, command): validate, apply atomically, return events/result
```

`RestaurantState` has a stable restaurantId, slot/layout, station states, table states, construction, open hours, atmosphere and reputation.

- **One restaurant.** In 1.0 there is one restaurant, not `Restaurant[]` or an unnecessary generic multi-tenant model. Domain isolation suffices for 2.0.
- **Cash.** Do not duplicate the shared cash balance across stores.
- `TaskState`: id, actorId, targetId, taskType, stage (walking/working/done/cancelled), mode (manual/passive), progress, startedTick, duration, path/segment, resource reservations.
- `StationState`: occupancy/reservation, process type, readiness/burn tick, output items.
- `OrderState`: guestId, dishId, price snapshot; order state is derived from the guest phase and available food (§3.3 «T13 orders»); a paid order is removed.
- **Inventory batches**: stable ID, ingredientId, count in integer units, unitCostMinor, expiresDay; `expiresDay` takes effect in T25 (0.2). Reservations are derived from started work and uncovered orders, not stored (§3.3 «T14 stock», «Shared ingredients»).
- **Mutations.** Resources are deducted or reserved only in the core.

Actions are simple typed commands (`SELECT_CHARACTER`, `ASSIGN_TASK`, `GESTURE_PROGRESS`, `SET_PASSIVE`, `CANCEL_TASK`, `PLACE_ORDER`, `SERVE_ORDER`, `PAY_ORDER`, `BUY_ITEM`, `ALLOCATE_SKILL`, `NEXT_PHASE` and so on).

- **Duplicates.** Identical taps on one resource within a tick cannot create two tasks or payments.
- **Validation.** Check current phase, actor, target, prerequisites, funds and reservation.
- **Rejection.** A rejected command does not change state and returns a specific reason.
- **RNG.** Persist the seed; random choices happen only in the core. Renderer/audio may have a separate decorative RNG that does not affect the outcome.
- **RNG contract.** Mulberry32 uses an unsigned 32-bit integer seed and state (0 through 4294967295 inclusive); zero is valid. Each raw draw adds `0x6D2B79F5` modulo 2³² and applies the Mulberry32 integer mixing operations. Bounded draws return an integer in `[0, bound)`, with integer bounds 1 through 2³² inclusive; rejection sampling avoids modulo bias. Invalid seeds or bounds throw, and an invalid bound does not advance state. Persist `rngState` for replay and restore.

### 3.2 Tick and time

One driver in the foreground. A `step` covers 100 ms of logical active time (10 Hz); 1 tick = 3 game seconds, 20 ticks = 1 game minute.

- **Rendering.** The visual 60 or 30 FPS is independent; positions are interpolated from the accumulator.
- **Conversion.** 6 game hours = 7200 ticks, 10 hours = 12000, 15 hours = 18000; 5 hours = 6000. A morning of 30 game minutes = 600 ticks; closing takes at most 600 ticks.
- **Check.** Verify the integer conversion in tests.
- **Night and evening.** Night and evening do not tick.
- **Time source.** A single source of time: no `setInterval` in each system, no browser timers in the core.
- **Render cap.** Even if rAF fires at 120 Hz, the render cap must be real, not just `fps.target`.

```text
on frame: if paused/hidden/not timed phase -> no step
  delta = monotonic elapsed (performance.now)
  if gap > 500ms: discard debt; pause for unexpected interruption
  accumulator += min(delta, 250ms)
  while accumulator >= 100ms, max 3 steps:
    step core; accumulator -= 100ms
  render interpolated state when frame cap allows
  emit UI updates only when meaningful values changed
```

This is a baseline to verify against, not a second loop on top of Phaser.

- **One loop.** Use Phaser's existing loop or one external driver, not both.
- **Overload.** Under overload, do not try to work through all the lost time; the UI may slow the simulation during a sustained frame drop, but never skips invariants.
- **Resume.** After a resume, set `accumulator=0` and a fresh monotonic baseline.
- **Scheduled events** run by `dueTick` and a stable ID order.
- **Tick order**: accept valid input commands → finish movement and actions → station processes → guests and orders → auto staff → phase transitions → emit and save hooks.
- **Boundary tick.** On the boundary tick, a successful serve performed before the patience expiry check counts; without a serve, the guest departs. Test this race.
- **Idempotence.** Evening statistics and closing the day are idempotent.

### 3.3 Isometry and controls

Logical world coordinates are an orthogonal grid or simple points; the isometric projection is `screenX=(x-y)*tileW/2`, `screenY=(x+y)*tileH/2`, plus the camera offset and zoom.

- **Depth sort** by `x+y`/foot position, with a stable tie ID.
- **Static art.** Floor and walls are precomposed; a character sprite has a foot anchor. What stands on the floor in the room picture is listed in `src/content/props.json`: paths and the content check treat those cells as taken, and `art/rooms.py` keeps each prop inside its own.
- **Sorting.** Do not sort everything every frame, only moving objects and changes.
- **Paths.** Fixed slots, an adjacency graph, BFS for equal costs or Dijkstra if distances differ; paths are cached after a layout change, not rebuilt every tick.
Hit areas are the silhouettes of the models, as polygons from the art data; priority: modal/HUD → frontmost silhouette → nearest silhouette within 8 CSS px. The active hero is no target, and a tap on a guest means their table (Playtest2 §5).

- **Overview.** The overview must not silently assign a task to the other hero.
- **Finished tickets.** The contracts of T07, T10 to T23, T25 to T27, T29, T34 to T37 and T39 to T47, T54 to T58 are in [Built_Contracts.md](Built_Contracts.md) under the same names; search there for the one you need.
- **Phase changes.** The core changes a timed phase at the end of the tick that reaches its boundary, so what happened on that tick still counts. A save standing on a boundary (from before closing existed) moves on at its next step.
- **Camera.** Camera zoom/tween is 180–250 ms, with no tween under reduced motion; hit testing uses the current transform, not the old one.
- **Resize.** A resize does not recreate the game instance.
- **Switching** the active hero turns manual into passive without losing normalized progress, with one gesture session; passive work generates no input.
- **Minigame.** The manual minigame is available only to the current actor at the right station.
- **Pointer events**, with capture where needed; `pointercancel` / `lostpointercapture` / blur end the gesture without a double action.
- **Touch policy.** `touch-action: none` only on the play area and gesture control; strategy panels support scroll and pinch, and zoom is not blocked globally [S19].
- **Fallback.** A tap fallback for swipe and drag.
- **Overlays.** DOM overlays do not let taps through to the world.
- **Feedback.** Every command gets immediate feedback (outline, icon or animation), however long the movement takes.

### 3.4 Content and simulation models

Typed data arrays or JSON with stable string IDs, and no custom DSL.

- **Recipes** are ordered steps with stationType, operationType, durationTicks, ingredient amounts and a readiness window. The first is always `take`: only it makes a food and takes units from the stock, at the first touch, and it promises the ware. An empty burner, board or counter starts nothing (Playtest2 §3).
- **Skills** — id, owner (father/daughter/joint), coordinates, prerequisiteIds, costs, level/event condition, typed effects (`unlock`, `modifier`, `grantAction`, `staffPermission`).
- **Effects** are computed by ordinary functions when a skill, item or state changes; no `eval`, no dynamic scripts.
- **Balance config.** One place for balance settings: rates, starting funds, pressure, prices, caps, thresholds.
- **Validation** at build and test time: unique IDs, existing references, acyclic prerequisites, reachable mandatory nodes, positive durations, valid slots, no negative costs, and every advertised unlock works.
- **Node status.** Keep built nodes and future ones distinct.

Customers are state machines; visitors are generated from the seed and the day plan.

- **Time.** They do not tick in a strategic phase.
- **Orders.** The order price is a snapshot taken on acceptance; a guest refused entry leaves no negative review; a refusal after acceptance is recorded.
- **Dishware** is a separate bounded resource. Each piece is in exactly one place: clean stack, under food, with a guest, table, hands, rack, tub, drainer or dishwasher; the sum is 8 at every tick. "Promised" is counted from unfinished food and is not a place or a saved field. A piece moves only when somebody carries it (Playtest2 §4).
- **Atomicity.** Work resources move between states atomically.
- **Guest departure.** When a guest leaves, release the table and reservations; if the dish is already made, return it to permitted stock or write it off; never duplicate it.

The economy uses integer minor units, transaction records `id`, `day`, `kind`, `amount`, `entityId`, and one validated mutation per operation.

- **Costs.** COGS and waste count only consumed resources; buying is cash flow; an equipment purchase is not COGS.
- **Ledger.** Keep the day's ledger and aggregates of earlier days; raw events do not accumulate without limit.
- **Closing the day.** `closeDay` checks `closedDayId` and applies costs, XP, reputation and wages once; the transition is atomic.
- **Night purchases** are added to the day's cash ledger.
- **New day.** `startNextDay` advances aging and the construction and day counters once.
- **Invariants.** Test invariants: inventory >=0, reserved<=available, one payment per order, one day report, staff task capability, a valid graph, reconciliation, skill costs are never negative.

## 4. Lifecycle, pause/resume and saving (P0)

### 4.1 Pause controller

A central set of reasons: `manual`, `hidden`, `blur`, `portrait`, `display-change`, `unexpected-gap`, `restored`, `storage-error`, `update-pending` (the last 2 if needed).

- **Entering pause.** A change of one reason does not clear the others; `visibilitychange` hidden, window blur, `pagehide` and fullscreen or orientation changes → pause, freeze the tick, cancel the pointer session, stop world animations, rAF rendering and audio, request a save.
- **Leaving pause.** `pageshow` (including BFCache) and focus/visible/landscape → remove only the matching reason, but keep an explicit resume latch.
- **Resume.** Resuming is allowed only after a user action, while in the foreground and in landscape.
- **Reason types.** `hidden`, `blur`, `portrait`, `storage-error` and `story` are ongoing conditions: only their matching signal clears them (a successful save retry for `storage-error`, closing the strip for `story`), and resume is rejected while any is active. `manual`, `display-change`, `unexpected-gap` and `restored` are one-off reasons that an accepted user resume clears. The controller and latch are session data, never saved.
- **Page visibility.** Keep `hidden` active while the document is hidden or a `pagehide` is awaiting `pageshow`. A visible document alone cannot clear the latter condition.
- **Display changes.** `display-change` covers leaving or re-entering fullscreen and a flip between the two landscape sides. Turns to and from portrait are `portrait`.
- **Startup.** The first fullscreen entry, requested by «Грати», is not an interruption. Neither is opening the game in portrait: it waits for landscape and starts without a resume, unless another reason arrived meanwhile.
- **Loading.** The first draws compile shaders and upload textures and can take longer than the gap limit. Until one frame has arrived within the limit, a long gap adds no ticks and does not pause.
- **Checkpoint hook.** The session reports every new reason, also while already paused, so T06 can save on each interruption.
- **Night.** Do not create a separate timer for the night phase.
- **Real interruptions.** System dialogs, locking the phone, an incoming call, multitasking and reload must be checked for real.
- **Blur.** `blur` may not mean hidden, but a conservative pause here is an explicit requirement.
- **Safety net.** Do not promise that all OS overlays fire the same events; gap detection is an extra safeguard.
- **Catch-up.** Never add offline catch-up.

MDN explicitly warns that `pagehide` / `beforeunload` are not guaranteed on mobile [S05–S07]. So the lifecycle save is best effort, and frequent checkpoints during play are the foundation. Do not rely on `beforeunload`, and do not block closing the tab.

### 4.2 Save contract

IndexedDB with one active slot and one previous valid snapshot, and separate settings only if needed.

- **Metadata.** `schemaVersion`, `contentVersion`, `saveRevision`, an optional checksum to detect accidental damage; formal validity and invariants are mandatory.
- `savedAt` is only for the UI, not for time.
- **Envelope.** `{ schemaVersion, contentVersion, saveRevision, savedAt, state }`, the current `schemaVersion` is `SCHEMA_VERSION` in `src/platform/snapshot.ts`. The versions and revision live only here, not in `GameState`. `saveRevision` starts at 1 (0 means an empty slot); `savedAt` is an ISO 8601 string. Reading rejects unknown or missing fields and reports another version separately from corrupt data. Elapsed phase ticks are at most 600 in morning and closing, 18000 in service and 0 in evening and night.
- **Old saves** (owner decision, 2026-12-25). Until 0.1 is released to players, the game reads only the current `SCHEMA_VERSION`. Raise it by one when the shape or meaning of the saved state changes, in T54–T62 with each slice that does so. An older save is then `unsupported-version`: the title says so in Ukrainian and offers a new game, and an imported file is refused. Nothing is overwritten without that tap. No migrations, no `schemaVersion <` branches, no fixtures of old saves. This wins over every other line about migrations. Validation, backup and conflict rules stay. Migrations start with the release of 0.1.
- **Snapshot contents.** The snapshot holds the phase, tick, RNG, active hero, movement and current tasks, cooking readiness, guests and patience, order states, staff, inventory batches and reservations, cash ledger, skills and XP, guest book, construction and pending day events.
- **Do not save** current pointer coordinates or visual effects; on restore, gesture progress is stable and input is neutral.
- **Camera.** Restore the camera from activeCharacter or the overview, not from a raw tween.
- **Phases.** Saving also works in morning and closing.

**A simple strategy instead of event sourcing:** one atomic transaction moves the previous snapshot to the backup and writes the new one.

- **Writer.** One writer with a latest-request queue; concurrent save requests never overwrite a newer revision with an older one.
- **Snapshot.** An immutable or structured clone taken at the commit boundary.
- **Writer queue.** The snapshot is copied when requested; its revision is assigned when written. A pending autosave is replaced by any newer request; critical commits are all written, in order. A request is acknowledged once its state or a newer one is committed. A failed write rejects the waiting requests and stops the queue, keeping it until an explicit retry.
- **Autosave**: every 2 seconds of active play while the state is dirty, plus immediately after important transactions (payment, purchase, XP/skill, transition, build start, inventory commit) and on pause/hidden.
- **Critical actions.** Actions involving money or resources need a persisted commit before they are shown as done, or a rollback or retry with the same ID; do not report a successful save before the transaction completes.
- **Frequency.** For frequent taps, do not write to disk on every raw pointermove; serialize only on milestones or every 2 s.
- Do not save a snapshot every 100 ms.
- **No journal.** Do not build an event log on top of snapshots without a demonstrated need.

Restore: load primary → validate schema and invariants → fall back to the backup → if both are invalid, say so and offer import or restart (never overwrite automatically).

- **After a restore**, pause.
- **Title.** The slot is read before play is enabled: «Грати» when empty; otherwise «Продовжити», or «Нова гра» with a confirmation. Declining writes nothing. A restored game shows its HUD time and stays paused with reason `restored`. The title reads the slot as usual. Timed benchmark sessions start fresh and neither restore nor write the slot.
- **Unreadable slots and conflicts.** If neither slot can be read, block normal play and require confirmation before replacing them with a fresh snapshot; recheck in the transaction so a concurrently repaired save is kept. A fresh random revision makes a collision with an old writer unlikely. Unsupported versions receive a distinct message. A stale revision or unreadable data during a write freezes the session and offers export or reload instead of retry.
- **Unavailable on read.** If storage cannot be opened or read, block normal play and offer a retry of the read; do not treat the slot as empty. Isolated timed benchmark runs remain available.
- **Storage error.** `QuotaExceededError` or unavailable storage → stop the game after a failed critical transaction, show «Не вдалося зберегти» (could not save), and offer retry/export.
- **Failed write.** Any failed checkpoint freezes the game with `storage-error`; the frozen state stays queued and «Продовжити» is not offered until a retry commits it. If the final write on leaving fails, the title shows the same retry/export instead of any way to play, including timed runs, and keeps that session until a retry succeeds.
- **Rollback.** An unexpected kill can roll back to the last committed revision; the R1/R6 target is no more than 2–3 seconds of ordinary gameplay under normal conditions, not an absolute OS guarantee.
- Committed critical transactions are not duplicated.
- **Persist.** Request `navigator.storage.persist()` only if supported, handle false and exceptions, and do not treat it as a guarantee [S08–S09].
- **Contexts.** A save belongs to an origin and browser context; a Safari tab and a Home Screen app may have separate storage. Verify this; export/import is the bridge.
- **Sync.** No automatic sync between phones.
- **Risk of loss.** Private mode or clearing site data can destroy progress. The UI explains this once and in Settings.

Export JSON: a human-readable envelope with version, UI date and state; import checks schema, references, ranges and migrations, shows a day/cash summary, asks to confirm the replacement, and backs up the current save before importing.

- **T24 copy and import.** «Зберегти копію» is on the title and the pause screen; an unreadable or older save can also be downloaded as it is before a new game or an opened copy replaces it; unreadable slots are not kept as a backup. «Відкрити копію» is only on the title. A chosen file goes through `readSnapshot`; a bad or older one is refused with the reason and changes nothing. A good one shows its day, cash and date, and replaces the save after a second tap in one transaction that moves the current save to the backup and rechecks the revision like any write. The title says once that clearing the browser's data deletes the game, and the game asks for `navigator.storage.persist()` at the first save.
- **Mixed slots.** If one slot is readable and the other is from an unsupported version, block play until the player explicitly keeps the readable game, starts over, or opens a copy. Either slot can be downloaded; recheck both inside the transaction and retain the readable game as backup on replacement.
- **Network.** No external downloads.
- **Two tabs.** Two tabs open at once must not silently overwrite progress: check the persisted revision and the identity of the snapshot that was read inside the transaction, and stop with a save-conflict UI; if simpler, add BroadcastChannel for a warning, without a distributed lock service.
- **Backup repair.** A damaged primary can cause a revision to be reused when the backup becomes current. Compare the validated, migrated observed snapshot with the current one inside the write transaction, even when revisions match; an empty observation only matches an empty slot. After a successful write the writer observes its own committed snapshot; a failed write retains the previous observation for retry.
- **Conflict.** Keep the current save available through export and offer to reload the fresh one.
- **Regressions**: normal reload, kill, migration, backup fallback, invalid import, stale revision, tab visibility, offline.

## 5. Mobile shell, rendering, audio, offline

### 5.1 Viewport and fullscreen

Use `viewport-fit=cover`, CSS safe areas (`env(safe-area-inset-*)`), `100dvh` with a fallback, layout based on the actual visual viewport and resize events, and keep the HUD inside safe bounds.

- **Orientation.** Landscape in both directions; portrait pauses the game and shows a rotate hint.
- **Start.** Request fullscreen only if supported and in response to a user gesture; request orientation lock after fullscreen and handle both promises.
- **API refusal.** If an API is unsupported or rejects the request, do not block the game; show the available area and optionally suggest the Home Screen PWA.
- **Hint.** If fullscreen or orientation lock is unavailable or rejected, show one short dismissible, non-modal card beside the room, without covering stations from 667×320. In the evening and at night, keep the screen to its left until dismissed. Do not promise installation. Do not show the card in standalone mode.
- **iPhone.** Do not assume generic element fullscreen works on iPhone; support is limited [S10–S12].
- **Toolbar.** Browser toolbars, dynamic viewports and system edge gestures must not cut off buttons.
- **PWA.** Use `display: standalone`, `orientation: landscape` as a hint, and a stable scope and start URL; do not promise a forced lock.
- **Test viewports.** Test landscape viewports at 667×320, 844×390, 926×428 and 915×412 CSS px. These are synthetic, not claims about particular physical viewports. Account for a smaller actual area.
- **Text.** DOM text and controls remain crisp regardless of canvas resolution.

### 5.2 Renderer and UX budget

Use one scene and camera views, with offscreen culling and no offscreen NPC rendering. Logic continues only in the foreground.

- **Assets.** Use texture atlases and pre-rendered static floors and walls; animate sprites only when visible and do not create a DOM element per sprite.
- **Effects.** Use static shadows and minimal particles; no dynamic lighting, shaders, blur, refraction, full-screen transparent layers or 3D.
- **Forbidden in the loop.** Do not call `getImageData` or take canvas screenshots in the game loop, or reload textures every shift.
- **Atlas.** Start at 1024/2048 px and choose after profiling.
- **Resolution.** Do not use native 3×/4× DPR without a cap: from T45 the canvas has the shape of the viewport and is 900 px high, or 720 to save power, at most 2000×900 ([Release_Look_UI_Sound.md](Release_Look_UI_Sound.md) (a)). The world stays 960×540 units.
- **Sizing.** Use `FIT` or equivalent, or controlled sizing with a cap; do not allocate a GPU buffer at full physical resolution [S04].
- **Quality.** Sprites must be sufficiently clear; HUD text belongs in the DOM.
- **FPS modes.** Explicitly cap 60/30 FPS modes; do not redraw the world at night, and stop the loop after a static frame on pause. Use DOM transitions only when needed.
- **Glass.** Liquid Glass-inspired CSS may use opacity, borders, gradients and transforms, not a continuous `backdrop-filter` over the active scene [S20].
- **Modes.** Support reduced motion and an opaque mode.
- **Panels.** Strategic panels use ordinary DOM; the skill map may use SVG or Canvas after measurement. Do not import a graph library without need.

UI update budget: update the clock every 0.5–1 seconds or when the displayed minute changes; update money, reputation and status on events; draw progress in canvas. React selectors must not rerender the entire app 10 or 60 times per second.

- **HUD limits.** At most 5 HUD groups, 2 visible lines of dialogue, 1 critical signal, 1 contextual panel and 1 manual gesture.
- **Touch.** Buttons, portraits and rows of the list «Місця й дії» are at least 44×44 CSS px. Places in the room own a square of at least 36 px at 844×390 and 30 at 667×320 in a zone view. The overview aims at 28; a tap on a smaller place there opens its zone and starts nothing (Playtest2 §5).
- **Loading.** Lazy-load art and audio only after core-ready, with no external runtime dependencies.

### 5.3 Audio

A Start/Resume gesture unlocks, suspends or resumes one audio context; handle autoplay rejection and keep the game usable without sound.

- **SFX.** Bundle short, compressed effects locally; allow at most 6–8 at once and do not create thousands of audio nodes or instances.
- **Priority.** Ambient loops and voice barks must not drown out critical signals.
- **Pause/hidden.** Suspend or mute and cancel active loops; resume must not play a backlog. Recover an interrupted iOS context after a gesture.
- **Settings.** Persist independent volume and mute settings; reduced sound must not remove visual information.
- **Test.** Verify that background sound actually stops, not just that `isPaused=true`.

### 5.4 Offline / static hosting

A manifest and service worker precache the core shell, fonts, initial sprites and audio, and versioned assets; use HTTPS or localhost for development.

- **First load.** The first load requires a network; show «Офлайн готово» (“Offline ready”) only after verified cache completion.
- **Offline reload.** Reloading and starting or continuing a save work without external requests.
- **Updates.** The service worker must not forcibly update an active shift: a new version waits and is offered after a safe save in the evening or night, followed by activation, reload and migrations, without mixed build assets.
- **Cache.** Keep the old active version's required cache until a safe transition.
- **Errors.** Detect failed or partial downloads, show a clear message and recover when the network returns.
- **Out of scope.** No background sync, background service logic or push notifications.
- **Hosting.** Check the static host's SPA path and asset base on the actual origin.
- **Nightly.** Run offline cache tests and old-save update fixtures nightly.
- **T21 build.** A small Vite plugin in the repo writes `sw.js` with the list of built files and a version from their content; no new dependency. Installing caches the whole list or fails and leaves the old version in charge. Navigation gets the cached `index.html`, listed files come from the cache first, and nothing else is touched. One previous version is kept in the cache, because another tab may still need its lazy chunk. Manifest and icons are our own and relative to the base; its name and short name are Ukrainian («Маленьке бістро», GDD §2). The list names `index.html` as `./`, because some hosts redirect the file name. An activated worker claims the open page, so a chunk asked for later comes from the cache. «Офлайн готово» is shown only when the worker in charge answers that every listed file is cached, fetching a missing one first; a failed download is retried on the next entry into the game, on `online` and by a button, on the title and in the pause menu. From T45 a first visit registers the worker only when its first morning can be played (RL (c) «First visit»); later visits check it on the title.
- **T21 update.** A new worker waits. The game offers it only on the title, in the evening and at night: the tap commits the save, activates the worker and reloads. No other moment reloads anything. A failed commit cancels the update. The browser looks for a new version on each page load; the evening and the night ask again. The title offers nothing while the game just left is still unwritten. A worker that takes over marks its cache and keeps only the last marked one before it, so a download never activated does not push out the version a tab still runs.
- **T21 tests.** Playwright blocks service workers by default, so other specs always test the fresh build; the offline spec turns them on. It serves the production build over loopback HTTPS in WebKit for offline play and updates, with a temporary certificate from OpenSSL. Chromium rejects the self-signed worker script, so it uses the secure localhost context. Check the actual HTTPS origin once the owner picks a host.

## 6. Performance, energy and thermal requirements

### 6.1 Budgets (initial targets, subject to R0 calibration)

| Metric | Target / acceptance |
|---|---|
| Normal render | 60 FPS cap, p50 frame interval ≤18 ms, p95 ≤25 ms in the standard scenario |
| Saver render | 30 FPS cap, p50 ≤35 ms, p95 ≤42 ms |
| Sustained FPS | 60 mode averages ≥55 rendered FPS; saver ≥28; check p95 as well as the average |
| Jank | Outside loading and explicit transitions: <1% of frame intervals >50 ms; no regular freezes >100 ms |
| Input | p95 to first visible feedback ≤100 ms, not to task completion |
| Simulation | 10 Hz; p95 core step ≤3 ms on the stress fixture; do not skip accounting events |
| Startup | Cold load to Start-ready ≤5 s on controlled Wi-Fi; cached/offline ≤2.5 s, measured on both phones |
| Initial payload | ≤5 MB transfer for core and initial art; total MVP offline cache ≤15 MB; actual gzip/Brotli transfer size |
| Canvas | At most 2000×900, 720 px high to save power (T45); not native 3× DPR |
| Textures and sound in memory | 96 MB of textures, 32 MB of decoded sound (Release_Look_UI_Sound.md) |
| Scene | 2 heroes + ≤20 simultaneous NPCs in the stress fixture; do not increase without new tests |
| Memory | No monotonic growth over three repeated 10-minute cycles; after 20 switch/pan/scene transitions, live game instances, listeners and textures return to baseline |
| Save | Dirty snapshots at intervals ≤2 s; async save write p95 target ≤100 ms; no long main-thread serialization stalls |
| Hidden | 0 gameplay ticks, active render frames or game audio after pause; no continuous polling, worker or offline catch-up |
| Thermal | At most moderate warmth; quantitative protocol in §6.3, no OS warnings, throttling or dimming attributable to the game |

16.7 ms is the entire 60 FPS frame budget, not just JavaScript [S13]. These are internal targets, not universal standards.

- **Missing API.** Mark unsupported measurements N/A and provide alternative evidence; do not invent metrics.
- **Default mode.** Choose from physical results. 60 FPS is preferred, not absolute if 30 FPS is objectively smoother or cooler and the owner agrees.
- **FPS and time.** Lower FPS must not change game time or slow manual tasks.
- **Pixel 120 Hz.** Cap at 60/30 on a 120 Hz Pixel; do not assume `fps.target` actually caps rendering, check the counter.
- **Phaser counter.** In 4.3.0 `fps.limit` skips steps and renders, but `game.loop.actualFps` counts rAF callbacks. Count actual frames with `POST_RENDER`.
- **60 Hz and a 60 cap.** In a Phaser 4.3.0 simulation with ±0.5–1 ms frame jitter, about 1% of runs hold ≈55.7 instead of 60 FPS because the cap equals the display frequency. No headroom was added: it makes intervals uneven in all runs. Check with a counter on iPhone.

### 6.2 Diagnostics (dev-only / optional local debug)

The minimal dev panel shows current mode and resolution, rendered frames versus rAF callbacks, p50/p95 frame interval, slow frames, simulation tick duration, estimated input latency, save latency, live objects, textures, active tasks, active audio count, phase and tick.

- **Samples.** Use a bounded window (e.g. 600–1800 samples), not a full day in memory.
- **Export.** Export one JSON with summary, commit/build, fixture and platform; no external telemetry.
- **Frame interval.** Measure rendered frame intervals, not just `requestAnimationFrame` count.
- **Input.** Measure from pointer input to the next visible feedback; browser instrumentation is only a proxy, supplemented by physical feel or video.
- **Timed run.** The harness start screen or `?run=<minutes>` (≤60) records whole-run and per-minute summaries without raw frames. Hidden time is not a frame and is excluded from duration; mark the run `interrupted`. Manual scenarios: [Device_Testing.md](Device_Testing.md).
- **Normal build.** Disable the dev overlay in normal builds; profile separately from thermal runs.
- **Memory.** APIs differ: use Chrome DevTools heap snapshots and corresponding Safari Web Inspector timelines [S14–S15]; use object counters and repeated-cycle tests regardless of heap API.

**Auto-tuning only if needed:** start with manual 60/30 modes and resolution profiles.

- **Saver.** If 60 stays below target for >10 s, offer Saver or automatically downgrade with hysteresis; do not continually change quality or invent a temperature from JS.
- **Bottleneck.** Measure first: GPU fill rate → lower resolution/overdraw; CPU → profile and reduce allocations/update rate; input → hit test/UI; save → smaller snapshot.
- **Do not start with** workers, a custom renderer, OffscreenCanvas or a complex adaptive algorithm.

### 6.3 Real devices: thermal / battery protocol (required)

Browsers do not provide reliable cross-platform access to case temperature, CPU/GPU thermal state or precise app-specific energy use. **Do not use synthetic temperatures, FPS as a temperature substitute, or desktop browser results as evidence of mobile energy efficiency.** Apple confirms that graphically intensive games can heat an iPhone [S16]. A manual device or connected real hardware supplied by the owner is required; otherwise the status is BLOCKED.

1. Environment: 20–24°C ambient, no sun, phone without a case or charger, about 50% brightness, auto-brightness off if possible, OS battery saver off for baseline, identical network and sound, 40–80% charge. Record actual conditions, battery health if available, OS/browser, mode and commit. Let the phone cool near baseline before each test. Do not test in a refrigerator, while charging, or artificially force overheating.
2. Control: 30 minutes on a static screen of the same game or a blank page at the same brightness; record battery delta and temperature or perceived warmth. Without an accurate meter, mark qualitative only; reproduce conditions. The control is a comparison, not an exact energy subtraction.
3. Candidate runs: R0, 10 minutes per profile on both phones, then 30 minutes for the chosen profile; R3/R6, 30 minutes of standard gameplay (2 heroes, shifts, gestures, HUD, sound) and the stress fixture (20 NPCs or the highest actually supported count, same logic). No USB charging or DevTools screencasting during thermal measurement; collect performance traces separately. Do not use a 10× stress simulation as heat evidence.
4. Record at 0/5/10/20/30 minutes: battery %, surface temperature at the same spot on the back (IR thermometer or contact sensor if available, with a consistent method), ambient, subjective cool/slightly warm/warm/hot, dimming, stutter and OS warnings. Android `adb` may provide battery/thermal readings when available; these are not case temperature and USB may skew results. On iPhone use external measurement or manual assessment; do not invent internal temperature.
5. Initial acceptance targets for a standardized 30-minute run: no OS thermal warning, sudden dimming or sustained FPS degradation; comfortable to hold, not “hot”. With a meter, **surface Δ ≤6°C and surface ≤38°C** at 20–24°C ambient are conservative design targets, not medical or official standards; battery drop ≤5 percentage points/30 min is a guide, with ≤3 pp difference from static control. Battery % is coarse: repeat disputed results twice. Without instrument data, a qualitative gate may pass only with the missing quantitative evidence explicitly stated and owner agreement; do not claim “the device does not heat up”. If limits are exceeded, profile, lower render cap/resolution/effects and repeat. Stop immediately for an OS warning or discomfort.
6. Hidden test: after 5 minutes hidden during an active day, return and verify unchanged tick and logical state, no game audio, no increase in frame count after the pause overlay finishes, and no catch-up to wall time. Also run 20 lock/foreground cycles without leaks, unexpected audio or stuck input.

Evidence template:

```text
Build/commit:             Device/OS/browser:
Mode/resolution:          Fixture/day/seed:
Ambient/brightness/charge/network:
Duration:                 FPS avg / p50 / p95 / >50ms:
Input p95:                Tick p95 / save p95:
Battery start/end:        Static-control battery delta:
Surface T0/T5/T10/T20/T30 (method):
Observed heat / dimming / warnings / stutter:
Lifecycle checks:         Evidence path (JSON/trace/photos):
Result PASS/FAIL/BLOCKED:  Changes / retest required:
```

## 7. Testing alongside development

### 7.1 Test layers

| Layer | Tool | When / why |
|---|---|---|
| Pure core | Vitest | Each rule change: ticks, inventory, economy, skills, state transitions, RNG |
| Integration | Vitest + IndexedDB test adapter/fake if needed | Save/restore, full day, transactions, migrations; also test real browser IndexedDB |
| E2E | Playwright Chromium + WebKit | Real pointer/tap flows, canvas coordinate hits, DOM, reload, offline, viewport, update |
| Device | Safari Web Inspector / Chrome DevTools, manual scenarios | Hardware input, Safari toolbar/fullscreen, audio, lifecycle, actual FPS/thermal |
| Balance | Headless runner on core | Fixed seeds, 30/100 days, family vs staff, invariants; no renderer |

Playwright emulates viewport, UA and touch; its WebKit build is not real iOS Safari [S17–S18]. Do not call a browser test an iPhone pass.

- **Real devices.** Inspect a real iPhone from a Mac with Web Inspector, and Pixel with Chrome remote debugging [S14–S15].
- **No access.** Run browser tests even without Mac/phone access; the hardware gate remains open.
- **Device farm.** Do not require Appium or a device farm: a manual hardware run with evidence is sufficient; automate if available and worthwhile.
- **Coverage.** Do not make a coverage percentage the main KPI; all P0 paths need tests that actually check the outcome.

### 7.2 Commands / fixtures

The first agent implements npm scripts: `dev`, `build`, `preview`, `typecheck`, `test` (non-watch), `test:e2e`, `validate:content`, `check` (typecheck + unit + content + build). After R2, `test:sim` runs long bot simulations from `tests/unit/simulation-{r5,team,traditions,future,regulars}.test.ts`, about 25 minutes, outside `check`. All headless players tap through `tests/unit/player.ts`: `ALONE` and `BY_HAND` react in 2 s; `QUICK` (0.5 s) is only for the paybacks and ratios tuned at that pace.

- **README.** Exact commands may change; update the README.
- **No CI.** During work run only tests for changed code; run `npm run check` once at the end of the turn. Run `npm run test:e2e` once per planner turn, not for every task.
- **Suite length.** The E2E suite takes at most 20 minutes. A test of game rules alone runs in Chromium only; anything that asks something of the engine (layout, touch, storage, offline, pause, focus, drawing art) runs in both. Walk sizes and insets on one loaded page where the state does not depend on them.
- **Production build.** Use Vite preview of a production build for E2E, not only dev/HMR.
- **Fixtures.** Include empty start, first customer, simultaneous tasks, stockout, dirty plates, day-end, prior schema, corrupt primary, staff shift, construction day 2/5, stress 20 NPC and late-game skill graph. Use stable seeds and a deterministic clock.
- **Harness build.** A separate `build:harness` build (Vite production mode plus a compile-time flag) includes test hooks, profile selection and the dev panel; use it for E2E and phone runs. The normal build excludes this code, as verified by a smoke test.
- **Short day.** `?shift=1|2` (dev server and harness build, [Playtest1](Playtest1.md) (a) 5) is the saved `devShift`, set at a new game and at each next morning; it overrides the chosen length, Day 1 and works.
- **Test-only controls** may load fixtures or step time; do not use them to replace user actions. Debug mutations are unavailable in production.
- **Artifacts.** Playwright screenshots only on failure or for a specific check, traces only on a rerun with `--trace on`; keep artifacts bounded.
- **Canvas E2E.** Tap a known fixture point using the actual transform, not just a direct `dispatch()` call.
- **Smoke.** One smoke test must complete a guest cycle through the UI.

### 7.3 Definition of Done (for each ticket)

- Implement the specific acceptance criteria; no stub or placeholder behavior in place of a feature (placeholder art is allowed only where scope says graybox).
- A new test reproduces the problem or checks the rule; relevant tests have actually run, typecheck and build pass, and there are no new console errors.
- Production-like preview opens and input and invariants are preserved. For UI/gameplay, run at least a cross-browser smoke test; for lifecycle/render/audio, run a physical test at the milestone or earlier if available.
- Save schema changes raise `SCHEMA_VERSION` (§4.2, no migrations before 0.1 release); content changes pass validation. Assess performance regressions and explain new dependencies.
- In the PR/summary: ticket ID, commands, PASS/FAIL/BLOCKED, evidence and known limitations. Do not claim tests that were not run. If acceptance needs unavailable hardware, a task may be code-complete but the gate is not PASS.

## 8. Required acceptance matrix (QA IDs)

| QA ID | Scenario | Expectation | Layer | Evidence |
|---|---|---|---|---|
| Q01 | 6000/7200/12000/18000 ticks | 5/6/10/15 game hours; 10/12/20/30 real min | Unit | unit/clock, unit/shiftLength |
| Q02 | Manual pause / hidden / blur / portrait / restored | Tick freeze; explicit resume, no catch-up | Unit + E2E + device | unit/pause, unit/session, e2e/pause; phone |
| Q03 | 20 rapid character switches during movement/gesture | One active character, correct camera, progress preserved, no duplicate tasks | E2E + device | e2e/camera, unit/tasks; phone |
| Q04 | Pointercancel, system edge, multitouch, resize | Gesture safely ends, no unintended actions, input restores | E2E + device | unit/stroke, e2e/tasks; phone |
| Q05 | Manual vs passive progress switch | Correct remaining time, resources used once, tap fallback works | Unit + E2E | unit/tasks, e2e/demo, e2e/service |
| Q06 | Two actors/workers at one station or standing cell | One reservation owner, the other waits, takes the next cell or is rejected; release on cancel; never two standing people in one cell | Unit | unit/movement, unit/staff |
| Q07 | Full guest/order flow | Seat, order, the full chain from taking products to the pass, serve, pay, dirty/returned dish carried to the rack; payment recorded once | Integration + E2E | unit/orders, e2e/skills |
| Q08 | Guest enters waiting; stockout, sold-out board | Release resources; correct reason and reputation, no phantom payment | Integration | unit/orders, unit/stock, unit/board, unit/reviews, unit/guests, e2e/auto-stop-list |
| Q09 | Serving on the last patience tick | Deterministic order; one outcome | Unit | unit/orders |
| Q10 | Dirty dishes, no plates, last cup, cancel tasks | No deadlock and no pickup without a free piece; 6 plates and 2 cups counted at every tick, through closing and reload | Integration + E2E | unit/wares, unit/stress, e2e/service |
| Q11 | Reload mid-walk, mid-gesture, heating, pending payment | Restore last committed state, no duplicate cash/XP/items | E2E + device | unit/movement, unit/snapshot, unit/late-restore, e2e/demo, e2e/cooking, e2e/temporary-repair; phone |
| Q12 | Kill app immediately after save / between autosaves | Primary/backup valid; committed transactions retained, small rollback documented | Device + fault injection | unit/save, unit/writer, unit/critical, e2e/save; phone |
| Q13 | Quota failure, invalid primary, import old/corrupt | Clear error, retry/backup, old version refused (§4.2), no silent reset | Integration + E2E | unit/save, e2e/save-errors, e2e/copy |
| Q14 | Two tabs stale revision | No silent overwrite; prompt reload/export | E2E | unit/save, e2e/save-errors |
| Q15 | End day twice / reload transition | One report, one salary/XP/reputation event, cash reconciles | Unit + E2E | unit/day, unit/critical, e2e/day |
| Q16 | Start next day twice / 5-day construction | Day count/expiry/remaining days once, 25% duration, completion one time | Unit + E2E | unit/works, unit/expiry, e2e/works, unit/terrace, e2e/terrace |
| Q17 | Skill locked/insufficient SP/joint/unlock | Correct eligibility, costs, effects, no dead nodes; no XP farm | Unit + E2E | unit/skills, unit/family, unit/respec, unit/reach, e2e/family, unit/keystones, unit/traditions, unit/futureKitchen, e2e/keystones, e2e/traditions |
| Q18 | Staff task priority, training, shift salary | Passive only, valid capability, no conflicts, correct wages | Integration | unit/staff, unit/cook, unit/waiter, unit/assistant, e2e/worker-priorities, e2e/staff, e2e/cook |
| Q19 | Buy item, sell, stock expiry, COGS vs cash | Integer money, no negative resources, report arithmetic exact | Unit + integration | unit/stock, unit/items, unit/ledger, unit/expiry, unit/dayReport, unit/suppliers, unit/breakdowns, e2e/suppliers |
| Q20 | Browser fullscreen rejected/rotate both directions | No stuck overlay, safe-area HUD visible, game usable without fullscreen | E2E + device | unit/fullscreen, e2e/fullscreen, e2e/viewport; phone |
| Q21 | Audio unlock denied / lock/unlock | Playable muted, no background audio, no piled-up cues | Browser from T51, device | T51 for the browser; owner listens on phones |
| Q22 | Offline reload after cache / offline during day | Continue/new game works after cached, no remote calls; clear first-load message | E2E + device | e2e/offline, e2e/fixtures; phone |
| Q23 | SW update mid-day, offline update interrupted | No forced reload, safe version switch after save, old save refused clearly (§4.2) | E2E | unit/offline, e2e/offline |
| Q24 | 30-min normal + stress on both devices | §6 budgets, stable pacing, no thermal warning; actual evidence | Device | phone |
| Q25 | 7-day first playtest | Clear controls/guest intent, buy upgrade, progression; notes, no blockers | Playtest | owner |
| Q26 | 30/100-day seeded simulation | Inventory/finance/order/task invariants, two viable strategies, no unbounded history | Core simulation | unit/simulation, unit/simulation-long, unit/simulation-r5, unit/simulation-pace, unit/simulation-team, unit/simulation-traditions, unit/simulation-future, unit/simulation-regulars |
| Q27 | 20 scene/strategy transitions; hidden 5 min | No active render/audio/ticks, object counts bounded, no leak | E2E + device | unit/driver, e2e/lifecycle, e2e/day, e2e/pause; phone |
| Q28 | Full skill map / long text / small landscape viewport | Pan/zoom, readable panel, tap size, no overlap; no global scrolling during gesture | E2E + device | e2e/skills, e2e/late-game, e2e/viewport; phone |
| Q29 | Late game 15h shift / earlier close / emergency recovery | Correct staff coverage, no irreversible dead-end, report and rep accurate | Integration + playtest | unit/shiftLength, unit/day, e2e/shiftLength; owner (playtest) |
| Q30 | Recipe experimentation and invalid variant | Resources spent once, valid recipe saved, invalid not listed, no rep penalty | Unit + E2E | unit/lab, unit/familyBook, e2e/lab |

**Evidence:** `unit/x` means `tests/unit/x.test.ts`; `e2e/x` means `tests/e2e/x.spec.ts` (`e2e/fixtures` is `fixtures.ts`: every browser test fails on requests to another origin). “phone” means part is visible only on a device and has not been checked ([Phone_Checks.md](Phone_Checks.md)); “owner” means an owner decision or playtest is required. `unit/simulation-r5`, `-team`, `-traditions`, `-future` and `-regulars` run only with `npm run test:sim`.

Hardware checks Q02/Q03/Q04/Q11/Q12/Q20/Q21/Q22/Q24/Q27 repeat at R1/R3/R6 as applicable; Q24 initially graybox R0 and real content R3/R6. At least one actual run on each specified model, not generic iPhone/Pixel substitute without disclosure. Record differences.

## 9. Implementation backlog (ordered, executable tickets)

Legend: P0 foundational, P1 needed for release, P2 deferred content (none yet). These are task priorities, not the defect severities of Roadmap §11. Dependencies refer to ticket IDs, partial means scoped slice from earlier release. QA IDs reference §8. Each ticket inherits Definition of Done. Deliverable is actual working code + tests, not a second design proposal. Agents may split ticket into smaller changesets without changing scope. No task requires the entire game to be implemented in one shot.

### R0 / bootstrap

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T01 P0 | — | Repo, Vite/TS, minimal shell, npm scripts, Vitest/Playwright, static preview, docs | `npm ci`, check/build/test work; Chromium/WebKit launch; clean console; README commands |
| T02 P0 | T01 | Phaser 4.3 candidate scene; Canvas/WebGL profiles, 2D-only, same art fixture, input, HUD | Same fixture outputs functional in both modes or documented fail; no engine choice based on desktop FPS |
| T03 P0 | T02 | Render cap 30/60, size profiles, dev counters, local perf summary | Counts actual draws, not only rAF; compare normal/stress; Q24 evidence harness |
| T04 P0 | T03, T08(min), T09(min), T31 | Physical spike on both models; renderer decision | R0 protocol, recorded version/profile results, at least one viable candidate; blocked if hardware unavailable |

### R1 / playground

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T05 P0 | T01 | Minimal core, deterministic clock, pause reasons, command/results, seeded RNG | Q01/Q02 (unit); 100 ms steps, no wall-clock in pure core; replay same result |
| T06 P0 | T05 | IndexedDB primary+backup, revision, autosave, explicit restore; atomic critical transactions | Q11/Q12/Q13/Q14 partial; unit fault injection; reload restores active tick; no duplicate save writers |
| T07 P0 | T02,T05 | Isometric projection, anchors, depth order, movement graph, two actor states | Q06; tap selects visible target; stable path, no physics, cancel releases; render and logical positions agree |
| T08 P0 | T01 | Mobile shell, safe viewport, fullscreen fallback, landscape pause | Q20; both rotations, rejected promise, no clipped controls; actual hardware at R0/R1 |
| T09 P0 | T05,T08 | Lifecycle controller wiring, frame/audio stop hooks, resume latch | Q02/Q27; hidden/focus/pagehide/pageshow and long gap; no offline catch-up. Restore in T06, strategy transitions in T16 |
| T10 P0 | T07,T08,T09 | Hybrid camera, active character selection, compact HUD, offscreen alert | Q03; overview does not switch actor; one critical notice; camera hits correct after rapid switch |
| T11 P0 | T05,T07,T10 | Manual/passive task state, swipe/tap minigame, handoff, cancel | Q04/Q05/Q06; normalized progress persists; same resources, no stuck gesture |
| T12 P1 | T09,T11 | Basic cooking readiness/burn, audio unlock and short cues | Q11/Q21; heat timeline stored in ticks; audio muted on pause; no autoplay requirement |

### R2 / vertical slice

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T13 P0 | T05,T07 | Table/customer/order state machines; seeded spawn; two guest types | Q07/Q08/Q09; departure cleans reservations, clear order lifecycle |
| T14 P0 | T11,T12,T13 | Recipe steps, inventory reservations, station outputs, plates and serving | Q05/Q06/Q07/Q10; no phantom food; 3 recipes, correct dish/guest matching |
| T15 P0 | T13,T14,T06 | Cash ledger, FIFO batch cost, COGS/waste, payment, purchase, basic day costs | Q07/Q15/Q19; integer money; duplicate pay rejected; recoverable state |
| T16 P0 | T05,T13,T15 | Morning/service/closing/evening/night transitions; daily report; day counter | Q01/Q15/Q16(partial); full real-time Day 1, report once, next day explicit |
| T17 P1 | T13,T14,T15 | Menu/stock, shop basics, chalkboard/stop-list/availability | Q08/Q19; informed guest refusal no reputation hit; buy item persist |
| T18 P1 | T13,T15,T17 | Reputation dimensions/weights, actionable feedback, demand baseline | Q08/Q09/Q15; no rating on absent factors; bounded demand |
| T19 P1 | T16,T18 | Tutorial story, first guest, first upgrade, XP/SP initial | Q25 partial; first 1–2 min meaningful; narrative not blocking indefinitely |
| T20 P1 | T19 | Minimal skills graph + guest book, stable IDs, locked prereq display | Q17/Q28; F01, F03, D01, D03 work; D01 purchasable on the night of Day 1; no fake advertised unlock |
| T21 P1 | T08,T06 | Offline cache/manifest, initial safe update, loading state | Q22/Q23 partial; no runtime external fetch; production HTTPS fixture |

### R3 / MVP

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T22 P1 | T13–T20 | 6–8 recipes, 12–20 ingredients, 4–5 types, 10–15 items, the 13 nodes marked 0.0.2/0.1 in GDD §8, seven-day content, non-fatal recovery (loan, recovery menu, equipment sale) | Q17/Q25/Q26, Q29 partial; content validation, recipes playable, observation facts reflect events |
| T23 P1 | T15,T20,T22 | First passive worker (cleaner/dishwasher via D11), task capability, wage, hire/assign | Q18/Q19; worker frees manual time, daily report wages, no duplicated resource |
| T24 P0 | T06,T21 | Save hardening, export/import, clear refusal of old saves, stale tab conflict, safe SW updates | Q11–Q14/Q22/Q23; all critical paths restored, no silent resets |
| T37 P1 | T19,T22 | Comic story screens, the story of the starting money, light explanations of new mechanics (GDD §11 «Comic and explanations») | Q25; a new game opens with the comic and reaches the first morning; every screen can be skipped and read again; a reload shows no seen screen; an explanation appears once, when its mechanic first matters |
| T38 P1 | T35 | Everything in the repo in English except texts the player sees | `npm run check`; Cyrillic only in game texts, their test assertions and quoted game strings |
| T39 P0 | T38 | A short developer shift `?shift=1\|2` (Playtest1 (a) 5) | Both lengths, every planned arrival before closing, speed and patience unchanged, ignored in a normal build |
| T40 P0 | T39 | The rating drives the guests (Playtest1 (a) 2) | Table in (a) 2; `npm run check` and full `npm run test:sim` with no looser limit |
| T41 P0 | T39 | Clear cooking: order of work and kitchen objects (Playtest1 (a) 6, 7) | Station preview equals the action; a first cup to payment with hints off; no «стійка» in player texts |
| T42 P1 | T41 | A day that shows its results (Playtest1 (a) 4) | Every leave reason shown; the other hero's urgent signal on the portrait; HUD fits 667×320 |
| T43 P1 | T41 | Sections open as learned and can be viewed by day (Playtest1 (a) 1, 3) | Section conditions, recipe card, read-only «Бістро» with no tick passing |
| T44 P2 | T41,T43 | Prototype: set one dish aside (Playtest1 (a) 6); replaced by the shelf of T56 | Work during heating; nothing changes with the flag off and the place empty |
| T28 P1 | T10,T12,T22 | Art/audio pass, Liquid Glass-inspired controls, safe-area and accessibility polish, settings | Q20/Q21/Q24/Q28; original assets; input & visual hierarchy; no expensive effects |

### R4 / management

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T25 P1 | T14,T20,T22 | Mise en place, expiry on existing FIFO batches, recipe mastery, prep containers, reports | Q17/Q19/Q26; first waste opens perk, batch usage correct, cost not duplicated |
| T26 P1 | T16,T18,T20,T23,T25 | Guest management tools, early close, staff learning/priority, shifts up to 10 h, work budget | Q08/Q18, Q29 partial; work coverage, actual effect, no endless patience exploit |
| T27 P1 | T16,T17,T25 | Fixed-slot renovation and construction, 5 days/−25% | Q16/Q19/Q26; valid connected layout, clear cost/duration, single completion after reload |
| T36 P1 | T16,T17,T18 | District news, local events, weather, several suppliers, station breakdowns, demand forecast data (GDD §11) | Q08/Q19/Q26; at most one major negative event per day, 3-day cooldown, forecast before effect; no external APIs |
| T29 P1 | T20,T22,T25,T26,T27,T36 | Full seed graph except J01, hidden perks, joint node J02, respec safe checks; laboratory in R5 (T34) | Q17/Q28; 27 useful seed nodes, no orphan prereqs; two currencies, joint atomic costs; lab not advertised before implemented |

### R5–R6 / depth, release

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T34 P1 | T22,T25–T29,T33 | Content expansion, family lab, 15h shifts, original art/story, graph navigation | Q25/Q28–Q30; different restaurant builds, no new performance regression; split by feature |
| T35 P0 | T24,T28,T32,T33,T34 | Release candidate checks, offline/upgrade, save compatibility (§4.2), README | Applicable automated Q checks pass, known limitations documented. Phone, sound and owner playtests remain release checks outside the loop |

### Release: look, interface, sound

Design, limits and numbered acceptance: [Release_Look_UI_Sound.md](Release_Look_UI_Sound.md), below "RL"; "RL 1" is point 1 of its release acceptance. Built in this order.

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T45 P0 | T28 | Framing, canvas, 3× sheets, art scripts, larger figures, richer room, budget trial (RL (a)) | RL 1 without orders; only the new sheets are loaded; one changed sheet is rebuilt alone with `art/out/` empty and with stale files; hall repaint and both renderers work; projected budgets hold |
| T46 P0 | T45 | Everything else drawn: food, ware, signals, decor and bought things, icons, portraits, title, comics (RL (a) «Coverage») | RL 2; dishes and clean, dirty and ready told apart in grayscale at 667×320 |
| T47 P1 | T45 | Four looks for each ordinary guest type (RL (b)) | RL 3; the type is still recognised in the smallest view |
| T48 P1 | T46,T47; the rest after T62 | Poses, clips, chairs, moving objects, loading by need (RL (c)) | RL 4; stress scene and 20 scene changes within the memory limit |
| T49 P0 | merged into T59 | Shared interface parts, the shift screen, station names on demand (RL (d)) | RL 1, RL 5, RL 6 for the shift; a new player gets from the first guest to payment with hints on |
| T50 P1 | T48,T59 | Night, «Бістро», report, title, pause, settings, comics (RL (d)) | RL 6 for every screen; each section reachable in one tap; no lost information, only moved |
| T51 P1 | T50 | Sound discussion until both agree, then the player, controls and scripts (RL (e)) | RL (e) rewritten and agreed; Q21 except on phones; pause and mute parts of RL 7 |
| T52 P1 | T51 | All effects, ambience, music, mix, listening page (RL (e)) | RL 7; every listed sound is wired to its event and has a licence note |
| T53 P0 | T45–T52, T54–T62 | Final pass: play a day and a late-game day, look at every screen, fix what falls short, README and phone checks | RL 1–9; README no longer says there is no sound; one list of what the owner should judge |
| T54 P0 | T48 (guest and person art done by 27.12) | Rules, grey layout, standing places (Playtest2 §2, §5) | Nobody shares a cell; phone framing proved before any render |
| T55 P0 | T54 | Ware is carried (§4) | 8 pieces counted at every tick, through closing and reload |
| T56 P0 | T55 | Tea, eggs and toast step by step (§3) | All three from source to pass, bad cases included |
| T57 P0 | T56 | All other recipes, prep, books, lab | Every recipe runs at both speeds |
| T58 P0 | T57 | Staff, breakdowns, closing, balance | Solo and staffed bot shifts end with nothing stranded |
| T59 P0 | T58 | Touch, words, calm shift screen (includes T49) | Whole day by taps and by keyboard |
| T60 P1 | T59 | Kitchen art, food stages, hands, moving objects | Every stage and place seen once in final art |
| T61 P1 | T60 | The lane outside | Both expansions, weather, memory, pause |
| T62 P1 | T61 | Whole shifts and tuning | 8, 12 and 20 guests played |
| T63 P1 | T62 | Free camera: swipe pan, pinch zoom (GDD §4) | Drag and pinch run no command; taps right at every zoom; browser tests on touch |

### Cross-cutting (R0 onward)

| ID / priority | Dependencies | Implement | Acceptance / evidence |
|---|---|---|---|
| T30 P0 | T01 | Test harness/fixtures, Playwright smoke | Runs on production-like preview; actual pointer actions; no fake PASS; continuous |
| T31 P0 | T02,T03 | Hardware test harness, device manual scripts, perf/thermal log template | §6 evidence; runnable on iPhone Safari and Pixel Chrome; no device available = BLOCKED |
| T32 P0 | T06,T09,T11,T30,T31 | Lifecycle/save stress suite | Q02–Q06/Q11–Q14/Q20/Q21/Q27; regression after each relevant change |
| T33 P1 | T15,T16,T18,T22,T30 | Headless 30/100-day simulations, strategy scenarios, data/invariant validation | Q19/Q26/Q29; deterministic seeds; summarize economy, no deadlock, no inflated XP |

Earliest start: T30 and T31 in R0, T32 in R1, T33 in R3. T28 starts in R3. All are repeated as content grows. T04 intentionally depends on partial mobile shell before full core. Avoid dependency cycles by implementing T08/T09 as thin shell hooks first; T09 full integration follows T05. T36 was added after T35; IDs are stable and never renumbered. T34 scope is not mandatory to finish all potential content: GDD defines feature minimum, no hard node-count release target. Additional R5 tickets should follow same schema, not bundle hundreds of changes. R7 is out-of-scope for these implementation tasks.

### Traceability: GDD → tickets → QA

| GDD | Topic | Tickets | QA |
|---|---|---|---|
| GD-01, §3 | Time and day cycle | T05, T09, T16, T26 | Q01, Q02, Q15, Q16 |
| GD-02, §4 | Space, camera, controls | T07, T08, T10 | Q03, Q04, Q06, Q20 |
| GD-03, §5 | Cooking, dishes, recipes | T11, T12, T14, T25, T34 | Q05, Q10, Q30 |
| GD-04, §6 | Guests, guest book | T13, T20, T22 | Q07, Q08, Q09 |
| GD-05, §7 | Communication, reputation, demand | T17, T18, T22, T26 | Q08, Q29 |
| GD-06, §8 | Heroes and skill tree | T19, T20, T22, T29 | Q17, Q28 |
| GD-07, §9 | Items and modifiers | T17, T22 | Q19 |
| GD-08, §9 | Staff | T23, T26 | Q18 |
| GD-09, §10 | Economy and reports | T15, T16, T25, T33 | Q15, Q19, Q26 |
| GD-10, §3 and §10 | Construction | T27 | Q16 |
| GD-11, §11 | Onboarding, events | T19, T22, T36, T37 | Q25 |
| GD-12, §12 | UX, art, audio | T10, T12, T28, T45–T53 | Q20, Q21, Q28 |

## 10. Sample task brief for agents (copy into issue/PR)

```text
Ticket: T11 — manual/passive task handoff
Read: GDD §4–5; TR §3.3, §4, Q04/Q05/Q06/Q11.
Dependencies: T05/T07/T10.
Goal: player can switch from father cutting to daughter; father completes
      remainder at passive speed, same progress and reserved ingredient.
Out of scope: all other minigames, skill tree, shaders, new framework.
Tests: normal manual completion; switch at 50%; switch back; cancel gesture;
       duplicate tap; save/reload halfway; one resource reservation.
Acceptance: real swipe/tap and portrait switch in preview, no lost progress,
            relevant unit + Chromium/WebKit E2E green; physical evidence or
            explicitly BLOCKED for hardware checks.
Deliver: changeset, test commands/results, evidence, known limitations.
```

First coding agent: R0, meaning T01–T04 with the minimal slices of T08/T09, plus T30 and T31. Do not start writing all gameplay systems at once. The owner deferred phone tests and sound. Continue R1 in the order in `loop/PROGRESS.md` with a provisional renderer. Track physical checks under Needs owner and sound under Later. A completed implementation ticket does not certify the hardware gate. Read GDD first, use the already chosen rules, do not replace them with another generic restaurant game. Never manufacture tests/reports from a design document.

## 11. Sources / verification notes

Checked 25.12.2026. Official docs and primary sources below inform engineering decisions. Project thresholds, architecture and implementation tasks are our proposed requirements, not claims that these libraries or devices guarantee performance.

- S01 [Phaser 4.3.0 release](https://phaser.io/download/release/v4.3.0) — date/version, agent support. [Release announcement](https://www.phaser.io/news/2026/12/phaser-v4-3-0-arrakis-released) describes 2D-only build entry, changes and agent skills; do not adopt 3D.
- S02 [Phaser rendering concepts](https://phaser.io/tutorials/guides/rendering-concepts) — batching, renderer differences, filters; compare on-device.
- S03 [Phaser game configuration](https://www.phaser.io/oss/docs/phaser/concepts/game) — frame cap/config, game events, AUTO fallback behavior in v4.3. [Phaser 3.90](https://phaser.io/download/release/v3.90.0) is alternate.
- S04 [Phaser Scale Manager](https://phaser.io/oss/docs/phaser/concepts/scale-manager) — scaling, v4 resolution behavior, canvas sizing.
- S05 [MDN Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) — visibility, background throttling.
- S06 [MDN pagehide](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event) — mobile lifecycle event limitations and BFCache.
- S07 [MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) — frame callbacks, refresh rates, background behavior.
- S08 [MDN storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) — persistent storage request, eviction, quota.
- S09 [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/) — Safari storage/quota/eviction, persistence support; not proof that two app contexts share data.
- S10 [MDN Fullscreen guide](https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API/Guide) — user gesture/feature handling. [WebKit issue 328773](https://bugs.webkit.org/show_bug.cgi?id=328773) documents iPhone generic fullscreen limitation; runtime support check still required.
- S11 [MDN ScreenOrientation.lock](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock) — limited availability, fullscreen-related restrictions.
- S12 [WebKit Safari 17 features](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/) — manifest/Home Screen web apps.
- S13 [web.dev Rendering performance](https://web.dev/articles/rendering-performance) — 60 FPS frame budget, pixel pipeline.
- S14 [Apple Inspecting iOS and iPadOS](https://developer.apple.com/documentation/safari-developer-tools/inspecting-ios) — remote inspection on Mac and iOS device.
- S15 [Chrome DevTools remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging) — Android browser inspection; separate thermal runs from screencast/debug overhead.
- S16 [Apple device temperature guidance](https://support.apple.com/en-us/118431) — conditions, intensive gaming, warnings; our ΔT/battery targets are separate design criteria.
- S17 [Playwright browsers](https://playwright.dev/docs/browsers) — WebKit not branded Safari.
- S18 [Playwright emulation](https://playwright.dev/docs/emulation) — simulated viewport, touch and browser parameters.
- S19 [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action) and [W3C Pointer Events](https://www.w3.org/TR/pointerevents/) — gesture cancellation, touch policies.
- S20 [Apple HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials) — glass as controls/navigation layer; use low-cost approximation.

## 12. Final decision register / limitations

Confirmed product decisions: client only, mobile landscape, 2D iso, character switch, hybrid camera, manual faster / passive autonomous, staff passive only, minimal HUD, day/night cycle, save/reload, priority thermal/stability, no enterprise security or overengineering.

- **Engineering baseline.** Chosen by the author: Phaser 4.3 candidate vs 3.90 fallback; simple store, Dexie, fixed 10 Hz ticks, 2-second dirty snapshots, static HTTPS, optional PWA, first 960×540 candidate, release gate targets and device protocol.
- **Not tested yet.** No target phone has run the game, so real FPS, battery, temperature, Safari behavior, game balance and user retention remain unverified.
- **Release blockers.** The roadmap intentionally treats those checks as blockers before release, not as facts already established.
- **Changes.** Update these requirements only with concrete evidence and a recorded rationale.
