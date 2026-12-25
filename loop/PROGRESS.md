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
- [ ] T11 Manual/passive task state (contract: TR §3.3 «T11 tasks»)
  - [x] [worker] Turn the morning into service at tick 600, so play no longer freezes after one minute; stop ticking and reject new orders after 6000 service ticks until T16. Do the transition in the core step and replace the temporary 600-tick checks in the session. Files: src/core/{clock,commands}.ts, src/app/session.ts, tests/unit/{clock,session,session-movement,snapshot}.test.ts, docs/Little_Bistro_Technical_Requirements_and_Tasks.md §3.3 «Walks (T07)». Done when: unit tests show a walk crossing tick 600 without a pause or lost step, phaseStartTick 600 surviving a snapshot round trip, the HUD minute continuing past 09:00, and ticks and orders stopping at the service limit.
  - [x] [worker] Add the chop task to the core: ASSIGN_TASK, GESTURE_PROGRESS, SET_PASSIVE and CANCEL_TASK, manual/passive mode changes on select and overview, one station owner across walks and tasks, and save schema 4 (schemas 1–3 migrate to no task). Put strokes, rates and the station in src/content/operations.ts and validate them. Files: src/content/operations.ts, src/core/{tasks,state,movement,commands,clock}.ts, src/platform/snapshot.ts, scripts/validate-content.ts, tests/fixtures/save-v3.json, tests/unit/{tasks,commands,snapshot,layout}.test.ts. Done when: unit tests prove 80 passive ticks, 30 ticks with five spaced strokes, exact remaining time after a half-manual handoff, one completion event, rejection of a second hero until cancel, and a mid-task round trip.
  - [x] [worker] Let a tap on the cutting board assign the chop. Draw a progress bar over the station in the scene, show «Нарізає» in the portrait, send every other station through the old walk, and give a short on-screen reason when an order is rejected (station taken, for example). Save on assign, mode change and completion. No manual panel yet: work simply runs. Files: src/app/{session,App.tsx}, src/app/harness.ts, src/scene/BistroScene.ts, src/ui/Hud.tsx, src/styles/main.css, tests/unit/session.test.ts. Done when: session tests cover assign, passive completion while the other hero is active, one notification per status change and the rejection text clearing on the next accepted order.
  - [x] [worker] Add the chopping panel for a manual task: progress, a large pad that takes taps, «Хай робить сам» (SET_PASSIVE) and «Скасувати». It opens and closes from the task mode alone, sits clear of the portraits, «Огляд», «Пауза» and the notice, and lets no tap through to the room. Files: src/ui/{TaskPanel,Hud}.tsx, src/app/{session,App.tsx}, src/styles/main.css, tests/e2e/viewport.spec.ts. Done when: the existing viewport test also proves at 667×320 with either inset that every panel control is at least 44 px and overlaps nothing, and tapping the pad five times finishes a portion.
  - [x] [worker] Add swipes to the pad with one pointer owner and safe endings on pointercancel, lost capture, blur, resize and pause, then cover the finished feature in the browser. Files: src/ui/{TaskPanel.tsx,stroke.ts}, tests/unit/stroke.test.ts, tests/e2e/tasks.spec.ts, loop/PROGRESS.md. Done when: unit tests cover threshold, second pointer and each cancel; in Chromium and WebKit half a chop by swipes, a portrait switch, a walk by hero 2 and the return keep progress and finish once (Q05), and a cancelled stroke or a resize adds nothing and leaves the pad usable (Q04). Add Q04/Q05 phone steps under Needs owner.
- [ ] T12 Basic cooking readiness/burn (contract: TR §3.3 «T12 heat»; sound is postponed)
  - [x] [worker] Add the stove to the core: load, take off and discard on arrival, stages derived from ticks, doneness, DISH_LOADED/DISH_TAKEN/DISH_DISCARDED events, and save schema 5 (older schemas migrate to an empty stove). Put the fried-eggs windows in src/content/dishes.ts and validate them. Files: src/content/dishes.ts, src/core/{heat,state,commands,tasks,clock}.ts, src/platform/snapshot.ts, scripts/validate-content.ts, tests/fixtures/save-v4.json, tests/unit/{heat,commands,snapshot,layout}.test.ts. Done when: unit tests check each boundary tick (119/120, 199/200, 279/280), doneness 100 and its fall, a result judged on arrival instead of on the tap, not-ready rejection, either hero taking the pan off, and a mid-heating round trip.
  - [x] [worker] Make the stove playable: a stove tap runs the obvious action, the scene shows the stage with a shape and colour, and a short message names the result, such as «Яєчня готова · 100». Explain a too-early tap. Files: src/app/session.ts, src/app/App.tsx, src/scene/{BistroScene,grayboxAtlas}.ts, src/ui/Hud.tsx, src/styles/main.css, tests/unit/session.test.ts. Done when: session tests run load, leave, ready and take-off with one message each, and a burnt dish is discarded and the stove is free again.
  - [x] [worker] Feed the HUD alert from the real stove while the dining room is framed, hide it when the kitchen or overview is shown, then cover heating in the browser. Files: src/ui/notices.ts, src/app/{session,App.tsx}, tests/unit/notices.test.ts, tests/e2e/cooking.spec.ts, loop/PROGRESS.md. Done when: unit tests cover the urgency of each stage and the framing rule; in Chromium and WebKit eggs put on by hero 1 alert while hero 2 is shown, hiding the page freezes the stage, and a reload mid-heating returns the same stage paused (Q11). Keep notice-fixture for the two-reason layout test. Add phone steps under Needs owner.
- [ ] T32 Lifecycle/save stress suite
  - [x] [worker] Play seeded random sessions in the core: walks, chops, strokes, stove actions, switches, overview, cancels and pauses, with a save, readSnapshot and reload at random ticks. Fix whatever it finds. Files: tests/unit/stress.test.ts and the core file at fault. Done when: 200 seeds of 2000 ticks each run in under 5 s, the reloaded run ends exactly like the uninterrupted one, and every tick keeps one owner per station, at most one manual task, progress within 0–240 and no repeated completion.
  - [x] [worker] Play the Roadmap §4 demo script in the browser: chop half, switch, send hero 2, return and finish, start the eggs, hide for a while, continue, reload mid-walk and mid-gesture. Remove lifecycle, movement and pause browser tests it makes redundant. Files: tests/e2e/{demo,lifecycle,movement,pause}.spec.ts. Done when: Chromium and WebKit finish with no repeated completion, no tick gained while hidden, and a neutral pad after the reload.
  - [x] [simple] Update the phone guide for tasks and heat: the intro and §7 still say there are no tasks, walks or heating and that play stops at 09:00. Add steps and empty result rows for a reload mid-walk, mid-chop and mid-heating, a system-edge swipe over the pad, two fingers on the pad and a portrait switch during a chop. Also correct the README status line. Files: docs/Device_Testing.md, README.md. Done when: the steps name only controls that exist in src/ui, all result cells are empty, and `npm run check` passes.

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
- T11: on both phones, tap a chop through on the panel (quick repeated taps must not zoom the page or select text), use «Хай робить сам» and «Скасувати», and check that no tap on the card moves a hero. On iPhone Safari also check the card beside the Home Screen note. No physical device check has been run.
- T11 Q04/Q05 on both phones: start a swipe and interrupt it with a system-edge gesture, a second finger, rotation and pause; confirm no extra stroke and the pad still works. Swipe half a chop, switch portraits, send hero 2 on a walk, return and finish; check progress survives and completion happens once. Also try tap fallback. No physical device test has been run.
- T12: on both phones, tap the stove to load, try again too early, leave and return to take the eggs off; also let them burn and discard them. Check that the stage shapes, colours and messages are clear. No physical device check has been run.
- T12 alerts and Q11 on both phones: put the eggs on with hero 1 and switch to hero 2; an alert should appear when ready, turn urgent, then report them burnt, and hide on hero 1 and in «Огляд». Check that it covers no control. Lock the phone while the eggs are ready, wait, unlock: the stage is unchanged until «Продовжити». Reload mid-heating: the game returns paused and the eggs are ready after only the time that was left. No physical device check has been run.
- T32 phone guide additions: on both phones, fill §7 rows for reload mid-walk, mid-chop and mid-heating, system-edge swipe, two fingers on the pad and portrait switch during a chop. No physical device check has been run.
- T32: on both phones, play the Roadmap §4 demo script once (chop half, switch, send hero 2, return and finish, eggs, lock for a minute, reload mid-walk and mid-chop). No physical device check has been run.
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21): postponed by the owner.

## Handoff

- The phone guide now covers saves during walking, chopping and heating, plus pad interruption and portrait switching; result cells are blank.
- `npm run check` passed after the documentation update.
- Next: planner review; parent tickets remain open for the planner to tick.
- Phone checks remain with the owner; WebGL is provisional and sound is postponed.
