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
- [x] T29 Full seed graph except J01, hidden perks, joint node J02, respec

## R5 + R6: depth and release

- [ ] T34 Content expansion, family lab, 15h shifts
  - [x] [worker] (free) Play a staffed 15-hour shift with real arrivals through the core, then close early and recover from a short wage (Q29, GDD §§3,7).
  - [ ] [worker] Stop a missing cup from freezing Остап once Лев is spent (GDD §3). With no washer on the shift he holds the unplated tea until closing and takes no other order, plates included (15h, seed 3, tea/toast/eggs: 11 of 28 guests lost). Files: src/core/{shift,staff}.ts, src/ui/ShiftTab.tsx, tests/unit/shiftLength.test.ts. Done when: a dish waiting for a ware does not block the cook's other orders, and a shift past Лев's budget either has someone who washes or says plainly that nobody will.
  - [ ] [worker] (free) Give the first week’s comic a third original panel in src/content/comics.ts (GDD §§2,11). Between the tally and tea, show Лев and Міра weighing a bigger team against a family recipe, with a visual clue about how to pursue each. Keep it true even if both are already underway. Done when: tests/unit/comics.test.ts and the existing small-screen replay in tests/e2e/comic.spec.ts cover the new panel and all three fit.
  - [ ] [worker] Draw a short original comic for naming the first family dish. Лев tests the swap, Міра writes the name and suggests putting it on the menu. Add a light explanation when the first late shift is chosen. Files: src/content/{comics,story}.ts, src/core/story.ts, src/platform/snapshot.ts, tests/unit/comic-session.test.ts, tests/e2e/{lab,shiftLength}.spec.ts. Done when: skip, reload and replay preserve the dish and stock, and the explanation tells who cooks after Лев stops and what happens if coverage changes. Test in the existing journeys.
  - [ ] [worker] Make the staffed build pay for its longer day (Roadmap §8). Files: tests/unit/simulation.ts, simulation.test.ts, and tuning only where a measured bottleneck warrants it. Grow from a fresh game to a trained cook, a larger hall and a late shift. Choose a menu the cook covers, stock it for the longer day and keep both heroes working. Derive the deadlock limit from the shift and update book bounds. Done when: 30 days on two district seeds show paid orders after Лев stops, staff work and positive results after wages and upkeep. Keep the existing accounting checks.
  - [ ] [worker] Play an author’s kitchen from a new game (Roadmap §8, GDD §5). Files: tests/unit/simulation.ts and simulation.test.ts. Earn J01, buy ingredients, try, name, price and serve a family dish, using the guest book to choose the menu. Count night trials against stock and the history’s waste, and verify mastery and both heroes’ SP. Done when: a 30-day run sells the dish repeatedly, turns a profit and restores its book mid-run. Resolve any exposed core bugs and keep the existing strategies green.
  - [ ] [worker] Verify R5 against Roadmap §8 and TR §§6,8. Files: tests/unit/simulation.ts, scripts/validate-content.ts, GDD §15. Run 100 days on different seeds for the family, staffed and author builds using the existing audits. Check recipe, guest, item and skill IDs and reachability, including the lab. Compare late-game step time and production payload against §6.1 and the previous plan on this machine. Done when: the three builds stay viable and bounded, and a short note gives seeds, outcomes and any regressions. Keep the long runs out of the routine check.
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

- The staffed 15-hour journey is in `tests/unit/shiftLength.test.ts` (long day, early close, short wage, loan, cook back); no game code changed for it.
- Found: a cook-only late shift freezes on a dirty cup (slice above). With Остап and Тарас on, all 28 dishes were Остап's and Лев did nothing: keep that in mind for «Make the staffed build pay».
- The previous turn's leftovers are committed: lab tastings count as waste (schema 68) and merged browser tests; `clock day regular save timed-run` passed in Chromium and WebKit.
