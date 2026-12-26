# Little Bistro — Technical Requirements & Tasks

**v1.1 · 25.12.2026 · Implementation contract for coding agents**  
Related: [GDD](Little_Bistro_GDD.md) · [Roadmap](Little_Bistro_Roadmap.md). The GDD defines game behavior; this document explains how to implement it, test it, and split it into small tasks. Numbers are initial engineering budgets and acceptance targets, not results of completed tests.

## Contents

- [1. Scope, priorities and prohibited overengineering](#1-scope-priorities-and-prohibited-overengineering)
- [2. Stack and renderer choice](#2-stack-and-renderer-choice)
- [3. Architecture and minimal contracts](#3-architecture-and-minimal-contracts)
- [4. Lifecycle, pause/resume and saving (P0)](#4-lifecycle-pauseresume-and-saving-p0)
- [5. Mobile shell, rendering, audio, offline](#5-mobile-shell-rendering-audio-offline)
- [6. Performance, energy & thermal: вимірювані вимоги](#6-performance-energy--thermal-вимірювані-вимоги)
- [7. Тестування: одразу з розробкою, без окремого QA-монстра](#7-тестування-одразу-з-розробкою-без-окремого-qa-монстра)
- [8. Обов'язкова матриця приймання (QA IDs)](#8-обовязкова-матриця-приймання-qa-ids)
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
- **Static art.** Floor and walls are precomposed; a character sprite has a foot anchor.
- **Sorting.** Do not sort everything every frame, only moving objects and changes.
- **Paths.** Fixed slots, an adjacency graph, BFS for equal costs or Dijkstra if distances differ; paths are cached after a layout change, not rebuilt every tick.
- **Actors.** There is no collision physics, and actors may visibly pass through each other; exclusive station ownership prevents resource conflicts.
- **Movement** takes distance/speed ticks; path and progress are restored from the save, and the position is deterministic.

Hit areas are larger than small sprites; priority: modal/HUD → active character/context → frontmost eligible station/table.

- **Overview.** The overview must not silently assign a task to the other hero.
- **Finished tickets.** The contracts of T07, T10 to T23, T25 to T27, T29 and T34 to T37 are in [Built_Contracts.md](Built_Contracts.md) under the same names; search there for the one you need.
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

- **Recipes** are ordered steps with stationType, operationType, durationTicks, ingredient amounts and a readiness window.
- **Skills** — id, owner (father/daughter/joint), coordinates, prerequisiteIds, costs, level/event condition, typed effects (`unlock`, `modifier`, `grantAction`, `staffPermission`).
- **Effects** are computed by ordinary functions when a skill, item or state changes; no `eval`, no dynamic scripts.
- **Balance config.** One place for balance settings: rates, starting funds, pressure, prices, caps, thresholds.
- **Validation** at build and test time: unique IDs, existing references, acyclic prerequisites, reachable mandatory nodes, positive durations, valid slots, no negative costs, and every advertised unlock works.
- **Node status.** Keep built nodes and future ones distinct.

Customers are state machines; visitors are generated from the seed and the day plan.

- **Time.** They do not tick in a strategic phase.
- **Orders.** The order price is a snapshot taken on acceptance; a guest refused entry leaves no negative review; a refusal after acceptance is recorded.
- **Dishware** is a separate bounded resource (clean, in-use, dirty); the total is constant except for purchases and write-offs.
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
- **Old saves** (owner decision, 2026-12-25). Until 0.1 is released to players, the game reads only the current `SCHEMA_VERSION`. Raise it by one when the shape or meaning of the saved state changes. An older save is then `unsupported-version`: the title says so in Ukrainian and offers a new game, and an imported file is refused. Nothing is overwritten without that tap. No migrations, no `schemaVersion <` branches, no fixtures of old saves. This wins over every other line about migrations. Validation, backup and conflict rules stay. Migrations start with the release of 0.1.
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

### 5.1 Viewport та fullscreen

`viewport-fit=cover`, CSS safe areas (`env(safe-area-inset-*)`), `100dvh` із fallback, layout based on actual visual viewport/resize, HUD у safe bounds.

- **Орієнтація.** Landscape в обох напрямках; portrait = pause + rotate hint.
- **Start** button викликає `requestFullscreen` лише при support і user gesture; orientation lock після fullscreen, обидва promise handled.
- **Відмова API.** Якщо API не підтримує або відмовляє — не блокувати гру, показати доступну область й optional Home Screen PWA.
- **Підказка.** Якщо fullscreen або orientation lock відсутні чи відхилені — одна коротка немодальна картка з кнопкою закриття, збоку від кімнати (не перекриває станції від 667×320). Увечері й уночі, доки картку не закрито, екран стоїть ліворуч від неї. Без обіцянки встановлення. У вже запущеному з головного екрана (standalone) режимі картку не показувати.
- **iPhone.** На iPhone не припускати generic element fullscreen, підтримка обмежена [S10–S12].
- **Toolbar.** Browser toolbar, dynamic viewport, system edge gestures не повинні обрізати кнопки.
- **PWA** manifest `display: standalone`, `orientation: landscape` як hint, stable scope/start URL; не обіцяти примусовий lock.
- **Тестові viewport.** Landscape viewport tests 667×320, 844×390, 926×428, 915×412 CSS px (synthetic, не твердження про конкретні фізичні viewport). Врахувати меншу фактичну область.
- **Текст.** У DOM текст/контроли crisp незалежно від canvas resolution.

### 5.2 Renderer та UX budget

Єдина scene, camera views, offscreen culling, no offscreen rendering of NPC; логіка продовжується лише поки foreground.

- **Assets.** Atlas textures; статичні підлоги/стіни pre-rendered; sprite animation only when visible, не створювати DOM element per sprite.
- **Ефекти.** Статичні тіні, мінімум particles, без dynamic light/shader/blur/refraction, без full-screen transparent layers, без 3D.
- **Заборонено в loop.** Не робити `getImageData`/canvas screenshots в game loop; не завантажувати текстури кожну зміну.
- **Atlas.** Початковий atlas 1024/2048 px, підбирати після профілювання.
- **Роздільність.** Не використовувати нативний DPR 3×/4× без обмежень: Canvas 960×540 baseline, 1280×720 quality candidate, logical viewport scales; maintain aspect and safe layout.
- **Sizing.** `FIT`/еквівалент або controlled sizing із cap, не створювати GPU buffer на всю physical resolution [S04].
- **Якість** спрайтів має бути достатньою, тексти HUD DOM.
- **FPS modes.** 60/30 FPS modes: explicit cap, не перерисовувати world у нічній фазі, при pause зупинити loop після static frame; DOM transitions лише за потреби.
- **Скло.** Liquid Glass-inspired CSS: opacity, borders, gradients, transform; не постійний `backdrop-filter` над активною сценою [S20].
- **Режими.** Reduce motion / opaque mode.
- **Панелі.** Стратегічні панелі використовують звичайний DOM; skill map може SVG або Canvas після вимірів, не імпортувати графову бібліотеку без потреби.

UI update budget: clock раз на 0.5–1с або зміну показаної хвилини, гроші/репутація/статуси за подією, progress у canvas, React selectors не ререндерять весь app 10/60 разів на секунду.

- **Ліміти HUD.** Макс 5 груп HUD, 2 видимі репліки, 1 critical signal, 1 contextual panel, 1 manual gesture.
- **Дотик.** Interactive target 44 CSS px мінімум де можливо; якщо у загальному огляді неможливо — збільшити камеру/відкрити зону, а не робити 16 px кнопки.
- **Завантаження.** Art/audio resources lazy load лише після core-ready, без runtime external dependencies.

### 5.3 Audio

User gesture на Start/Resume unlock/suspend/resume одного audio context; обробляти відмову autoplay, гра завжди функціонує без звуку.

- **SFX** короткі, locally bundled, compressed; максимум 6–8 одночасно, не створювати тисячі audio nodes/instances.
- **Пріоритет.** Ambient loop і voice barks не повинні перекривати критичні сигнали.
- **Pause/hidden** → suspend/mute і cancel активні loops, resume не програє backlog звуків; context interruption iOS — відновити після жесту.
- **Налаштування.** Незалежні гучності, mute persist; reduced sound не забирає візуальну інформацію.
- **Перевірка.** У тестах перевірити, що фоновий звук реально припинився, не тільки `isPaused=true`.

### 5.4 Offline / static hosting

Manifest + service worker precache core shell, fonts, initial sprites/audio, versioned assets; HTTPS або localhost для dev.

- **Перше завантаження.** First load requires network, status «Офлайн готово» тільки після перевіреного cache completion.
- **Offline reload** і новий/наявний save працюють без зовнішніх requests.
- **Оновлення.** Service worker не оновлює активну зміну насильно: new version pending, пропозиція після safe save у вечір/ніч, activate/reload, migrations, без змішаних build assets.
- **Cache.** Не чистити потрібний cache старої активної версії до безпечного переходу.
- **Помилки.** Виявити failure/partial download, показати зрозуміле повідомлення; відновлення після повернення мережі.
- **Поза scope.** Немає фонового синхронізування, background service logic, push notifications.
- **Хостинг.** Static host SPA path і asset base перевірити на фактичному origin.
- **Nightly.** У nightly offline cache tests і old-save update fixtures.
- **T21 build.** A small Vite plugin in the repo writes `sw.js` with the list of built files and a version from their content; no new dependency. Installing caches the whole list or fails and leaves the old version in charge. Navigation gets the cached `index.html`, listed files come from the cache first, and nothing else is touched. One previous version is kept in the cache, because another tab may still need its lazy chunk. Manifest and icons are our own and relative to the base; its name and short name are Ukrainian («Маленьке бістро», GDD §2). The list names `index.html` as `./`, because some hosts redirect the file name. An activated worker claims the open page, so a chunk asked for later comes from the cache. «Офлайн готово» is shown only when the worker in charge answers that every listed file is cached, fetching a missing one first; a failed download is retried on the next title visit, on `online` and by a button.
- **T21 update.** A new worker waits. The game offers it only on the title, in the evening and at night: the tap commits the save, activates the worker and reloads. No other moment reloads anything. A failed commit cancels the update. The browser looks for a new version on each page load; the evening and the night ask again. The title offers nothing while the game just left is still unwritten. A worker that takes over marks its cache and keeps only the last marked one before it, so a download never activated does not push out the version a tab still runs.
- **T21 tests.** Playwright blocks service workers by default, so other specs always test the fresh build; the offline spec turns them on. It serves the production build over loopback HTTPS in WebKit for offline play and updates, with a temporary certificate from OpenSSL. Chromium rejects the self-signed worker script, so it uses the secure localhost context. Check the actual HTTPS origin once the owner picks a host.

## 6. Performance, energy & thermal: вимірювані вимоги

### 6.1 Бюджети (початкові targets, підлягають R0 калібруванню)

| Метрика | Target / acceptance |
|---|---|
| Normal render | 60 FPS cap, p50 frame interval ≤18 ms, p95 ≤25 ms у стандартному сценарії |
| Saver render | 30 FPS cap, p50 ≤35 ms, p95 ≤42 ms |
| Sustained FPS | 60 mode ≥55 rendered FPS середнє; saver ≥28; не використовувати лише середнє, перевіряти p95 |
| Jank | Поза loading/explicit transition: <1% frame intervals >50 ms; жодних регулярних >100 ms freezes |
| Input | p95 до першого видимого feedback ≤100 ms (не до завершення задачі) |
| Simulation | 10 Hz; p95 core step ≤3 ms на stress fixture; не пропускати accounting events |
| Startup | Cold load до Start-ready ≤5 s на контрольованому Wi-Fi; cached/offline ≤2.5 s, виміряти на обох телефонах |
| Initial payload | ≤5 MB transfer core + initial art; загальний offline cache MVP ≤15 MB; gzip/Brotli фактична transfer size |
| Canvas | 960×540 / 1280×720 candidate, cap; не native 3× DPR |
| Scene | 2 герої + ≤20 одночасних NPC у stress fixture; не додавати без нових тестів |
| Memory | Немає монотонного росту через 3 повторні 10-хв цикли; після 20 switch/pan/scene transitions кількість живих game instances/listeners/textures повертається до baseline |
| Save | Dirty snapshots ≤2 s інтервал; save write p95 ≤100 ms target (async); без довгих main-thread stalls при serialization |
| Hidden | 0 gameplay ticks, 0 active render frames після паузи, 0 game audio; не постійний polling, worker або offline catch-up |
| Thermal | Не більше помірного тепла; quantitative protocol §6.3, без OS warnings/throttling/dimming attributable to game |

16.7 ms — весь 60 FPS frame budget, не лише JavaScript [S13]. Це внутрішні targets, не універсальні стандарти.

- **Немає API.** Якщо пристрій не підтримує measurement API, позначити N/A та надати альтернативний evidence; не імітувати metrics.
- **Default mode** обрати за фізичними результатами. 60 FPS є бажаною ціллю, не абсолютною умовою якщо 30 FPS objectively smoother/colder й погоджений власником.
- **FPS і час.** Зменшення FPS не повинно змінювати ігровий час або робити ручні задачі повільнішими.
- **Pixel 120 Hz.** На Pixel 120 Hz cap 60/30; не припускати, що `fps.target` фактично обмежує render, перевірити лічильник.
- **Лічильник Phaser.** У 4.3.0 `fps.limit` справді пропускає step і render, але `game.loop.actualFps` рахує rAF callbacks. Фактичні кадри рахувати за подією `POST_RENDER`.
- **60 Hz і cap 60.** За симуляцією Phaser 4.3.0 із похибкою кадрів ±0.5–1 ms близько 1% запусків тримають ≈55.7 замість 60 кадрів/с, бо ліміт дорівнює частоті екрана. Запас до ліміту не додано: він робить інтервали нерівними в усіх запусках. Перевірити лічильником на iPhone.

### 6.2 Діагностика (dev-only / optional local debug)

Мінімальна dev панель: current mode/resolution, rendered frames vs rAF callbacks, p50/p95 frame interval, slow frames, simulation tick duration, input latency estimate, save latency, live objects/textures/active tasks, audio active count, phase/tick.

- **Вибірка.** Bounded sample window (напр. 600–1800 samples), не записувати весь день у memory.
- **Export.** Один export JSON із summary, commit/build, fixture, platform (без зовнішньої телеметрії).
- **Frame interval.** Вимір rendered frame interval, а не просто `requestAnimationFrame` count.
- **Input** metric від pointer до наступного видимого feedback; browser instrumentation лише proxy, фізичне відчуття/відео додатково.
- **Timed run.** У harness стартовий екран або `?run=<хвилини>` (≤60) записує підсумок за весь прогін і за кожну хвилину без raw frames; час із прихованою сторінкою не є кадром і не входить у тривалість, прогін позначається `interrupted`. Ручні сценарії — [Device_Testing.md](Device_Testing.md).
- **Normal build.** Dev overlay disabled у normal build; профілювання окремо від thermal run.
- **Memory** API різняться — під Chrome DevTools heap snapshots, у Safari Web Inspector доступні відповідні timelines [S14–S15]; object counters і repeated-cycle test незалежно від heap API.

**Авто-тюнінг тільки якщо потрібен:** спочатку ручний режим 60/30 + resolution profiles.

- **Saver.** Якщо 60 стабільно падає нижче target >10 s, можлива пропозиція перейти в Saver або auto downgrade з hysteresis; не міняти безперервно якість, не використовувати вигадану температуру з JS.
- **Bottleneck.** Спочатку виміряти bottleneck: GPU fill rate → знизити resolution/overdraw; CPU → profiling, зменшити allocations/update rate; input → hit test / UI; save → smaller snapshot.
- **Не починати з** workers, custom renderer, OffscreenCanvas або складного adaptive algorithm.

### 6.3 Реальні пристрої: thermal / battery protocol (обов'язковий)

Веббраузер не дає надійного кросплатформного доступу до температури корпусу, CPU/GPU thermal state або точного app-specific energy usage. **Не використовувати synthetic температуру, FPS як заміну температурі чи оцінку desktop browser як доказ мобільної енергоефективності.** Apple підтверджує, що графічно інтенсивні ігри можуть нагрівати iPhone [S16]. Потрібен ручний пристрій або підключений реальний hardware, який власник може надати агенту; інакше статус BLOCKED.

1. Середовище: 20–24°C ambient, без сонця, телефон без чохла, не заряджається, приблизно 50% brightness, auto-brightness off за можливості, battery saver OS off для baseline, однакові мережа/звук, рівень заряду 40–80%. Зафіксувати реальні умови, battery health (якщо доступно), OS/browser, mode, commit. Перед кожним тестом дати охолонути до близького baseline. Не тестувати в холодильнику, під зарядкою або штучно форсувати перегрів.
2. Control: 30 хв статичного екрана тієї ж гри/порожньої сторінки при тій самій яскравості, записати battery delta, температуру/відчуття. За відсутності точного вимірювача — позначити qualitative only; відтворювати умови. Контроль не є точним відніманням енергії, лише порівняння.
3. Candidate runs: R0 10 хв кожного профілю на обох phones, потім 30 хв обраного; R3/R6 30 хв стандартний gameplay (2 герої, зміни, жести, HUD, звук) і stress fixture (20 NPC або верхня реально підтримана кількість, та ж логіка). Без USB charging/DevTools screencasting під час thermal measurement; performance traces зібрати окремо. Не ганяти stress simulation у 10× speed як доказ нагрівання.
4. Запис на 0/5/10/20/30 хв: батарея %, температура поверхні в одному й тому самому місці задньої панелі (IR thermometer/contact sensor якщо є, з однаковим методом), ambient, суб'єктивно cool/slightly warm/warm/hot, screen dimming, stutter, OS warning. Android `adb` diagnostics можуть давати battery/thermal readings, якщо доступні; це не температура корпусу і USB може спотворювати результат. iPhone external measurement/manual assessment; не вигадувати внутрішню температуру.
5. Initial acceptance targets для стандартизованого 30-хв run: без OS thermal warning, раптового dimming або стійкого FPS degradation; комфортно тримати, не «hot»; з вимірювачем **Δ surface ≤6°C та surface ≤38°C** при ambient 20–24°C як консервативна проєктна ціль, не медична/офіційна норма; battery drop ≤5 percentage points/30 min як орієнтир, різниця до static control ≤3 pp. Батарея % груба, повторити спірний результат двічі. Якщо даних приладу немає — qualitative gate може пройти лише з явно позначеною відсутністю quantitative evidence і погодженням власника; не стверджувати «пристрій не гріється». Якщо перевищення — профілювати, зменшити render cap/resolution/effects, повторити. За OS warning або discomfort негайно зупинити тест.
6. Hidden test: 5 хв після згортання під час active day; повернутись, tick і логічний state незмінні, game audio відсутнє, frame count не збільшився (після завершення pause overlay), progress не наздоганяє wall time. Додатково 20 lock/foreground cycles без memory leak, unexpected audio чи stuck input.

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

## 7. Тестування: одразу з розробкою, без окремого QA-монстра

### 7.1 Test layers

| Layer | Tool | Коли / навіщо |
|---|---|---|
| Pure core | Vitest | Кожна зміна правил: ticks, inventory, economy, skills, state transitions, RNG |
| Integration | Vitest + IndexedDB test adapter/fake if needed | Save/restore, full-day, transactions, migrations; реальний браузерний IndexedDB додатково |
| E2E | Playwright Chromium + WebKit | Реальні pointer/tap flows, canvas coordinate hit, DOM, reload, offline, viewport, update |
| Device | Safari Web Inspector / Chrome DevTools, ручні сценарії | Hardware input, Safari toolbar/fullscreen, audio, lifecycle, actual FPS/thermal |
| Balance | Headless runner on core | Fixed seeds, 30/100 days, family vs staff, invariants; без renderer |

Playwright emulation задає viewport, UA, touch; WebKit build не є справжнім iOS Safari [S17–S18]. Не називати browser test «iPhone пройшов».

- **Реальні пристрої.** Реальний iPhone інспектувати з Mac через Web Inspector, Pixel через Chrome remote debugging [S14–S15].
- **Без доступу.** Якщо нема Mac/phone access, браузерні тести все одно виконувати, hardware gate лишається відкритий.
- **Device farm.** Не ставити Appium/device farm як обов'язкову залежність: ручний hardware run з evidence достатній, автоматизація якщо доступна й окупається.
- **Coverage.** Не робити відсоток coverage головним KPI; всі P0 paths мають tests, які справді перевіряють результат.

### 7.2 Commands / fixtures

Перший агент реалізує npm scripts: `dev`, `build`, `preview`, `typecheck`, `test` (non-watch), `test:e2e`, `validate:content`, `check` (typecheck + unit + content + build). `test:sim` після R2: довгі прогони ботів із `tests/unit/simulation-{r5,team,traditions,future,regulars}.test.ts`, 10–20 хвилин, поза `check`.

- **README.** Exact commands можуть змінюватись, README обов'язково оновити.
- **Без CI.** Під час роботи — лише тести зміненого коду; `npm run check` один раз наприкінці ходу. `npm run test:e2e` — один раз за хід планувальника, не для кожної задачі.
- **Production build.** Vite preview production build для E2E, не тільки dev/HMR.
- **Fixtures.** Test fixtures: empty start, first customer, simultaneous tasks, stockout, dirty plates, day-end, prior schema, corrupt primary, staff shift, construction day2/5, stress 20 NPC, late-game skill graph. Stable seeds і deterministic clock.
- **Harness build.** Окрема збірка `build:harness` (production-режим Vite плюс compile-time прапорець) містить test hooks, вибір профілю та dev панель; її використовують E2E і прогони на телефонах. Звичайна збірка цього коду не містить, її перевіряє smoke test.
- **Test-only controls** можуть завантажити fixture або step time; не використовувати їх для підміни користувацьких дій. У production не доступні debug mutations.
- **Artifacts.** Playwright traces/screenshots лише при failure або конкретній перевірці, bounded artifacts.
- **Canvas E2E.** Для canvas E2E tap за реальним transform на відому fixture point; не лише викликати `dispatch()` напряму.
- **Smoke.** Один smoke test має повністю провести guest cycle через UI.

### 7.3 Definition of Done (для кожного ticket)

- Реалізовано конкретні AC, немає stub/placeholder behavior замість функції (арт-placeholder дозволений лише де scope каже graybox).
- Новий тест відтворює проблему/перевіряє правило; відповідні тести фактично запущені, typecheck/build pass, немає нових console errors.
- Продакшн-like preview відкривається, input та інваріанти збережені. Для UI/gameplay — хоча б cross-browser smoke; для lifecycle/render/audio — physical test на milestone або раніше, якщо доступний.
- Зміна save schema піднімає `SCHEMA_VERSION` (§4.2, без migrations до релізу 0.1); зміни контенту проходять validation. Performance regressions оцінені, нові залежності пояснені.
- У PR/summary: ticket ID, commands, PASS/FAIL/BLOCKED, evidence, відомі обмеження. Не заявляти тестування, яке не виконано. Якщо AC потребує hardware і його немає, task може мати code-complete, але gate не PASS.

## 8. Обов'язкова матриця приймання (QA IDs)

| QA ID | Сценарій | Очікування | Layer | Доказ |
|---|---|---|---|---|
| Q01 | 6000/7200/12000/18000 ticks | 5/6/10/15 ігрових год; 10/12/20/30 real min | Unit | unit/clock, unit/shiftLength |
| Q02 | Manual pause / hidden / blur / portrait / restored | Tick freeze; explicit resume, ніякого catch-up | Unit + E2E + device | unit/pause, unit/session, e2e/pause; телефон |
| Q03 | 20 rapid character switches під час руху/жесту | Один active, correct camera, не губиться progress, no duplicate tasks | E2E + device | e2e/camera, unit/tasks; телефон |
| Q04 | Pointercancel, system edge, multitouch, resize | Gesture safely ends, не виконує зайві дії, input restores | E2E + device | unit/stroke, e2e/tasks; телефон |
| Q05 | Manual vs passive progress switch | Залишок часу коректний, ресурси один раз, tap fallback працює | Unit + E2E | unit/tasks, e2e/demo, e2e/service |
| Q06 | Два актори/worker на одну станцію | Reservation один власник, інший чекає/відхилено; release on cancel | Unit | unit/movement, unit/staff |
| Q07 | Повний guest/order flow | Seat, order, cook, serve, pay, dirty/returned dish; каса один раз | Integration + E2E | unit/orders, e2e/skills |
| Q08 | Гість іде у waiting; stockout, sold-out board | Release resources; правильна причина, репутація, no phantom payment | Integration | unit/orders, unit/stock, unit/board, unit/reviews, unit/guests, e2e/auto-stop-list |
| Q09 | Подача на останньому тіку patience | Детермінований порядок; одна outcome | Unit | unit/orders |
| Q10 | Брудний посуд, нема тарілок, cancel tasks | Немає deadlock; clean+dirty+in-use reconciles | Integration + E2E | unit/wares, unit/stress, e2e/service |
| Q11 | Reload mid-walk, mid-gesture, heating, pending payment | Restore last committed state, no duplicate cash/XP/items | E2E + device | unit/movement, unit/snapshot, unit/late-restore, e2e/demo, e2e/cooking, e2e/temporary-repair; телефон |
| Q12 | Kill app immediately after save / between autosaves | Primary/backup valid; committed transactions retained, small rollback documented | Device + fault injection | unit/save, unit/writer, unit/critical, e2e/save; телефон |
| Q13 | Quota failure, invalid primary, import old/corrupt | Clear error, retry/backup, old version refused (§4.2), no silent reset | Integration + E2E | unit/save, e2e/save-errors, e2e/copy |
| Q14 | Two tabs stale revision | No silent overwrite; prompt reload/export | E2E | unit/save, e2e/save-errors |
| Q15 | End day twice / reload transition | One report, one salary/XP/reputation event, cash reconciles | Unit + E2E | unit/day, unit/critical, e2e/day |
| Q16 | Start next day twice / 5-day construction | Day count/expiry/remaining days once, 25% duration, completion one time | Unit + E2E | unit/works, unit/expiry, e2e/works, unit/terrace, e2e/terrace |
| Q17 | Skill locked/insufficient SP/joint/unlock | Correct eligibility, costs, effects, no dead nodes; no XP farm | Unit + E2E | unit/skills, unit/family, unit/respec, unit/reach, e2e/family, unit/keystones, unit/traditions, unit/futureKitchen, e2e/keystones, e2e/traditions |
| Q18 | Staff task priority, training, shift salary | Passive only, valid capability, no conflicts, correct wages | Integration | unit/staff, unit/cook, unit/waiter, unit/assistant, e2e/worker-priorities, e2e/staff, e2e/cook |
| Q19 | Buy item, sell, stock expiry, COGS vs cash | Integer money, no negative resources, report arithmetic exact | Unit + integration | unit/stock, unit/items, unit/ledger, unit/expiry, unit/dayReport, unit/suppliers, unit/breakdowns, e2e/suppliers |
| Q20 | Browser fullscreen rejected/rotate both directions | No stuck overlay, safe-area HUD visible, game usable without fullscreen | E2E + device | unit/fullscreen, e2e/fullscreen, e2e/viewport; телефон |
| Q21 | Audio unlock denied / lock/unlock | Playable muted, no background audio, no piled-up cues | Device | власник (звук відкладено) |
| Q22 | Offline reload after cache / offline during day | Continue/new game works after cached, no remote calls; clear first-load message | E2E + device | e2e/offline, e2e/fixtures; телефон |
| Q23 | SW update mid-day, offline update interrupted | No forced reload, safe version switch after save, old save refused clearly (§4.2) | E2E | unit/offline, e2e/offline |
| Q24 | 30-min normal + stress on both devices | §6 budgets, stable pacing, no thermal warning; actual evidence | Device | телефон |
| Q25 | 7-day first playtest | Clear controls/guest intent, buy upgrade, progression; notes, no blockers | Playtest | власник |
| Q26 | 30/100-day seeded simulation | Inventory/finance/order/task invariants, two viable strategies, no unbounded history | Core simulation | unit/simulation, unit/simulation-long, unit/simulation-r5, unit/simulation-team, unit/simulation-traditions, unit/simulation-future, unit/simulation-regulars |
| Q27 | 20 scene/strategy transitions; hidden 5 min | No active render/audio/ticks, object counts bounded, no leak | E2E + device | unit/driver, e2e/lifecycle, e2e/day, e2e/pause; телефон |
| Q28 | Full skill map / long text / small landscape viewport | Pan/zoom, readable panel, tap size, no overlap; no global scrolling during gesture | E2E + device | e2e/skills, e2e/late-game, e2e/viewport; телефон |
| Q29 | Late game 15h shift / earlier close / emergency recovery | Correct staff coverage, no irreversible dead-end, report and rep accurate | Integration + playtest | unit/shiftLength, unit/day, e2e/shiftLength; власник (playtest) |
| Q30 | Recipe experimentation and invalid variant | Resources spent once, valid recipe saved, invalid not listed, no rep penalty | Unit + E2E | unit/lab, unit/familyBook, e2e/lab |

**Доказ:** `unit/x` — `tests/unit/x.test.ts`, `e2e/x` — `tests/e2e/x.spec.ts` (`e2e/fixtures` — `fixtures.ts`: кожен браузерний тест падає на запит до чужого origin). «телефон» — частину видно лише на пристрої, її не перевірено ([Phone_Checks.md](Phone_Checks.md)); «власник» — потрібне рішення чи playtest власника. `unit/simulation-r5`, `-team`, `-traditions`, `-future` і `-regulars` запускає лише `npm run test:sim`.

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
| GD-12, §12 | UX, art, audio | T10, T12, T28 | Q20, Q21, Q28 |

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

- **Engineering baseline.** Author-selected engineering baseline: Phaser 4.3 candidate vs 3.90 fallback; simple store, Dexie, fixed 10 Hz ticks, 2-second dirty snapshots, static HTTPS, optional PWA, first 960×540 candidate, release gate targets and device protocol.
- **Not tested yet**: there is no implementation or connected target phone in this document preparation task, so real FPS, battery, temperature, Safari behavior, game balance and user retention remain unverified.
- **Release blockers.** The roadmap intentionally treats those checks as blockers before release, not as facts already established.
- **Changes.** Update these requirements only with concrete evidence and a recorded rationale.
