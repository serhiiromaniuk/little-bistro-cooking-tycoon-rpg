# Progress

Tickets in build order. Details: `docs/Little_Bistro_Technical_Requirements_and_Tasks.md` §9.
Planners add slices under a ticket, tagged `[simple]`, `[worker]` or `[hard]`. Builders tick slices; only planners tick tickets.

## R0 + R1: playground

- [ ] T01 Repo, Vite, scripts, tests
  - [x] [worker] Scaffold the app: npm project with lockfile, TypeScript 7 strict, Vite 8, React 19, Vitest 5, ES modules, `engines.node` >=22.12. A React shell in Ukrainian shows the game title and a «Грати» button that opens an empty game screen. Scripts: `dev`, `build`, `preview`, `typecheck`, `test` (non-watch), `check` (typecheck + test + build). No linter, no Phaser yet, no `validate:content` yet (T02 adds it with the first content). Vite `base` is relative so any static host path works. Files: package.json, vite.config.ts, tsconfig.json, index.html, src/main.tsx, src/app/App.tsx, src/styles/, tests/unit/. Done when: `npm ci && npm run check` pass from a clean clone and a unit test covers a real function (e.g. the title/game screen switch), not `expect(true)`.
  - [x] [worker] Add `@playwright/test` 1.66.1 (its Chromium 1260 and WebKit 2413 are already installed here and launch) and the `test:e2e` script: Playwright `webServer` builds and previews the production bundle on a fixed port with `reuseExistingServer: false`; Chromium and WebKit projects with touch and an 844x390 landscape viewport; trace and screenshot only on failure; ignore the report folders in .gitignore. Add a shared `test` fixture that fails any test on console errors, page errors or requests to another origin. Update README.md (Ukrainian): status line and the exact commands. Files: playwright.config.ts, tests/e2e/fixtures.ts, tests/e2e/smoke.spec.ts, README.md. Done when: the smoke test taps «Грати» with a real touch tap in both browsers.
- [ ] T30 Test harness/fixtures
  - [x] [worker] Add the harness build from TR §7.2: `build:harness` runs Vite in mode `harness` into `dist-harness/` (ignored by git) with a compile-time constant `__HARNESS__` = true; it is false in the normal build, so that code is removed. In harness only, expose `window.__bistro` with `{ commit, mode }` (commit read from git at build time, `unknown` if git is missing); later slices add read-only state and fixture loading there. `test:e2e` serves both builds on two ports: the smoke test uses `dist`, other specs use `dist-harness`. Files: vite.config.ts, src/app/harness.ts, playwright.config.ts, tests/e2e/harness.spec.ts, README.md. Done when: E2E shows `__bistro` present in the harness build and absent in the normal one, and a test finds no `__bistro` text in the files of `dist/`.
  - [x] [simple] Add a GitHub Actions workflow for pushes to `main`: checkout, Node 24 with npm cache, `npm ci`, `npm run check`, `npx playwright install --with-deps chromium webkit`, `npm run test:e2e`; upload Playwright traces only on failure, kept 7 days. No deploy, no secrets, `permissions: contents: read`. Files: .github/workflows/ci.yml. Done when: the YAML parses and each `npm run` name in it exists in package.json.
- [ ] T02 Phaser 4.3 candidate scene
  - [x] [worker] Add the start layout as typed data and the isometric math. Layout (GDD §4): kitchen with fridge, cutting board, one-burner stove, sink, counter, serving pass; dining room with 2 tables, entrance, cash desk, dish return. Each entry has a stable ID, zone, grid position, footprint and interaction anchor(s); the pass has an anchor on both sides. `src/scene/iso.ts` has pure `project`/`unproject` (TR §3.3 formulas) and a depth key with a stable ID tie-break, no Phaser import. Add `scripts/validate-content.ts` behind `validate:content` (unique IDs, positions in bounds, no overlapping footprints, anchors on free cells) and put it in `check`; Node 24 runs `.ts` directly, so no extra runner. Files: src/content/layout.ts, src/scene/iso.ts, scripts/validate-content.ts, tests/unit/. Done when: unit tests cover project/unproject round trips and depth ties, and the validator rejects a broken layout for each rule.
  - [x] [worker] Add `phaser` pinned to exactly 4.3.0 (import only from `phaser`; docs of this version are in node_modules/phaser/skills) and draw the static graybox: `createGame(parent, profile)` with an explicit WEBGL or CANVAS type, no physics, `audio: { noAudio: true }`, Scale FIT centred at 960x540. Load Phaser with a dynamic import so the title screen appears first. Graybox art is drawn once at boot into one atlas texture used by both renderers; floor and walls are one precomposed image; stations and tables come from src/content/layout.ts with foot anchors and depth keys. Exactly one game instance, destroyed on leaving the screen, safe under React StrictMode. In harness, `?renderer=webgl|canvas` picks the renderer and `__bistro` reports the renderer actually in use; the default is WebGL and provisional. Files: src/scene/game.ts, src/scene/BistroScene.ts, src/scene/grayboxAtlas.ts, src/app/. Done when: E2E in both browsers and both renderers reports the requested renderer, a screenshot is not blank, and leaving and re-entering 5 times leaves one canvas and one game.
  - [x] [worker] Bring the scene to life: 2 heroes + 10 NPC (`?scene=base`) or 20 NPC (`?scene=stress`) with a simple walk animation along fixed waypoints; this movement is a renderer fixture, labelled as such, and T07 replaces it. Re-sort depth only for moving sprites. Tapping a station, table or hero shows an outline at once; hit areas are larger than the sprites and go through the current camera transform, and the frontmost target wins. Add the DOM HUD of GDD §12 layer L0 with static text for now (day/time, cash/rating, pause; two hero portraits, overview button), 44 px targets, HUD taps never reach the canvas. `__bistro` gives the screen point of a target ID so tests can tap it. Files: src/scene/, src/ui/Hud.tsx, tests/e2e/scene.spec.ts. Done when: E2E with real touch taps selects the right target in both browsers and both renderers, a tap on overlapping targets picks the front one, and a HUD tap selects nothing.
- [ ] T03 Render cap 30/60
  - [x] [worker] Add render profiles: cap 60 or 30 and size 960x540 or 1280x720, defaults 60 and 960x540, `?fps=` and `?size=` in harness. Use Phaser's own loop with `fps.limit` / `game.loop.setFPSLimit()`, no second rAF loop. Count real draws on the game `POST_RENDER` event; `game.loop.actualFps` counts rAF callbacks even when capped, so never report it. Changing the cap must not change movement speed. The backing canvas never exceeds the profile size, whatever the DPR. Files: src/scene/profile.ts, src/scene/game.ts, tests/e2e/render-cap.spec.ts. Done when: E2E with a simulated 120 Hz `requestAnimationFrame` (addInitScript) shows draws near 60 and near 30 while callbacks are near 120, a sprite covers the same distance per second at both caps, and at DPR 3 the canvas keeps its profile size.
  - [x] [worker] Add the perf sampler and dev panel of TR §6.2, harness build only: a fixed ring buffer of 1800 rendered-frame intervals; average FPS, p50, p95, share of intervals >50 ms, draws vs rAF callbacks, input latency from pointer event to the next drawn frame, live objects and textures. Metrics with no source yet (tick, save, audio) show `N/A`, never a made-up value. The panel is DOM, updates at most twice a second and can be hidden; «Export JSON» downloads the summary with commit, renderer, size, cap, scene and user agent. Files: src/platform/perf.ts, src/ui/DevPanel.tsx, tests/unit/perf.test.ts, tests/e2e/perf.spec.ts. Done when: unit tests check percentiles and buffer wrap on known samples, and E2E downloads JSON for base and stress whose profile matches the URL.
- [ ] T31 Hardware test harness
  - [x] [worker] Add a timed run to the harness and the owner's phone guide. `?run=10` records that many minutes: whole-run totals plus one summary per minute (bounded, no raw frames kept), a count of times the page was hidden, then a result screen with «Export JSON» and a copy button; a hidden page marks the run as interrupted instead of counting the gap as a frame. A harness start screen offers renderer, size, cap, scene and duration as large buttons, so no URL typing on a phone. Script `preview:phone` builds the harness and serves it on the LAN (`--host`). Guide in Ukrainian with the exact steps for iPhone Safari and Pixel Chrome, the TR §6.3 protocol, the 5 min hidden test, 20 lock cycles, and the evidence template, every result left empty. Link it from README.md. Files: src/platform/perfRun.ts, src/ui/HarnessStart.tsx, docs/Device_Testing.md, tests/. Done when: E2E finishes a short run started by taps and exports it, and a unit test shows a hidden gap is not recorded as a slow frame.
- [ ] T08 Mobile shell
  - [x] [worker] Make the shell fit phones (TR §5.1): `viewport-fit=cover`, `100dvh` with fallback, safe-area insets around the HUD and panels, `touch-action: none` only on the game area, no page scroll or bounce in the game. Resize and rotation re-fit the existing game without recreating it. In portrait a rotate hint covers the game, blocks taps and sleeps the Phaser loop; T09 later moves this into the pause controller. Files: index.html, src/styles/, src/platform/viewport.ts, src/ui/RotateHint.tsx, tests/e2e/viewport.spec.ts. Done when: E2E at 667x320, 844x390, 926x428 and 915x412, with simulated insets on the left and on the right, finds every HUD control fully visible, at least 44 px and not overlapping; tapping a station still hits it after rotating to portrait and back; draws stop in portrait.
  - [x] [worker] Add fullscreen on start: «Грати» calls `requestFullscreen` inside the tap when supported, then tries `screen.orientation.lock('landscape')`; both promises are handled and the game starts at once without waiting for them. If either is missing or rejected, the game runs in the visible area with one short dismissible note that suggests the Home Screen (texts in Ukrainian, no install promise). Leaving fullscreen never leaves a stuck overlay. Files: src/platform/fullscreen.ts, src/ui/, tests/unit/, tests/e2e/fullscreen.spec.ts. Done when: tests cover API missing, sync throw, rejected promise and success, and in each case the game screen accepts a station tap.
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
- T03: on both phones, check with the dev panel that real draws stay near 60 and 30 (see TR §6.1, 60 Hz note).
- T31: follow `docs/Device_Testing.md` on both phones (profile runs, 30 min run, 5 min hidden, 20 lock cycles) and fill in the empty results; this also covers the T03 and T04 checks.
- T08: check safe areas, rotation, touch and browser chrome on both phones; no physical device test has been run. Also tap «Грати» on each: Pixel Chrome should go fullscreen and landscape with no note; iPhone Safari should show the Home Screen note (none when opened from the Home Screen); leave fullscreen and confirm the game still takes taps.
- T21: choose static HTTPS hosting. Suggested: Cloudflare Pages.

## Later

- Sound effects and music (parts of T12 and T28): postponed by the owner.

## Handoff

- All T08 slices are built; T08 still needs the owner's device check. T05 has no slices yet.
- `src/platform/fullscreen.ts` never rejects; `App.play` calls it inside the tap. T09 should pause on fullscreen/orientation changes and fold in `viewport.ts`.
- E2E: headless Chromium really goes fullscreen (exit it before `setViewportSize`); mobile WebKit has no Fullscreen API, so it shows the note.
- WebKit drops init-script stubs of DOM prototypes; stub after `goto` (see `fullscreen.spec.ts`).
- `targetPoint` only returns uncovered points; use `targetRect` to test that DOM does not cover a station.
- Phone testing remains deferred; renderer selection stays provisional. Sound is postponed.
