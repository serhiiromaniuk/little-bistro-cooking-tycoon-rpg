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

- [ ] T22 0.1 content: recipes, guests, items, 13 nodes, seven days (TR §3.3 «T22 recipes», GDD §§5–11)
  - [x] [worker] Protect the ingredients of a started dish, including after refusal or a change of ticket priority. Use the same count for the stove, the order, the board and the ticket (TR §3.3 «Shared ingredients»). Files: src/core/{orders,recipes,stock,heat,tasks}.ts, tests/unit/{stock,orders,recipes,board}.test.ts. Done when: with the last bread and cheese in a working toast, a second order cannot use them even after the first guest leaves, a new toast order can claim the work without reserving them twice, cancellation frees both, and a saved task finishes with exactly one FIFO charge. Also exercise a stove recipe sharing that last unit in a test fixture, including the case where the toast was refused.
  - [x] [simple] Add the nine purchasable ingredients and costs of TR §3.3 «T22 recipes», keeping the six Day 1 stock batches and menu. Verify purchases, prices and reload.
  - [x] [worker] Let Лев make the salad for Day 2. Offer the salad on Night 1, cut at the board and finish cold at the counter. Count both steps in technique and the last as plating. Files: src/content/{dishes,ingredients,operations}.ts, src/core/{recipes,tasks,orders,items,story,day,state,stock}.ts, src/app/session.ts, src/ui/{MenuTab,StockTab,TaskPanel}.tsx, src/scene/{BistroScene,grayboxAtlas}.ts, scripts/validate-content.ts, src/platform/snapshot.ts, tests/unit/{recipes,story,wares,stock,snapshot,stress}.test.ts. Done when: a real order goes through both heroes for 75 ₴ with 26 ₴ COGS, passive fresh quality is 68 and fully boosted is 100, no plate blocks the final step, cancel and reload preserve the cut food, and an old practice chop still ends without consuming stock.
  - [x] [worker] Award Лев 25 XP when the next day’s timed recipe unlocks at night, including salad. Verify the reward is once-only across menu changes and reloads and is not retroactive for games past the unlock. Files: src/core/{day,commands}.ts, tests/unit/growth.test.ts.
  - [x] [worker] Serve pasta, soup and a hot sandwich on Days 3–5 in order, with GDD §5 timings and prices. Show the actual next station on tickets and in hints, including pasta back at the counter. Files: src/content/{dishes,story}.ts, src/core/{recipes,orders,day,growth,story,heat,items}.ts, src/app/session.ts, src/scene/grayboxAtlas.ts, src/ui/{MenuTab,StockTab}.tsx, src/platform/snapshot.ts, scripts/validate-content.ts, tests/unit/{recipes,orders,heat,growth,snapshot,stress}.test.ts, tests/e2e/recipes.spec.ts. Done when: units play every sequence to payment, verify costs, burn and waste, reload mid-step and reject premature menu additions. In both browsers buy stock, add a recipe, then serve salad and pasta by taps including a reload at the board.
  - [x] [worker] Give students and grandmothers the GDD §6 meal lengths, preserving the table and patience until the meal ends and allowing reload near its end. Files: src/content/guests.ts, src/core/guests.ts, src/platform/snapshot.ts, tests/unit/{guests,snapshot,orders,book,stress}.test.ts.
  - [x] [worker] Bring the office guest, couple and gourmet into the room from Day 2. Use GDD §§6–7 for weighted draws, their meal lengths, budgets, tags, lines and reviews. Give them distinct graybox frames and record actual choices and ware outcomes in the book. Files: src/content/{guests,dishes}.ts, src/core/{guests,orders,recipes,book,reviews}.ts, src/platform/snapshot.ts, src/scene/grayboxAtlas.ts, src/ui/{BookTab,MenuTab}.tsx, src/app/session.ts, scripts/validate-content.ts, tests/unit/{guests,book,reviews,snapshot,stress}.test.ts, tests/e2e/skills.spec.ts. Done when: every type can arrive, eat, pay, review and leave a fact, the pair occupies one table and orders once, Day 1 draws are identical, a long meal reloads, and both browsers show a new type and its fact in the book.
  - [x] [worker] Let the player set prices at night from 80% to 150% of the recommendation, in whole ₴, with cost and margin alongside. Use that price for the board, budget, order and GDD §7 price score. Record a guest priced out before ordering as lost demand without a review. Files: src/core/{items,commands,orders,guests,recipes,reviews,day,state}.ts, src/content/{reviews,dishes}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{MenuTab,DayReport}.tsx, tests/unit/{items,orders,reviews,day,snapshot,session}.test.ts, tests/e2e/shop.spec.ts. Done when: a rejected price changes nothing, an old save starts at list prices, and the browser demo changes one price and sees the same amount on the ticket, in the till and after reload.
  - [x] [worker] Make F02 and F04 useful. Apply the smaller swipe threshold only to mixing and assembly, and show the early warning and longer ready window with F03 as in TR §3.3. Files: src/content/skills.ts, src/core/heat.ts, src/app/session.ts, src/ui/{TaskPanel,SkillTab}.tsx, src/ui/{stroke,notices}.ts, src/scene/BistroScene.ts, tests/unit/{heat,skills,notices,session,stroke}.test.ts, tests/e2e/cooking.spec.ts. Done when: tests compare 31, 32 and 40 px strokes, unchanged tap fallback and chopping, and the exact warning, ready, overcooking and burn ticks with and without both nodes. Extend cooking.spec to see the warning in the hall and the ready signal after reload.
  - [x] [worker] Open the breakfast book with F05 and let Лев mix and fry pancakes. Show the shop prerequisite, the recipe and its ingredients in the night tabs. Files: src/content/{skills,items,dishes,operations}.ts, src/core/{items,recipes,tasks,growth,orders}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{MenuTab,StockTab,ShopTab,TaskPanel}.tsx, src/scene/{BistroScene,grayboxAtlas}.ts, scripts/validate-content.ts, tests/unit/{items,recipes,growth,skills}.test.ts, tests/e2e/recipes.spec.ts. Done when: the locked purchase fails without a charge, one book gives one unlock without stock, and both browsers buy it, add pancakes and serve one for 95 ₴ with 32 ₴ COGS.
  - [x] [worker] Put the plant, lamp, record player and professional knife in the shop. Show the price, prerequisite, base and result. Give the three decorations +5, +8 and +12 atmosphere respectively and require F01 for the knife, which cuts both chop times by 20%. Files: src/content/{items,reviews}.ts, src/core/{items,reviews,tasks}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/ShopTab.tsx, src/scene/{BistroScene,grayboxAtlas}.ts, tests/unit/{items,reviews,tasks,snapshot}.test.ts, tests/e2e/shop.spec.ts. Done when: tests compare timings, review scores and caps before and after buying, and the demo buys decor and sees its effect after reload.
  - [x] [worker] Prepare independent core pan slots: separate timers and actions, ticket coverage and closing waste. Verify both slots in unit tests. This is internal groundwork; the second slot is not exposed or saved yet.
  - [x] [worker] Finish the second burner for 800 ₴. Only a purchase exposes a second kitchen target. Save and migrate both pans; wire each target, stage, offscreen alert and cleanup into the game. Files: src/content/{items,layout}.ts, scripts/validate-content.ts, src/core/{state,heat,orders,story,ledger,paths,items}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{ShopTab,notices}.tsx, src/scene/{BistroScene,grayboxAtlas}.ts, tests/unit/{heat,orders,ledger,paths,snapshot,stress}.test.ts, tests/e2e/cooking.spec.ts. Done when: a v22 save keeps its original pan, both targets stay within Лев’s reach, a second pan cannot take reserved stock, and both browsers cook two dishes, reload, save one and burn the other with one waste entry.
  - [x] [worker] Let F14 unlock the dishwasher for 2400 ₴. At the sink Лев can start a passive batch of up to six dirty wares, then leave. Manual washing still works on the rest. Files: src/content/{skills,items}.ts, src/core/{wares,commands,tasks,clock,day,state,items}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{ShopTab,Hud}.tsx, src/scene/BistroScene.ts, tests/unit/{wares,skills,snapshot,stress}.test.ts, tests/e2e/service.spec.ts. Done when: a locked purchase and a second start change nothing, the batch stays accounted for through a reload and closing, and the browser sees clean wares return while Лев works elsewhere.
  - [x] [worker] Add D02 to the book. Show each type's order counts, liked tags, and the actual cheap and fast visits behind them. Count a price at most half the guest’s budget as cheap and delivery within 30 active seconds of ordering as fast. Files: src/content/{skills,guests}.ts, src/core/{book,orders,day,state}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/BookTab.tsx, tests/unit/{book,orders,skills,snapshot}.test.ts, tests/e2e/skills.spec.ts. Done when: D01 still shows its facts alone, a refused order never counts as fast, exact boundaries and replay award XP only once, and the two-day demo opens the breakdown and finds its real order after reload.
  - [x] [worker] Keep D02 useful across long games. Keep the most recent 30 days of individual orders, with lifetime totals by type, dish, cheap and fast. Files: src/core/{book,day,state}.ts, src/platform/snapshot.ts, src/ui/BookTab.tsx, tests/unit/{book,snapshot}.test.ts. Done when: a v29 book with older visits loads with the same totals, the oldest detail drops on Day 31, and a refusal, a late delivery and a replay leave exact counts after reload.
  - [x] [worker] Give Міра D04 after D03. Add a warning action on a waiting ticket with a walk and 20 ticks at its table. Apply the once-only patience and hospitality effects in TR §3.3 «D04». Files: src/content/{skills,operations}.ts, src/core/{commands,guests,orders,reviews,tasks}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/OrderTickets.tsx, tests/unit/{guests,reviews,skills,snapshot}.test.ts, tests/e2e/skills.spec.ts. Done when: both browsers warn a guest and see the action spent after reload. Units cover cancellation, a replaced guest, completion at the patience boundary and the cap with chairs and greeting.
  - [x] [worker] Add D06 to Міра’s map and show the day's spending and estimated additional sales to cover equipment on the night screen. Files: src/content/skills.ts, src/core/{day,ledger}.ts, src/app/session.ts, src/ui/NightScreen.tsx, tests/unit/{day,skills,session}.test.ts, tests/e2e/shop.spec.ts. Done when: the shop demo buys equipment and sees the estimate change only with D06. Units check TR §3.3 «D06 and D07» for zero sales, zero investment, a loss and rounding up a fractional sale.
  - [x] [worker] Let D07 discount qualifying stock lines after D06. Show the saving and the actual price in the basket. Files: src/content/skills.ts, src/core/stock.ts, src/ui/{StockTab,MenuTab}.tsx, tests/unit/{stock,skills,ledger}.test.ts, tests/e2e/shop.spec.ts. Done when: a basket with 9 and 10 units discounts just the latter by 5%, the browser sees the same cash debit, and a reload and two FIFO withdrawals use the old and discounted costs in order.
  - [x] [worker] Give Міра D11 after D03. Let her explicitly queue one table cleanup or board update behind her current task and see or cancel it. Files: src/content/skills.ts, src/core/{state,commands,tasks,clock,day}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{Hud,TaskPanel}.tsx, tests/unit/{tasks,skills,snapshot}.test.ts, tests/e2e/service.spec.ts. Done when: both browsers queue cleanup then board, switch to Лев and reload, and both jobs finish once. Units reject a third task and kitchen work, skip stale targets and clear the queue on replacement, cancellation or evening.
  - [x] [worker] Sell the electronic queue for 1200 ₴ after D11. Take an order on seating with the same choice, stock and price rules as a table tap, leaving greeting and service to Міра. Files: src/content/items.ts, src/core/{guests,orders,items,clock}.ts, src/platform/snapshot.ts, src/ui/ShopTab.tsx, scripts/validate-content.ts, tests/unit/{orders,guests,items,snapshot}.test.ts, tests/e2e/shop.spec.ts. Done when: both browsers buy it and see one ticket without a table tap. Units compare the two paths for a substitution, a priced-out guest, a board exclusion and an order with a prior greeting.
  - [x] [worker] Let the player sell optional equipment at night for half price and see the proceeds. Files: src/core/{items,commands,ledger,day,state}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{ShopTab,DayReport}.tsx, tests/unit/{items,ledger,snapshot}.test.ts, tests/e2e/shop.spec.ts. Done when: the browser sells a decoration once and sees the new balance after reload. Units reconcile the till and history, reject removing the only menu dish or a busy dishwasher, clear the board on sale and preserve chop progress. Selling and rebuying the breakfast book restores the unlock without repeating XP, including on migrated saves.
  - [x] [worker] Offer the 400 ₴ night loan when cash is below 200 ₴ and stock covers fewer than six portions. Count the best mix on the current menu up to six without reusing ingredients. Files: src/core/{stock,day,ledger,state,commands}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{NightScreen,DayReport}.tsx, tests/unit/{stock,day,ledger,snapshot}.test.ts. Done when: tests cover shared ingredients, both thresholds, a purchase or menu change that triggers the offer, repayment from the third open day at up to 50 ₴ above the 200 ₴ floor, seven full cooldown days, replay and reload. Keep financing out of operating profit.
  - [ ] [worker] Offer the emergency menu when the loan condition holds but borrowing is unavailable. Give six teas and six toasts once, using free supplies before paid stock and expiring leftovers at closing. Files: src/core/{state,stock,items,orders,ledger,day,commands}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{NightScreen,MenuTab,StockTab}.tsx, tests/unit/{stock,day,orders,snapshot}.test.ts, tests/e2e/shop.spec.ts. Done when: a browser takes a loan, runs short again, accepts supplies and sells a tea after reload. Units check eligibility, repeat taps, menu protection, FIFO, zero cost, waste and expiry without losing purchased units.
  - [ ] [worker] Finish the seven-day story with short Ukrainian scenes and choices for Days 2–6 from GDD §11. Use actual events for shortages, dirty wares and the first write-off. Files: src/content/story.ts, src/core/{story,day,ledger}.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/{DayReport,NightScreen}.tsx, tests/unit/{story,day,snapshot}.test.ts. Done when: tests play a quiet and a busy week, show each scene once across reloads, explain actual losses and offer a useful next step even when the problem never happened.
  - [ ] [worker] Show a Day 7 report from the seven shifts with investment choices and a path to Day 8. Files: src/core/day.ts, src/app/session.ts, src/ui/{DayReport,NightScreen}.tsx, scripts/validate-content.ts, tests/unit/{day,story,stress}.test.ts, tests/e2e/skills.spec.ts. Done when: a seeded seven-day run buys an upgrade, serves orders with both heroes, reconciles the week's figures and continues without a dead end. Both browsers see the report after reload and reach Day 8. Validate the 13 working nodes, 10 items and recipe references. Record the physical Q25 playthrough under Needs owner.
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

## Owner decisions

Planners keep this section and apply it to every slice they write.

- 2026-12-25: one hero must not be able to do everything; the split between Лев (kitchen) and Міра (hall) is the point of the game. GDD §2 LOCK. New content, skills, items and staff keep both heroes needed.
- 2026-12-25: everything the player sees is in Ukrainian, with no English names or IDs.
- 2026-12-25: the game is still very raw. Go for playable depth and content first; the owner will discuss the interface and looks later, so do not spend slices on polishing them before T28.

## Needs owner

- T22 night loan: on both phones reach a night with under 200 ₴ and little stock, check that the offer above the tabs reads well beside a hint card and still leaves the list usable, borrow, and say whether the terms and the debt line are clear. No physical device check has been run.

- T22 equipment sale: on both phones buy something at night, sell it back and check that «Продати за …» under a bought item is easy to hit but not hit by accident while scrolling (it sells at once, for half), that the longer rows still scroll well and that the evening report's «Минула ніч» block reads well. No physical device check has been run.

- T22 electronic queue: on both phones buy «Електронна черга» at night (after D11), check the long shop row and that in service a seated guest's ticket appears by itself and is noticeable enough; say whether losing the greeting away from the door feels fair. No physical device check has been run.

- T22 D11 queue: on both phones learn «Я не можу розірватися», start clearing a table, tap «+ дошка» (or «+ стіл N») and cancel with «Далі: … ✕»; check that the buttons beside «Огляд» are easy to hit, do not crowd the task pad and stay clear of the home indicator. No physical device check has been run.

- T22 D06: on both phones learn «Я все порахувала», buy equipment at night and check that the spending block in «Магазин» and «Запаси» reads well and leaves enough of the list in view. No physical device check has been run.

- T22 D04: on both phones learn «Чесна розмова», let a guest wait and tap «Попередити» on the ticket; check that the ticket stays readable with three parts in the row (also with two tickets), that the button is easy to hit beside «Відмовити» and that the room beside the wider column is comfortable. No physical device check has been run.

- T22 timing and input: on both phones time a student meal (20 s) and a grandma meal (30 s), then double-tap «Перейти до ранку» and check that service still waits for «Відкрити». No physical device check has been run.

- T22 D02 book: on both phones open the order breakdown, scroll its visits and check readability and touch targets. No physical device check has been run.

- T22 dishwasher: on both phones learn F14, buy the dishwasher and start a batch at the sink; check the control and the remaining manual washing. No physical device check has been run.

- T22 second burner: on both phones buy it at night and cook two dishes; check both targets, stage signs and hall alerts, including taps when the stations overlap. No physical device check has been run.

- T22 decor and knife: on both phones buy the plant, lamp, record player and (after «Точна рука») the professional knife at night; check the longer shop rows and their figures, and in the morning that the three decorations and the knife can be made out in the room. Buying two items in quick succession: say whether a tap is ever ignored. No physical device check has been run.

- T22 pancakes: on both phones learn «Кулінарні спогади», buy the breakfast book and its ingredients, add млинці to the menu, then mix, fry and serve them; check the shop prerequisite, menu and mixing pad at landscape size. No physical device check has been run.

- T22 F02 and F04: on both phones learn «На око» and check that a short swipe counts while assembling but not while chopping; with «Вогонь — мій друг» check that the early warning (message, outlined triangle, notice in the hall) is noticeable, and that the skill map with its new nodes scrolls well. No physical device check has been run.

- T22 prices: on both phones, change a night price and check the menu controls, margin, board and ticket at landscape size. No physical device check has been run.

- T22 guest types: on both phones, play Day 2 or later and check that the office guest, the couple and the gourmet are told apart in the room (the tables hide part of a seated guest), and that the menu's new «Теги» line and the five entries of the book scroll well. No physical device check has been run.

- T22 pasta, soup, hot sandwich: on both phones add each at night, buy its ingredients and cook it through; check the three graybox pictures, the night menu's longer rows and the chalkboard with six or seven dishes. No physical device check has been run.

- T22 salad: on both phones, add «Овочевий салат» on Night 1, buy its three ingredients, then on Day 2 cut it at the board and finish it at the counter; check the cutting pad, the salad picture and the four-line chalkboard. No physical device check has been run.

- T22 ingredients: on both phones check the expanded night stock list and basket controls. No physical device check has been run.

- T18: on both phones, compare the HUD stars with the evening report and the next morning. Check the greeting smile and the advice after a refusal and a paid meal. No physical device check has been run.

- T21 update (needs HTTPS hosting): on both phones follow `docs/Device_Testing.md` §7 «Безпечне оновлення», including airplane mode and the iPhone Home Screen. Checked in desktop Playwright with Chromium on localhost and WebKit on loopback HTTPS. No hosted or physical device check has been run.

- T21 offline: needs HTTPS hosting (see below). Then on both phones: open the game, wait for «Офлайн готово», turn on airplane mode, reload, continue and start a new game; on iPhone also from the Home Screen icon, and say whether the icon and name look right. Checked in desktop Playwright with Chromium on localhost and WebKit on loopback HTTPS. No hosted or physical device check has been run.

- T20 two-day playtest: on both phones, follow `docs/Device_Testing.md` §7 «Карта навичок і два дні з книгою», including map finger scrolling and the iPhone Home Screen; report whether another day feels appealing. No physical device check has been run.

- T20 skill map: on both phones, open «Навички» at night, drag the map with a finger, try + and −, tap nodes and learn «Цікаві спостереження»; scroll the long text beside the map and check that «Перейти до ранку» stays easy to hit on every tab. No physical device check has been run.

- T19 first two minutes: on both phones, follow `docs/Device_Testing.md` §7 «Перші дві хвилини»: from «Нова гра» play only by the hints, time the first payment (aim: within 90 s of «Відкрити»), say whether the heroes' lines are easy to read and in nobody's way, and whether the night card makes clear what to buy and why. No physical device check has been run.

- T19 names: on both phones, check that the station signs can be read in focus and in «Огляд», the two-line «Повернення посуду» too. No physical device check has been run.

- T19 roles: on both phones, tap the other hero's work in focus and in «Огляд»: nobody should walk, «Це робота …» and «Перемкнути» should be easy to read and hit, and the red frame on the tapped station easy to tell from the yellow one. Play two or three orders and say whether switching feels like the point of the game or like a chore. No physical device check has been run.

- T19 hints: on both phones, start a new game and follow the hint card through the first order: it should cover no button or station you need, its two buttons should be easy to hit, the outlined station easy to spot, and the hint list on the pause screen should scroll with a finger. No physical device check has been run.

- T19 experience: on both phones, check the level message during a day (also together with «Оплачено») and the «Досвід» block of the evening report at landscape size. No physical device check has been run.

- T17 night demo: on both phones, follow `docs/Device_Testing.md` §7 «Ніч, закупівля та дошка меню», including iPhone Home Screen. No physical device check has been run.

- T17 chalkboard: on both phones, check the board, crossed-out dishes, entrance tap and turn-away notices. No physical device check has been run.

- T17 night tabs: on both phones, check stock and basket, buying equipment, menu changes, scrolling and touch targets at landscape size, including iPhone Home Screen. No physical device check has been run.

- T16 full real-time Day 1 and change of day: follow `docs/Device_Testing.md` §7 on both phones, including iPhone Home Screen. No physical device check has been run.

- T16 demand and clock HUD: on both phones, check the day, clock and «Відкрити» control through early opening and the next morning. No physical device check has been run.

- T16 evening report and night: on both phones, check the figures, scrolling and both next-phase buttons at landscape size; no physical device check has been run.

- T14 Q05/Q07/Q10 kitchen: follow the toast, payment, washing and table-clearing steps in `docs/Device_Testing.md` §7 on both phones (also iPhone Home Screen). No physical device check has been run.

- T13 Q07/Q11 on both phones: tap «Грати», seat a guest, take the order, cook with Лев (a toast is assembled at the counter first), plate at the counter, pass the food to Міра, serve, reload with payment pending, resume and collect payment; tap the desk again and reload to confirm cash increased only once. No physical device check has been run.

- T13 order HUD: on both phones, with two orders, food in both heroes' hands and the Home Screen note open on iPhone, check that tickets, «Відмовити», «Викинути» and the notice are easy to hit, the ticket list scrolls with a finger when there are three, and the camera shift when an order is taken is comfortable. No physical device check has been run.

- T13 guest notices: on both phones, view the kitchen while guests want to order or pay and while patience falls below a quarter; check the notice and its reasons, then switch to the dining room and overview. No physical device check has been run.

- T04: hardware gate pending. Run the preview on iPhone 14 Plus and Pixel 10 Pro after T09, record versions and profile results, then confirm the renderer. WebGL is provisional.
- T03: on both phones, check with the dev panel that real draws stay near 60 and 30 (see TR §6.1, 60 Hz note).
- T31: follow `docs/Device_Testing.md` on both phones (profile runs, 30 min normal and stress runs for Q24, 5 min hidden, 20 lock cycles) and fill in the empty results; this also covers the T03 and T04 checks.
- T08: check safe areas, rotation, touch and browser chrome on both phones; no physical device test has been run. Also tap «Грати» on each: Pixel Chrome should go fullscreen and landscape with no note; iPhone Safari should show the Home Screen note (none when opened from the Home Screen); leave fullscreen and confirm the game still takes taps.
- T09: after wiring, verify Q02/Q27 on both phones with a 5 min interruption and 20 lock cycles. Check frozen tick, draws and explicit resume. Also: notification shade, app switcher, Safari back/forward (BFCache), leaving fullscreen and turning the phone 180° each pause and «Продовжити» works after each; starting with «Грати» (upright too) shows no pause. Also tap «Пауза» and «Продовжити» on both: the static frame stays on screen, stations ignore taps while paused, and «Назад» then «Продовжити» works.
- T06: on both phones (also from the Home Screen app), check that «Експортувати копію» on the «Не вдалося зберегти» screen saves a readable file. A full disk is hard to force on a phone; the screen is covered by injected faults in desktop Chromium and WebKit only.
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

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- T22 stays open. Do the remaining slices in order.
- Loan: `runningShort`, `canBorrow`, `takeLoan` in `core/day.ts`, repayment in `closeBooks`, schema 35 (`loan`). The emergency menu is for a night that is `runningShort` and not `canBorrow`.
- A test that lowers a current snapshot to an older schema must delete the newer fields (`loan`, `soldItems`, history's `loanMinor`/`repaymentMinor`), or it is refused for the wrong reason.
- The evening report's «Минула ніч» is last night's money (`lastNight`, from `history`).
- D11 queue: `queueTask`/`startQueued` in `core/tasks.ts`. Electronic queue: `takeSeatedOrders` in `core/orders.ts`.
- Cash may have kopiykas: show money with `money()` from `ui/NightScreen.tsx`, never a bare `/ 100`.
- Sound and phone checks remain postponed. WebGL is provisional.
