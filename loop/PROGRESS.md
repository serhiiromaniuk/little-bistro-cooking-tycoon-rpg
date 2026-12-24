# Progress

Tickets in build order. Details: `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9.
Planners add slices under a ticket, tagged `[simple]`, `[worker]` or `[hard]`. Builders tick slices; only planners tick tickets.

## R0 + R1: playground

- [ ] T01 Repo, Vite, scripts, tests
- [ ] T30 Test harness/fixtures
- [ ] T02 Phaser 4.3 candidate scene
- [ ] T03 Render cap 30/60
- [ ] T31 Hardware test harness
- [ ] T08 Mobile shell
- [ ] T05 Minimal core
- [ ] T09 Lifecycle controller wiring
- [ ] T04 Physical spike on both models
- [ ] T06 IndexedDB primary+backup
- [ ] T07 Isometric projection
- [ ] T10 Hybrid camera
- [ ] T11 Manual/passive task state
- [ ] T12 Basic cooking readiness/burn
- [ ] T32 Lifecycle/save stress suite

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

- T04: run the preview on iPhone 14 Plus and Pixel 10 Pro, then confirm the renderer.
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

## Later

- Sound effects and music (parts of T12 and T28): postponed by the owner.

## Handoff

No code yet, nothing sliced. The first turn plans T01.
