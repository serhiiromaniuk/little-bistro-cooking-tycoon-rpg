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
  - [ ] [worker] (free) Draw Пані Оксана and Пан Тарас as distinct guests in src/scene/characterArt.ts. J05 sends both to the room but neither has a frame. Use free 48×54 slots in row 400 after the critic. Add a small tests/unit/characterArt.test.ts check that records the frames from drawCharacters and verifies every guest type has one and no two figures overlap. Leave the live visit to the J05 browser slice.
  - [ ] [worker] (free) Compare the three joint specializations over 30 days from a new game (GDD §8, §15). Files: tests/unit/simulation-r5.test.ts, tests/unit/simulation.ts if needed. Use the same seed and menu, earn each choice through normal play and record paid orders, losses, upkeep and profit. Done when the opt-in simulation proves each branch was learned, J04 paid its premium and J05 served both new guests, with the existing invariants and a restore after the choice. Keep the existing 100-day comparisons.
  - [ ] [worker] Complete the joint choice in play (GDD §8, Q17). Files: tests/e2e/keystones.spec.ts and affected screens. Extend the existing J05 purchase through the next shift. Verify the radar, both new guests' sprite frames at the tables and their orders in Міра’s book after reload. Then refund it, learn J04 with both heroes and check the 120 ₴ increase in the confirmation, shift estimate and next evening's actual upkeep. Use the real scheduled visitors and fix any discrepancies.

- [ ] T35 Release candidate checks
  - [ ] [worker] Check a busy evening at both landscape sizes with safe insets (Q28). Files: tests/e2e/late-game.spec.ts, late-game-fixture.ts, affected report UI and CSS. Replace the empty Day 40 report fixture with a closed day including the critic, staff, a long named family dish, shortages, wages and history. Verify these sections actually render, then check text and controls for clipping and overlap with the fullscreen note open and dismissed. Keep the existing pause and night checks.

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
- Q29: play a late shift and judge whether the staff coverage and early close are clear. Only automated runs so far.

## Later

- Sound effects and music (T09 audio hooks, T12 cues, T28 audio and Q21, the record player's music): postponed by the owner.

## Handoff

- R5–R6 is the last section. T34 needs the two J05 guest frames and proof of the choices in play. T35 needs a populated evening check.
- The critic and Остап shared atlas pixels. The critic now starts at x=1200, y=400. Use separate slots for the two guests.
- The 20-day browser run covers repeated scene counts. The shorter day test covers the payment, reload and first new morning.
- `npm run check` passed. The full browser run failed on the old link count in both engines. The corrected keeping and day specs and all four timing tests passed separately.
- Phone checks and sound are postponed. WebGL remains provisional.
