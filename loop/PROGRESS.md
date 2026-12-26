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
  - [ ] [worker] (free) Make the skill map searchable by Ukrainian name and let a tap on a prerequisite or successor center it and open details. Show the missing route to a selected skill, including both branches of joint nodes, without revealing hidden nodes. Files: src/ui/SkillTab.tsx, SkillTab.css. Done when: tests/e2e/skills.spec.ts finds J02, follows each route and returns at 667×320 with insets, zoom and no page scroll (Q28).
  - [ ] [simple] (free) Write the family lab's tasting combinations in src/content/variants.ts (GDD §5). Give salad, soup, toast and pancakes each two one-product swaps using existing ingredients, at least one good and one failed per base. List the result, Ukrainian tasting note, tags and quality for each. Keep the base steps and ware. Done when: tests/unit/variants.test.ts checks unique pairs, known products, valid resulting recipes and both outcomes per base.
  - [ ] [worker] Open the night lab with J01 (F06+D02, 1 SP each, GDD §§5,8). Let Лев try a swap on a known dish and Міра name a success. Quote actual FIFO cost, quality, tags and stations. Spend stock once, book waste, keep the latest result across reload, guard respec. Files: src/core/lab.ts, state.ts, commands.ts, respec.ts, src/content/skills.ts, scripts/validate-content.ts, src/platform/snapshot.ts, src/app/session.ts, src/ui/NightScreen.tsx and LabTab.tsx. Done when: unit tests cover both outcomes, duplicate taps, insufficient stock, invalid names, refund and reload (Q30).
  - [ ] [worker] Put the family book into service. Resolve saved variations per game by stable ID, including after selling the base book. Wire menu, prices, demand, stock, prep, staff lessons, mastery, tickets, reports, art and snapshot validation. Let Міра export the book locally. Files: src/core, src/platform/snapshot.ts, src/app/session.ts, src/ui, src/scene. Done when: unit tests cover independent saves and stock accounting, and tests/e2e/lab.spec.ts tries a failure and a success, reloads, sells a named dish and exports it (Q30).
  - [ ] [worker] Extend the night schedule to 22:00 and midnight with trained kitchen coverage (GDD §3). Explain missing dishes, show the effective length after staffing or menu changes and keep construction, radar and the closing clock consistent. Files: src/core/shift.ts, guests.ts, clock.ts, src/ui/ShiftTab.tsx, works.tsx, src/platform/snapshot.ts. Done when: unit tests cover coverage, fallback and 18,000 ticks, and tests/e2e/shiftLength.spec.ts plays a midnight shift through reload, wages and report, then closes early on another day (Q29).
  - [ ] [worker] Bring in the freelancer and a returning regular from Day 8 (GDD §6). Give the freelancer a taste for drinks and a longer stay. Let Міра recognize a regular and offer their last favorite when affordable and available, with a fallback and loyalty based on service. Files: src/content/guests.ts, src/core/guests.ts, book.ts, orders.ts, src/platform/snapshot.ts, guest art and book UI. Done when: seeded unit tests verify repeat visits, fallback and forecast, and a browser test follows a regular across two days and a reload.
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

- R4 is built. T29 contracts moved to Built_Contracts.md. J01 starts with the family lab.
- Start T34 with map navigation and tasting data. GDD §§3, 5 now specify long shifts and trials.
- After these slices, finish R5 with original story and art, distinct builds and seeded 100-day checks (Roadmap §8).
- Renderer provisional. Phone checks and sound remain postponed.
