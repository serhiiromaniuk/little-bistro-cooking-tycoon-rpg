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

- [x] T22 0.1 content: recipes, guests, items, 13 nodes, seven days (Q25 by the owner pending, Q26 with T33)
- [x] T23 First passive worker (cleaner/dishwasher via D11)
- [x] T24 Save hardening (contract: TR §4.2 «T24 copy and import»)
- [x] T37 Comic story screens, starting money, light explanations
- [x] T28 Art and controls (sound postponed, phone checks pending)
- [x] T33 Headless 30/100-day simulations

## R4: 0.2

- [x] T25 Mise en place, expiry, mastery, containers, reports
- [x] T26 Guest management tools, shifts, staff learning and priorities
- [x] T27 Fixed-slot renovation and construction
- [x] T36 District events, weather, suppliers, breakdowns
- [ ] T29 Full seed graph except J01 (TR §3.3, GDD §8)
  - [ ] [worker] (free) Give Міра D08 «Районний радар» (D02+D06). In src/ui/ShiftTab.tsx show tomorrow’s expected guests by hour and type for the actual shift, including works, new tables and district effects. Use forecastFor and the same inputs as planDay, with a clear estimate for the quiet first week. Add the node in src/content/skills.ts and update scripts/validate-content.ts. Done when a unit test compares the forecast to the core on a shortened day and a browser test learns D08 and sees the estimates change with the shift.
  - [ ] [worker] (free) Check R4 balance across low, medium and high demand (Roadmap §7). Use tests/unit/simulation.ts in a separate headless test or temporary script, comparing 30 days each of familyRun and hiringRun on matched seeds chosen by forecast demand. Include the larger hall and allStaffRun as a high-demand comparison. Done when the real core audits pass and a short note at the end of GDD gives seeds, paid guests, losses, result and till for each, identifying where a strategy fails. Leave tuning to the planner.
  - [ ] [worker] Complete Міра’s guest tools (GDD §§7–9). Add the D12 auto-stop-list for 1800 ₴ to src/content/items.ts and ShopTab. It replaces the chalkboard’s manual updates while owned. In src/core/board.ts, guests.ts and orders.ts use live canOrder before entry and ordering, including spare food and reservations. Give Міра 5 XP when a warned guest receives food, once per visit. Done when tests cover stockout, restocking via a freed reservation, resale, no repeat XP on reload, and the browser shows the list and informed departures. Update release validation and simulation XP accounting.
  - [ ] [worker] Give Лев F08 «Акуратні заготовки» (F07). In src/core/recipes.ts and staff.ts extend container life by one day up to the earliest ingredient date, for Лев and Оля. Match PrepPanel quotes, StockTab warnings and snapshot validation. Hide F08 until the first write-off and D09 until the first district bulletin (Day 8); in SkillTab hide links too and enforce both gates in core/skills.ts and saves. Done when tests cover dates, expiry and locked commands, and the browser shows the reveals and new date. Update release validation.
  - [ ] [worker] Wire F06 «З нічого — вечеря» (F05), TR §3.3 «T29 substitutes». In src/core/orders.ts, recipes.ts, staff.ts and stock.ts use recipeFor to reserve actual units for waiting orders and work in progress, consume FIFO once and carry the loss through prep, cooking and delivery. Show swaps and quality cost in tickets and prep quotes, and include them in stock estimates and the board. Update saves and validation. Done when unit tests cover competing orders, cancellation, staff, expiry, COGS and reload, and a browser order uses a substitute and shows its cost.
  - [ ] [worker] Wire D09 «А якщо прикрутити ось це?» (TR §3.3 «T29 modifications»). Fit, replace and remove parts at night in BuildTab, showing both effects and price. Use src/core/modifications.ts in tasks, staff, heat and wares, including broken stations. Save fittings, block sale of fitted equipment and changes to a running dishwasher, and update validation. Done when unit tests exercise every part, mixed hand/passive work, heat windows and batch limits, and a browser purchase changes a station after reload.
  - [ ] [worker] Wire D10 «Це не баг, це особливість» (D09) in src/core/repair.ts, breakdowns.ts, heat.ts and RepairPanel. Offer the temporary fix alongside full repair with price and remaining time (TR §3.3). Save the paid intervals for today so heat survives repeated patches and reloads. When a burner goes out under a pan, let that pan finish slowly and refuse new loads. Test expiry, repeat payment, full repair and the ledger, including a staff pan. Browser test patches, reloads and sees the fault return.
  - [ ] [worker] Finish the map with J02 «Сімейна справа» and paid respec (GDD §8, TR §3.3 «T29 respec»). In src/core/skills.ts and SkillTab spend both heroes’ SP atomically, confirm large purchases and show dependencies and refunds. In StaffTab and staff.ts let the player pick the dish the cook and waiter prioritize. Block refunds that would invalidate saved data, including fittings, priorities and lessons. Done when validation covers all 27 nodes, tests prove joint costs, delegation and safe refunds, and a browser test buys and returns J02 on the full map at 667×320 (Q17/Q28).

## R5 + R6: depth and release

- [ ] T34 Content expansion, family lab, 15h shifts
- [ ] T35 Release candidate checks

## Owner decisions

Planners keep this section and apply it to every slice they write.

- 2026-12-25: one hero must not be able to do everything; the split between Лев (kitchen) and Міра (hall) is the point of the game. GDD §2 LOCK. New content, skills, items and staff keep both heroes needed.
- 2026-12-25: everything the player sees is in Ukrainian, with no English names or IDs.
- 2026-12-25: the game is still very raw. Go for playable depth and content first; the owner will discuss the interface and looks later, so do not spend slices on polishing them before T28.
- 2026-12-25: no support for old saves before 0.1 is released (TR §4.2). A change of the saved state only raises `SCHEMA_VERSION`.
- 2026-12-25: the story is told with comic screens, which also explain the starting money, and new mechanics get light explanations (T37).
- 2026-12-25: larger slices and shorter documents, to move faster.

## Needs owner

Only decisions the owner has to make. Phone checks are in `docs/Phone_Checks.md`.

- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.
- Q25: play the seven days on a real phone and note unclear controls, guest intent and blockers; not done, only automated runs.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- T26, T27 and T36 contracts moved to Built_Contracts.md. The larger hall opens the morning after the fifth close.
- Day 8 starts district effects. Use workingStoves and stoveSlowUntil, and stockOn for tomorrow’s deliveries.
- T29 starts with 21 nodes. Add each node with its effect and update validate:content. J01 waits for R5.
- F08 gains a day of storage because prep has no separate trimming losses. Keep the ingredient cap.
- D09/D10, F06 and respec already have pure helpers. Wire them through commands, session, saves and the screens.
- Phone checks and sound remain postponed.
