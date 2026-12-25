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
- [ ] T15 Cash ledger, costs, payment (contract: TR §3.3 «T15 ledger»)
  - [x] [worker] Put every sale and cost in a day ledger: `ledger.ts` with one posting function that alone moves `cashMinor`, `sale` on payment, `cogs` on serving and `waste` for discarded and burnt food, each at most once, and schema 14 with its reconciliation checks. The discard message names what was lost, like «Яєчню викинуто · −24 ₴». Files: src/core/{ledger,state,orders,heat}.ts, src/platform/snapshot.ts, src/app/session.ts, tests/fixtures/save-v13.json, tests/unit/{ledger,orders,heat,snapshot,session,stress}.test.ts. Done when: unit tests refuse a second sale or COGS for one order, also after a reload, reject a save whose sum does not reconcile, and the stress test finds on every tick that cash equals the ledger and that stock used equals COGS + waste + the cost of existing food.
  - [x] [worker] Add buying stock and closing the books to the core: `BUY_STOCK` at night and `closeBooks` with the write-off of leftover food and the daily upkeep (T16 calls it), and let the session show committed cash going down as well as up. Files: src/core/{ledger,stock,commands}.ts, src/platform/snapshot.ts, src/app/session.ts, tests/unit/{ledger,stock,snapshot,session}.test.ts. Done when: unit tests cover an atomic basket, each rejection leaving the state unchanged, FIFO with old and new batches at different prices, upkeep once and with an almost empty till, plated leftovers dirtying their wares, a failed purchase commit showing no new sum until the retry, and the day of GDD §10 without its wages (T23) ending with 1200 ₴ in the till.
- [ ] T16 Morning/service/closing/evening/night transitions (contract: TR §3.3 «T16 day»)
  - [x] [worker] Add `OPEN_BISTRO` to the core: start service immediately from morning without interrupting walks or tasks, preserve the seeded arrival plan across saves, and reject a second command or an opening while paused. Files: src/core/{clock,commands}.ts, tests/unit/{clock,snapshot}.test.ts.
  - [x] [worker] Finish the rest of the day in the core: service length by day, closing with its deadline, the evening that closes the books once, `tally` and the derived report, `GO_TO_NIGHT`, `START_NEXT_DAY` with `history`; schema 15. Put the Day 1 arrivals back to the spread in the contract and correct the «T13 guests» plan and «R1 phases» in the TR. Until the screens come, show the evening and the night as one plain panel with the button to the next phase, so the game can be played on. Files: src/core/{clock,guests,day,ledger,commands,state,movement}.ts, src/platform/snapshot.ts, src/app/{session,App.tsx}, src/ui/DayPanel.tsx, tests/fixtures/save-v14.json, tests/unit/{day,clock,guests,snapshot,session,stress}.test.ts. Done when: unit tests cover each guest phase at the start and at the deadline of closing, the evening starting as soon as the last guest is gone, each transition sent twice, a save and reload in every phase and on both sides of each boundary, wares adding up, and the scripted Day 1 player still serving at least 6 of 8 over 20 seeds with cash equal to 90000 + sales − upkeep.
  - [x] [worker] Bring guests by demand from Day 2: the flow formula with its waves and cap in `demand.ts`, a 7200-tick service, and the HUD clock and day number from the phase (morning, service, closing) instead of «День 1» and the raw tick; add «Відкрити» to the HUD in the morning. Files: src/core/{demand,guests,clock}.ts, src/platform/snapshot.ts, src/app/{session,App.tsx}, src/ui/Hud.tsx, tests/unit/{demand,guests,clock,snapshot,session}.test.ts, tests/e2e/clock.spec.ts. Done when: unit tests give 12 guests on Day 2 at R 65 with three dishes, more in the wave than outside it, never more than the cap, the same day for the same seed, a valid save with guest `g2-12`, and the right clock at each phase boundary and after opening early; `clock.spec` passes in Chromium.
  - [x] [worker] Show the evening report and the night: an evening screen with the figures of the contract, guests served and lost with the reason in words, and the best dish; a night screen with the cash and «Перейти до ранку»; the world stopped behind them (loop held, no draws, driver reset) and critical commits on each change of phase. Files: src/ui/{DayReport,NightScreen,Hud}.tsx, src/app/{session,App.tsx}, src/scene/game.ts, src/styles/main.css, tests/unit/{session,dayReport}.test.ts. Done when: unit tests check the report lines against a played day with a loss of each kind and against the day of GDD §10 without its wages (result 510 ₴), a phase shown only after its commit, and a restored evening waiting on the report without a second upkeep; both screens fit 667×320 with controls of at least 44 px and scroll inside themselves.
  - [x] [worker] Play the change of day in the browser: from a save shortly before the end of service with one guest eating, through closing, report and night to the morning of Day 2, with a reload in the evening and one at night and double taps on both buttons (Q15, Q16), then 20 changes between the game and the strategy screens with a bounded number of scene objects and no draws behind them (Q27). Also run one whole Day 1 in a unit test through `session.frame` at 60 Hz and check it takes 660 s plus closing. Files: tests/e2e/day.spec.ts, tests/unit/session.test.ts, docs/Device_Testing.md, loop/PROGRESS.md, the file at fault. Done when: day.spec passes in Chromium and WebKit. Add phone steps for a full real-time day under Needs owner.
- [ ] T17 Menu, stock, shop, chalkboard (contract: TR §3.3 «T17 shop and menu»)
  - [x] [worker] Add items and the menu to the core: the two items in content with validation, `BUY_ITEM`, `SET_MENU`, the chairs' patience on sitting down, dish choice and demand from the menu, and schema 16. Files: src/content/items.ts, src/core/{items,recipes,orders,guests,demand,commands,state}.ts, src/platform/snapshot.ts, scripts/validate-content.ts, tests/fixtures/save-v15.json, tests/unit/{items,recipes,guests,snapshot,stress}.test.ts. Done when: unit tests buy each item once with the money leaving once, also after a reload, refuse it by day, twice or without money, never let a guest order a dish off the menu over 1000 draws, refuse an empty menu, and give a seated guest exactly 15% more, with the patience bar never above full.
  - [x] [worker] Make the night useful: tabs «Запаси» (what is left of each ingredient, how many portions of each dish that makes, a basket with + and −, its sum and the cash left after it), «Магазин» (the two items with price, effect and «Куплено») and «Меню» (each dish on or off, with price and cost). A purchase shows as done only after its commit. Files: src/ui/{NightScreen,StockTab,ShopTab,MenuTab}.tsx, src/content/ingredients.ts (names), src/app/{session,App.tsx}, src/styles/main.css, tests/unit/session.test.ts, tests/e2e/night.spec.ts. Done when: unit tests cover the session's basket, a double tap buying once and a failed commit; night.spec in Chromium and WebKit buys stock and an item, takes a dish off the menu, reloads, starts Day 2 and finds all of it kept, with every control at least 44 px at 667×320.
  - [x] [worker] Handle a disappointed guest asking for an unavailable dish: draw from the menu first, lose 25% of full patience once, choose a makeable second dish or leave with `stockout`, and show the missing dish. Schema 17 saves `substituted` and `stopList` and migrates schema 16. Unit tests cover the loss, second choice, stockout, and save migration.
  - [x] [worker] Finish the chalkboard: hero 2’s `board` task at the entrance updates `stopList` from current availability, hero 1 is refused, and without the item the entrance is a plain walk. Informed guests read it before the queue and leave without an order or ware if nothing affordable remains. Draw the board with crossed-out dishes, show why guests turn away, name `informed` and `stockout` in the report, and wipe the board next morning. Files: src/core/{board,orders,recipes,guests,tasks,commands,day}.ts, src/content/operations.ts, src/platform/snapshot.ts, src/app/session.ts, src/scene/{BistroScene,grayboxAtlas}.ts, src/ui/DayReport.tsx, tests/unit/{board,orders,stock,snapshot,session,stress}.test.ts. Done when: unit tests cover informed departure, a stale board, the morning wipe, hero 1 refused, and no board without the item (Q08).
  - [x] [worker] Play the Roadmap §5 demo in the browser with real taps from a seeded evening: read the report, buy the chalkboard and too little stock, start Day 2, serve one guest, write the board when a dish runs out, and see a guest served an allowed dish or turned away with the right reason; reload once after the purchase and once after the board (Q08, Q19). Also extend the scripted player to three days in a unit test that restocks each night. Files: tests/e2e/shop.spec.ts, tests/unit/day.test.ts, docs/Device_Testing.md, loop/PROGRESS.md, the file at fault. Done when: shop.spec passes in Chromium and WebKit, and over 20 seeds the player ends Day 3 with more cash than 90000 while the ledger of each day reconciles; tune numbers in content if not. Add phone steps for the night under Needs owner.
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

- T17 night demo: on both phones, follow `docs/Device_Testing.md` §7 «Ніч, закупівля та дошка меню», including iPhone Home Screen. No physical device check has been run.

- T17 chalkboard: on both phones, check the board, crossed-out dishes, entrance tap and turn-away notices. No physical device check has been run.

- T17 night tabs: on both phones, check stock and basket, buying equipment, menu changes, scrolling and touch targets at landscape size, including iPhone Home Screen. No physical device check has been run.

- T16 full real-time Day 1 and change of day: follow `docs/Device_Testing.md` §7 on both phones, including iPhone Home Screen. No physical device check has been run.

- T16 demand and clock HUD: on both phones, check the day, clock and «Відкрити» control through early opening and the next morning. No physical device check has been run.

- T16 evening report and night: on both phones, check the figures, scrolling and both next-phase buttons at landscape size; no physical device check has been run.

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

- All T17 slices are done; T17 awaits the planner. `shop.spec` passes in Chromium and WebKit (1.2 min each).
- The three-day scripted player ends Day 3 above 150 000 minor on all 20 seeds, so no tuning.
- Fixed on the way: «Назад» covered night-list buttons, the board hid the guest at table 1, and `advanceFrames` stalled the game.
- `day.spec` and `night.spec` were not rerun after the strategy-screen CSS gutter; run them with the suite.
- Sound and physical phone checks remain postponed; renderer choice is provisional.
