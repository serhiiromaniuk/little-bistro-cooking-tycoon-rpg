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

- [ ] T13 Table/customer/order state machines (contract: TR §3.3 «T13 guests», «T13 orders»)
  - [x] [worker] Bring guests into the core: draw the day plan when service starts, then arrival, queue, seating, patience and leaving, with GUEST_ARRIVED/GUEST_SEATED/GUEST_LEFT events. Seated guests wait in `ordering` until patience ends. Save schema 6; older saves get no guests, and one already in service gets today's plan without the arrivals that have passed. Put guest types and the seat, queue, door and desk cells in content and validate them (free, reachable). Files: src/content/{guests,layout}.ts, src/core/{guests,state,clock}.ts, src/platform/snapshot.ts, scripts/validate-content.ts, tests/fixtures/save-v5.json, tests/unit/{guests,snapshot,layout,stress}.test.ts. Done when: unit tests show the same seed giving the same day and another seed a different one, at most one guest per table over 100 seeds, a full queue turning a guest away, queue cost 1 and ordering cost 2 per tick with the exact leaving tick, a freed table taken by the next in line, and a round trip in each phase.
  - [x] [worker] Show the guests: draw each one from the state, walking to the queue, the seat and out, with a different shape and colour per type, plus a bubble with an icon for wanting to order and a patience bar that also changes shape when low. Keep the decorative NPCs only for `scene=stress` and timed runs, where the counts in the browser tests must hold; change the other actorCount checks to the two heroes. Give new games a random seed and the harness 0 or `?seed=`. Files: src/scene/{BistroScene,grayboxAtlas}.ts, src/app/{session,App.tsx,harness}.ts, tests/unit/session.test.ts, tests/e2e/{pause,fullscreen,viewport,scene}.spec.ts. Done when: a session test follows one guest from the door to the seat with interpolated feet that stand still while paused, sprites of guests who left are destroyed, and the four changed specs pass in Chromium.
  - [x] [worker] Take and refuse orders in the core: a hero arriving at a table takes the order of a guest who is `ordering` (all want fried eggs for 7000 until T14), REFUSE_ORDER sends the guest away, and a guest who runs out of patience drops the order. Add ORDER_TAKEN, ORDER_DROPPED and ACTION_SKIPPED events, short messages for them, a save on each, and schema 7. The stove still cooks freely in this slice. Files: src/core/{orders,guests,state,commands,clock}.ts, src/platform/snapshot.ts, src/app/session.ts, tests/fixtures/save-v6.json, tests/unit/{orders,guests,snapshot,session}.test.ts. Done when: unit tests cover either hero taking the order once, arriving after the guest has left, two heroes sent to one table, refusing twice, the price staying fixed, and no order without a guest after 100 random days.
  - [x] [worker] Close the cycle in the core: the stove cooks for the first uncovered order, taking off fills the hero's hands, then pass, serving, eating, the walk to the desk and payment into `cashMinor`, plus DISCARD_FOOD and the new rejections with their texts. Add a critical commit to the checkpoints and use it for payment. Schema 8; a pan from an older save stays as food without an order. Files: src/core/{orders,heat,guests,state,commands,clock}.ts, src/platform/snapshot.ts, src/app/{session,checkpoints}.ts, tests/fixtures/save-v7.json, tests/unit/{orders,heat,snapshot,session,checkpoints,stress}.test.ts. Done when: unit tests play a guest from door to payment by commands, serve on the last tick of patience and one tick late (Q09), leave cooked food for the next order after its guest went, pay once for a repeated tap and across a reload before and after payment, keep a full pass and full hands without loss, and show the paid sum only after the commit; the stress test also sends heroes to tables, pass and desk and still sees every kind of event.
  - [x] [worker] Add guest reasons to the notices when the dining room is off screen: wants to order and wants to pay `warning`, patience below a quarter `critical`. Files: src/ui/notices.ts, src/app/{session,App.tsx}, tests/unit/{notices,session}.test.ts. Done when unit tests cover each notice and its updates.
  - [x] [worker] Show orders in the HUD: one ticket per order with the dish, its state (waiting, cooking, ready, on the pass, eating, paying) and «Відмовити» with a confirmation; what each hero holds, on the portrait and in the scene, with «Викинути»; food on the pass; the real cash sum. Files: src/ui/{Hud,OrderTickets}.tsx, src/app/{session,App.tsx}, src/scene/BistroScene.ts, src/styles/main.css, tests/unit/session.test.ts, tests/e2e/viewport.spec.ts. Done when: unit tests cover each ticket state, and the viewport test shows two tickets, the task panel and a notice at 667×320 with either inset, every control at least 44 px and nothing overlapping.
  - [x] [worker] Play the full cycle in the browser and repair the cooking tests: from «Грати», one real guest is seated, ordered, cooked for by hero 1, served over the pass by hero 2 and paid, by taps only (Q07); reload once with a payment pending and pay once (Q11). Start `cooking.spec.ts` and the egg part of `demo.spec.ts` from a seeded save with an accepted order instead of a free stove. To keep the run short, seed a save just before service rather than waiting out the morning. Files: tests/e2e/{service,cooking,demo,fixtures}.ts, loop/PROGRESS.md. Done when: the three specs pass in Chromium and WebKit. Add phone steps for one full guest under Needs owner.
- [ ] T14 Recipe steps (contract: TR §3.3 «T14 recipes», «T14 wares», «T14 stock»)
  - [x] [worker] Add the three recipes to the core and content: steps, tags, prices, `assemble` at the counter for assembling and plating, loading the stove from the hands or for an order, tea that never burns, dish choice by budget and taste, and quality on serving. Only plated food goes on the pass or to a guest (`not-plated`). Tasks store `targetId`; schema 9, where an older cooked food counts as not plated yet if it is held or in the pan, and as plated on the pass. Let the panel, status and messages use the operation's and the dish's own name. Files: src/content/{dishes,operations,guests}.ts, src/core/{recipes,heat,tasks,orders,guests,state,commands,clock}.ts, src/platform/snapshot.ts, scripts/validate-content.ts, src/app/session.ts, src/ui/{TaskPanel,Hud}.tsx, tests/fixtures/save-v8.json, tests/unit/{recipes,heat,tasks,snapshot,session}.test.ts. Done when: unit tests cook each dish from order to table, give Q 79 for on-time passive eggs (79.75 rounded down) and 100 for perfect work by hand, check tea at 80, 280, 480 and 5000 ticks, keep food after a cancelled plating, never let a guest order above budget, and make each type prefer its tags over 1000 draws.
  - [x] [worker] Add starting clean and dirty ware counts, schema 10 migration, and the sink wash task by hand or passively. The sink says when there is nothing to wash; washing works with full hands and cancellation leaves counts unchanged. Tests cover priority, save/resume and timing. Files: src/content/operations.ts, src/core/{wares,tasks,state}.ts, src/platform/snapshot.ts, src/app/session.ts, tests/fixtures/save-v9.json, tests/unit/{wares,snapshot,session,save}.test.ts.
  - [x] [worker] Finish wares: consume a clean plate or cup per plating, reject `no-ware`, discard plated food into dirty wares, and track each served ware through guests who return dishes or leave a dirty table. Add clear tasks by hand or passively; table taps clear dirty tables and no guest sits there. Complete schema 10 validation and migration for in-use wares. Tests: stress sees clean + dirty + in use stay at 6 and 2 on every tick, Q10 recovers from zero clean plates with both heroes' hands full, cancelling clear moves no ware, and discarding plated food dirties its ware. Files: src/core/{wares,tasks,guests,orders,commands,state}.ts, src/platform/snapshot.ts, src/app/session.ts, tests/unit/{wares,tasks,snapshot,session,stress}.test.ts.
  - [x] [worker] Add Day 1 ingredient content and persistent stock: six portions of each recipe at GDD §5 costs, FIFO batch consumption with exact cost and atomic failure, and schema 12 migration. Tests cover FIFO, costs, stock persistence and migration.
  - [x] [worker] Connect stock to cooking and orders: derive reservations, consume ingredients exactly once when assembly completes or a dish is loaded, carry cost on food, choose another affordable available dish or leave with `stockout`, and reject stations with `no-stock`. Use a new save schema for food costs, including migration from schema 12. Test cancellation, burn and reload; the last portion, stockout, and stress invariants that no count is negative or food created without an ingredient movement. Files: src/core/{stock,orders,recipes,guests,heat,state,commands}.ts, src/platform/snapshot.ts, src/app/session.ts, tests/unit/{stock,orders,snapshot,stress}.test.ts.
  - [x] [worker] Name the next step and missing ingredients on each order ticket; tapping the ticket moves its order to the front (PRIORITIZE_ORDER). Unit tests cover priority and ticket guidance.
  - [x] [worker] Make the kitchen readable: the counter, sink and tables show their work, and dirty tables and clean and dirty ware counts are visible in the scene. Retire the practice chop: until T22 brings a recipe that needs it, the board tap only walks there and says there is nothing to cut. Move the browser tests that used the board to the counter from a seeded save. Files: src/scene/{BistroScene,grayboxAtlas}.ts, src/app/session.ts, tests/unit/session.test.ts, tests/e2e/{tasks,demo,viewport,fixtures}.ts. Done when: tasks, demo and viewport specs pass in Chromium.
  - [x] [worker] Cover the finished kitchen: a scripted player in a unit test serves a whole Day 1 from the seed with both heroes, and the browser plays a toast from order to payment with half of the assembly by hand and the rest passive (Q05), then washes its plate and clears a table (Q07, Q10). Fix what they find and tune numbers that make the day unwinnable. Files: tests/unit/day.test.ts, tests/e2e/service.spec.ts, docs/Device_Testing.md, loop/PROGRESS.md, the core or content file at fault. Done when: over 20 seeds the scripted player serves at least 6 of 8 guests with cash equal to 90000 plus the prices paid, a day with no player ends without a stuck guest or table, and service.spec passes in Chromium and WebKit. Add phone steps for the kitchen under Needs owner.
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

- T14 Q05/Q07/Q10 kitchen: follow the toast, payment, washing and table-clearing steps in `docs/Device_Testing.md` §7 on both phones (also iPhone Home Screen). No physical device check has been run.

- T13 Q07/Q11 on both phones: tap «Грати», seat a guest, take the order, cook with hero 1 (a toast is assembled at the counter first), plate at the counter, pass the food to hero 2, serve, reload with payment pending, resume and collect payment; tap the desk again and reload to confirm cash increased only once. No physical device check has been run.

- T13 order HUD: on both phones, with two orders, food in both heroes' hands and the Home Screen note open on iPhone, check that tickets, «Відмовити», «Викинути» and the notice are easy to hit, the ticket list scrolls with a finger when there are three, and the camera shift when an order is taken is comfortable. No physical device check has been run.

- T13 guest notices: on both phones, view the kitchen while guests want to order or pay and while patience falls below a quarter; check the notice and its reasons, then switch to the dining room and overview. No physical device check has been run.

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
- T11: on both phones, tap a piece of counter work through on the panel (cook a dish, then plate it; Device_Testing §7) (quick repeated taps must not zoom the page or select text), use «Хай робить сам» and «Скасувати», and check that no tap on the card moves a hero. On iPhone Safari also check the card beside the Home Screen note. No physical device check has been run.
- T11 Q04/Q05 on both phones: start a swipe and interrupt it with a system-edge gesture, a second finger, rotation and pause; confirm no extra stroke and the pad still works. Swipe half of the counter work, switch portraits, send hero 2 on a walk, return and finish; check progress survives and completion happens once. Also try tap fallback. No physical device test has been run.
- T12: on both phones, tap the stove to load, try again too early, leave and return to take the eggs off; also let them burn and discard them. Check that the stage shapes, colours and messages are clear. No physical device check has been run.
- T12 alerts and Q11 on both phones: put the eggs on with hero 1 and switch to hero 2; an alert should appear when ready, turn urgent, then report them burnt, and hide on hero 1 and in «Огляд». Check that it covers no control. Lock the phone while the eggs are ready, wait, unlock: the stage is unchanged until «Продовжити». Reload mid-heating: the game returns paused and the eggs are ready after only the time that was left. No physical device check has been run.
- T32 phone guide additions: on both phones, fill §7 rows for reload mid-walk, mid-work and mid-heating, system-edge swipe, two fingers on the pad and portrait switch during counter work. No physical device check has been run.
- T32: on both phones, play the Roadmap §4 demo script once on a toast (assemble half, switch, send hero 2, return and finish, heat, lock for a minute, reload mid-walk and mid-plating). No physical device check has been run.
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

- T14 kitchen scene: on both phones, check that the plate and cup counts on the signs are legible in the kitchen view and «Огляд», that dirty tables stand out, and that the dish, foam and cloth show which station is being worked. No physical device check has been run.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21): postponed by the owner.

## Handoff

- Day 1 arrivals are earlier so unattended guests can leave before the current service cutoff; the technical requirements record the new tuning.
- The service browser spec covers a planned toast, mixed manual/passive work, payment reload, washing and clearing.
- Phone checks and sound remain postponed; the renderer is provisional.
