# Little Bistro — Development Roadmap

**v1.1 · 25.12.2026 · Agent-first delivery plan**  
Companion documents: [GDD](Little_Bistro_GDD.md) — the rules of the game · [Technical Requirements & Tasks](Little_Bistro_Technical_Requirements_and_Tasks.md) — the technical contract and backlog.

Goal: quickly reach a vertical slice that can be opened on the iPhone 14 Plus and Pixel 10 Pro, played, closed with the tab and resumed. After that, deliver small finished features instead of building the whole architecture in advance. The roadmap is dependencies and results, not a calendar forecast: the real speed of the agents, the availability of devices and the test results are still unknown.

## Contents

- [1. Delivery strategy](#1-delivery-strategy)
- [2. Agent workflow and integration control](#2-agent-workflow-and-integration-control)
- [3. R0 — Bootstrap and renderer choice (0.0.0)](#3-r0--bootstrap-and-renderer-choice-000)
- [4. R1 — Technical Playground (0.0.1)](#4-r1--technical-playground-001)
- [5. R2 — End-to-end Vertical Slice (0.0.2)](#5-r2--end-to-end-vertical-slice-002)
- [6. R3 — Playable Family Bistro (0.1)](#6-r3--playable-family-bistro-01)
- [7. R4 — Management Update (0.2)](#7-r4--management-update-02)
- [8. R5 — Content & Depth (0.3–0.9)](#8-r5--content--depth-0309)
- [9. R6 — Release Candidate / 1.0](#9-r6--release-candidate--10)
- [10. R7 — 2.0 / a separate direction](#10-r7--20--a-separate-direction)
- [11. Acceptance, defect priorities and playtest](#11-acceptance-defect-priorities-and-playtest)
- [12. Dependencies and open risks](#12-dependencies-and-open-risks)
- [13. First start of work](#13-first-start-of-work)

## 1. Delivery strategy

**Priorities in order of importance:** (1) do not lose progress and do not break the controls; (2) smoothness, stability and a comfortable thermal state; (3) an interesting active shift; (4) deep progression; (5) amount of content and decorative polish. If a new mechanic violates the first two criteria, we simplify or postpone it.

| Release | Content | Proof that we can move on |
|---|---|---|
| 0.0.0 / R0 | Repository and mobile renderer spike | Comparison on physical phones, a chosen renderer and a reproducible build |
| 0.0.1 / R1 | Technical Playground | Two heroes, real tap, movement, manual/passive action, pause and restore |
| 0.0.2 / R2 | Vertical Slice | One full day: order → food → serving → payment → report → new day |
| 0.1 / R3 | Playable Family Bistro | Seven days of content, economy, guests, board, 13 tree nodes, first helper |
| 0.2 / R4 | Management Update | Training, mise en place, more complex reports, building, events, progression |
| 0.3–0.9 / R5 | Content & Depth | Experiments, family bond, long shifts, large tree, better visuals |
| 1.0 / R6 | Release Candidate → 1.0 | Long playtest, all P0/P1 closed, saves/offline/devices pass the gate |
| 2.0 / R7 | Restaurant Network | A separate new scope after 1.0 is confirmed |

A static preview behind a stable HTTPS origin is available from the start.

- **Demo URL.** Internal demos may have separate preview URLs, but testing long-lived saves needs a stable origin and path.
- **Infrastructure.** Do not create a CI/CD platform for a game: a simple repository, build, local `npm run check`, static deploy; no CI.
- **Out of scope.** No development of a backend, auth, API, container orchestration, telemetry or centralized save storage.

## 2. Agent workflow and integration control

One main branch must stay runnable.

- **Integrator.** One integrator agent per stage is responsible for data contracts, the release gate and resolving conflicts; others may work in parallel only in independent modules.
- **Roles.** There is no need to assign separate agents to every role if one can do the tasks in sequence.
- Do not create special agent infrastructure.

| Stream | Responsibility | When it can work independently |
|---|---|---|
| Core | Time, state, commands, invariants, saves, economy | After the minimal R0 contracts are fixed |
| Gameplay | Isometry, controls, camera, minigames, stations | Against mock core fixtures; real integration in the same stage |
| UI / Content | HUD, reports, books, localization, recipes, nodes | Against agreed IDs and simple UI selectors |
| QA / Performance | Tests, scenarios, device runs, regressions | From the first commit; do not wait for mechanics to be finished |

**For each task:** read the GDD + the specific ticket → add/update a test that reproduces it → implement the smallest complete change → run the relevant tests and build → open the preview → collect evidence (commands, result, a screenshot/trace if needed) → hand over to the integrator.

- **Tests.** A test may be written together with the code, but a task is not closed without it.
- Do not require TDD for every CSS pixel.
- **Forbidden.** Do not replace a check of real gameplay with a test that changes the final state directly.

One PR / changeset should cover one task or a small related set.

- **PR description.** In the PR: ticket ID, what changed, which tests were run, what was NOT tested, risk to saves/mobile devices.
- **State format.** Before release 0.1 a format change only raises `SCHEMA_VERSION`, old saves are not supported (TR §4.2). After 0.1 — one controlled migration and a fixture of the old save.
- **After merge** — smoke test on main.
- **One implementation.** Do not leave a second parallel implementation of the same system.

Agent decisions: refining TUNE numbers is allowed after evidence; changing a LOCK (camera, controls, platform, story domain) needs the owner's approval.

- **Contradictions.** If the documentation contradicts the code, stop the ticket concerned, fix the contract or update the document; do not invent a rule silently.
- **Honesty.** Do not generate "successful" reports without running anything.
- **Unavailable devices.** If a tool/phone is unavailable, the status is BLOCKED, not PASS. The other tasks keep moving, and the renderer choice stays provisional; the check waits for the owner in `loop/PROGRESS.md`.

## 3. R0 — Bootstrap and renderer choice (0.0.0)

**Goal:** prove that the chosen technology runs comfortably on the target phones. Postpone content until this result. Tasks: T01–T04, minimal T08/T09, T30 (basic QA), T31 (device harness).

Order:

1. Create TypeScript + Vite, a static shell, npm scripts, lockfile, Vitest, Playwright Chromium/WebKit. A small fixtures-driven test scene; a start button, landscape overlay, preview URL.
2. Check Phaser 4.3.0 (current as of 25.12.2026), WebGL and Canvas, identical geometry, sprites, input, DOM HUD, animations. Phaser 3.90.0 is the fallback candidate if v4 has a reproducible incompatibility, not a mandatory second codebase. Compare with a minimal Canvas 2D only if Phaser does not pass; do not write our own engine "just in case".
3. Test a base scene of 2 heroes + 10 NPCs and a stress fixture of 20 NPCs + stations, short lines of dialogue, real transitions and touch. Compare capped 60/30 FPS and 960×540 / 1280×720 internal render sizes; the same assets and behavior. Save the results, choose the smallest sufficient option, pin the version and the renderer default.
4. Do real 10-minute runs of the candidates on both devices; the final candidate gets 30 min (see TR §6). Reject modes with instability, significant heating or poor input. If 60 FPS does not pass, 30 FPS with stable pacing and good UX is preferable to an unstable 60; the owner must see the result.

**Deliverable:** preview build, a table of measurements (commit, OS/browser, profile, frame pacing, battery/temperature, problems), a short decision on the choice.

- **Exit:** both phones open the scene and accept touch, resize/rotate does not break coordinates; a mode that passed the performance gate is chosen.
- **Without devices.** If there are no devices, R0 is not closed.
- **Parallel work.** Developing the pure core in parallel is allowed, but do not fix the renderer or scale the art pipeline on an unverified basis.

## 4. R1 — Technical Playground (0.0.1)

**Goal:** prove the "feel" of the controls, the interaction of the two characters and full pause/resume. Tasks T05–T12, T30–T32.

- Isometric graybox: kitchen, hall, pass, two heroes, several stations and tables; simple sprites, no final assets needed.
- Tap-to-task, fixed interaction anchors, movement over a graph, station reservation. One active hero, switching, looking around without changing the active one, automatic completion of a manual operation as passive with the same progress.
- A chopping minigame with swipes and a tap fallback, passive progress; a simple heating process with completion. Sound signal, muted fallback.
- Fixed tick, centralized pause; IndexedDB snapshot + backup; new / continue; manual pause, blur, hidden, rotate, lock, reload, no catch-up.
- A minimal HUD and events from the other zone without visual noise; stop the loop/audio when hidden, not only the logic.

**Demo script:** start chopping, do half, switch hero, assign service, come back and finish; start heating, lock the phone, open it after a minute, continue; reload in the middle of movement and of a minigame. Show that time and resources are not duplicated and state is not lost.

**Exit:** T05–T12 AC passed; a full lifecycle smoke test on both real devices; 20 consecutive switches with nothing stuck or duplicated; 10 reload fixtures without a corrupted save; the player can perform the basic actions without an explanation from the developer.

- **Feedback.** Choose the camera size/micro-interface from the feedback.
- **If uncomfortable.** If the gameplay is uncomfortable, change the UX instead of compensating with skills.

## 5. R2 — End-to-end Vertical Slice (0.0.2)

**Goal:** one real working day that can already be played again and again. Tasks T13–T19, T20 (base), T21 (minimum); regressions T30–T32.

- 2 tables; 3 recipes from the starting book (tea, toast, fried eggs); 2 guest archetypes. Arrival, seating, order, waiting, cooking, pass, serving, payment, cleaning. A stock of clean ware, product reservation, write-off, a correct refusal of an order.
- Morning, a shortened Day 1, closing, report, night, next day. Money, basic expenses, inventory, purchasing, two purchases (the board and an item/equipment). Board/stop list, rating and reason for refusal, basic reputation.
- Basic onboarding story, first payment, XP for the result, the daughter's first skill and a minimal guest book; 4 nodes that really work: F01, F03, D01, D03. A large shop and the full tree are not needed.
- A minimal offline shell + caching of the required assets, if stable; the full update flow is mandatory in R3.

**Demo:** on a clean save, finish a real Day 1 without dev commands, see the money and the result, buy an item/ingredients, start Day 2; a replay with a different result. No deadlock with empty stock or dirty ware. Do not use "profit +100" buttons for the main scenario.

**Exit:** a real 10-minute shift + preparation/closing; automation may speed up the tick only in a test build; the same seed and commands give the same ending; report, till, stock and XP are restored after a refresh.

- **Checks.** Playwright E2E Chromium and WebKit pass; physical phones — a full day, pause/reload.
- **Playtest.** Playtest observation: does the feeling of "I want one more day" appear? This is the owner's qualitative decision, not a KPI from an unconfirmed sample.

## 6. R3 — Playable Family Bistro (0.1)

**Goal:** a complete MVP for seven days and more with real strategic decisions. Tasks T22–T24, T28, T33, T37; additions to T18–T21 up to the 0.1 scope; regressions T30–T32.

| Track | Scope 0.1 |
|---|---|
| Gameplay | 6–8 recipes, 12–20 ingredients, 4–5 archetypes, pressure waves, more stations; real manual/passive cycles |
| Economy | Daily report, purchasing, pricing, rent/expenses, stock, write-off of spoiled dishes, non-fatal recovery, 10–15 items |
| Guests | Guest book, messages, tags, manual board/stop list, correct waiting, basic archetype loyalty |
| Progression | 13 working nodes (GDD §8, release ≤0.1); separate XP/SP, pan/zoom map, the story of the first seven days |
| Automation | One worker (cleaner/dishwasher, D11), wage, role, autonomous tasks |
| UX / art | Own style, clear silhouettes, HUD, compact panels, audio/humming, 30/60 FPS setting |
| Reliability | Stable HTTPS origin, offline reload after the first load, safe update, export/import, migrations, release fixtures |

**Exit:** 7 days can be played without a dead end, and the first upgrade/staff member noticeably changes the gameplay; all TR §8 checks referred to by the P0/P1 tasks of the stage pass; a test for random tab termination, airplane mode, an old save, a full cycle with a worker; 30 min perf on both phones with the actual art/HUD/audio (not only graybox).

- **Transactions.** QA confirms there are no repeated payments, write-offs, XP or wages.
- **Overload.** If the graphics or UX are overloaded, remove secondary elements before release.
- **Priority.** Adding more recipes is no reason to postpone stability.

## 7. R4 — Management Update (0.2)

**Goal:** move from a simple game to restaurant strategy. Tasks T25–T27, T29, T36; regressions T30–T33.

- 27 working seed nodes (all except J01) with meaningful perks, training, passive queues, shared prerequisites; support respec without breaking dependencies.
- Mise en place, containers, prep batches, shelf life, demand forecasting; extended statistics of expenses, reasons for dissatisfaction, payback.
- Workers: waiter, kitchen helper, cook, shifts, recipe training, priorities and XP. Schedule from 6 to 10 hours, a basic work budget.
- District events, several suppliers, weather, controlled breakdowns; early closing; one 5-day building project with a 25% time reduction; extended slots and layout validation.
- Balance the family manual and staff-operated strategies on low/medium/high demand scenarios. The player must see expenses and results without reading technical documents.

**Exit:** a 5-day renovation completed on an old and a new save, wages/training and expiry are not duplicated after restore; a 30-day simulation of seeded scenarios with no negative stock or blocked stations, two 7-day interactive playtests or clearly marked unavailable checks (the gate is not closed if mandatory ones are missing).

- **Balance of styles.** Mid-game has at least two different viable ways to manage, and does not require maximum staff.

## 8. R5 — Content & Depth (0.3–0.9)

**Goal:** depth, the restaurant's own identity, long shifts. Task T34 and new content tickets only under the same scheme; regressions T30–T33.

- Family culinary lab (J01), recipe variations, books, mastery progress, authored names, sharing only by local export (no network).
- A large interconnected tree: 80–120 useful nodes as an intermediate target; 150–250 is the desired 1.0 target, but not a mandatory gate if the content would repeat. Keystones, story perks, route, search, clear details and prerequisites.
- More guests, regulars, individual behavior, district news, critics, events, dialogues. Gradual automation, specializations, a full 09:00–00:00 shift, staff with a schedule.
- Customization: restaurant name, colors/floor, furniture, decor, kitchen slots, terrace/storage. Do not raise the number of simultaneous NPCs without measurements; throughput can be raised by faster turnover.
- Prepare final original assets, compressed sound, accessible tap hints. Keep the same performance budgets. Do not introduce a crafting DSL, a procedural world generator, complex AI, full food physics or multiplayer.

**Exit:** the "small family bistro", "popular bistro with a team" and "signature cuisine" scenarios are not fake menus — they really change the gameplay; a long shift passes the device/thermal gates; 100-day headless simulations over different seeds found no invariant violations.

- **Content matrix.** Prepare a content matrix (recipes/nodes/items/guests) with an ID check and no unreachable mandatory nodes.

## 9. R6 — Release Candidate / 1.0

**Goal:** not new mechanics but a stable game. Task T35, repeat T30–T33; freeze the feature scope until P0/P1 are closed. If the user wishes, a private static release — with no account and no server. Separate environments for preview and stable; do not change the production origin without export/import instructions.

Release checklist:

- Locally: `npm run check` and a short browser smoke test — all green; do not ignore flaky critical tests.
- On the iPhone 14 Plus: Safari tab and Home Screen (if used) — launch, landscape, touch, call/lock/blur, audio resume, offline, a full day, crash recovery. On the Pixel 10 Pro: Chrome tab and fullscreen / PWA — the same scenarios. Record the exact OS/browser.
- Thermal/performance protocol on both devices: standard day, stress fixture, 30 min; battery saver check; results against the base budget, with no claim of "zero heat" under all conditions.
- Save migration from the last supported release and real fixtures; repeated reloads and random kills; no double transactions; offline and a clean update without mixing asset versions.
- Playtest of the first 7 days and a late-game scenario: clear HUD, reaction to pressure, noticeable automation, progress after a pause. Record problems and decisions. No non-working mandatory nodes and no dead ends.
- Prepare a short README: how to run, how to restore a save, the iPhone fullscreen fallback, performance settings, known limitations, build version, changelog.

After the release candidate, only fixes; every change repeats the relevant tests.

- **Without devices.** If physical devices are unavailable, mark it as a candidate and do not declare 1.0 validated.
- **Heating.** If there is a heating problem, lower the resolution/FPS/effects, pass the test again and save a new baseline; do not hide the problem by removing diagnostics.

## 10. R7 — 2.0 / a separate direction

Several restaurants, separate stock/menus/teams, a shared till, aggregated simulation of an inactive restaurant during active game ticks.

- **Prerequisite.** A separate GDD and a load analysis are needed; no simulation in the background of real life.
- **In 1.0** only a simple `restaurant` state with an ID and boundaries of responsibility, without a generic multi-tenant/domain framework.
- **When.** Adding a second restaurant comes after it is confirmed that one restaurant is fun to play and stable.

## 11. Acceptance, defect priorities and playtest

P0–P3 here are defect severity. P0–P2 in TR §9 are task priority; these are different scales.

| Level | Example | Decision |
|---|---|---|
| P0 | Lost save, unrecoverable state, crash, double write-off, game running in the background, system overheating | Stop ship, immediate regression |
| P1 | Controls or finishing a day impossible, consistently bad FPS, blocked menu, incorrect Android/iOS layout | Gate fail, fix before release |
| P2 | Local cosmetic problem, inaccurate non-critical text/effect | May be deferred with a record |
| P3 | Wish, new decor, new mechanic | Backlog, does not hold up the gate |

Tell target metrics apart from evidence.

- **Run records.** All test runs keep the commit, browser/OS, fixture, concrete result, problems, evidence link/path.
- **Unprompted questions.** For QA, ask questions without hints: "What does the customer want now?", "Why did they leave?", "What will you buy tomorrow?", "Do you understand what will happen when you switch?".
- **Reaction.** If the player does not understand the UX, do not conclude "more tutorial text is needed" before trying to improve affordance/feedback.
- **Privacy.** Do not collect third-party data or analytics; short manual playtest notes are enough.

## 12. Dependencies and open risks

| Risk | Prevention | Decision if the test fails |
|---|---|---|
| Safari fullscreen/rotate | Feature detection, standalone optional, safe-area viewport | Play in the available area, do not block the launch |
| The game heats the device | R0 comparison, 30 FPS saver, limited Canvas, no heavy effects | Lower the render cost, repeat device runs |
| Saves on iOS get deleted or are not fully written | Snapshot every 2 s, transactional checkpoints, backup, export | Restore the last valid record; show the limitation |
| Controlling two heroes is hard | R1 check before the economy, one active, passive handoff | Change the camera/micro-actions, do not grow the HUD |
| The tree turns into "leveling for the sake of leveling" | Every major perk solves a problem | Reduce the number, improve the effect |
| Automation destroys the fun | Manual is faster, new bottlenecks, optional participation | Balance passive, do not forbid manual play |
| Agents create different contracts | One integrator, ticket IDs, fixtures, dependency map | Roll back the unagreed abstraction |
| Heating cannot be checked automatically | A physical protocol with manual measurement | BLOCKED gate, do not fake PASS |

## 13. First start of work

All three documents are in `docs/`. The first task for a coding agent is stage R0: **T01–T04** with minimal T08/T09, T30 and T31, not implementing the whole game from one prompt.

- **Result.** Build the preview, run the automated tests, provide instructions for the physical devices and the results actually obtained.
- **Until hardware evidence.** The owner postponed the phone checks and sound. We continue R1 per `loop/PROGRESS.md` with the previous renderer. Device results are needed for the final choice.
- **Next.** After R0 the next agent works on R1; no further design decisions are needed apart from those marked BASELINE/TUNE.
- **Details.** All tasks, acceptance criteria and command details are in the TR.

**Sources:** [Phaser 4.3.0 (10.12.2026)](https://phaser.io/download/release/v4.3.0), [Phaser 4 rendering concepts](https://phaser.io/tutorials/guides/rendering-concepts), [Playwright browsers](https://playwright.dev/docs/browsers), [Apple iOS inspection](https://developer.apple.com/documentation/safari-developer-tools/inspecting-ios), [Chrome remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging), [Apple temperature guidance](https://support.apple.com/en-us/118431). Checked 25.12.2026; release gates and budgets are our project targets, not guarantees of the libraries.
