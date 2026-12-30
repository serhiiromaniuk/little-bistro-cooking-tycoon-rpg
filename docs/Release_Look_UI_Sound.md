# Release: look, interface, sound

Tickets T45–T53 in TR §9 point here. The style itself is in [Style_Guide.md](art/Style_Guide.md) and [style-target.jpg](art/style-target.jpg). Where TR, the GDD or the Style Guide says otherwise, this document wins, and the slice that builds the thing corrects them. All numbers are TUNE unless they are a limit.

## Goals

1. The room fills the phone and is as rich and sharp as the style target.
2. Nothing the player sees is a flat placeholder.
3. Guests differ, and everybody walks, works and eats with real motion.
4. The screen shows only what the next decision needs.
5. The bistro can be heard, and can be silenced.

No game rule, balance number or saved field changes. `SCHEMA_VERSION` stays. This does not hold for T54–T62 ([Playtest2.md](Playtest2.md)).

**Order:** T54–T62 ([Playtest2.md](Playtest2.md)), T63, the rest of T48, then T50. T51–T53 wait for the owner. One ticket after the other. T49 is merged into T59. Where Playtest2 differs from this document, Playtest2 wins.

## Where we start

Measured on 2026-12-27 at 844×390, density 3:

- Lev is about 31 CSS px from sole to crown, without his hat, and his head 9. One world unit is 0.77 CSS px in the kitchen view, and a sprite is stretched about 2.3 times on each axis.
- The kitchen view zooms only 1.06 against 0.82 in the overview: the camera keeps full-width strips free for a HUD that sits in the corners.
- Ten station signs, two ware signs and a three-line status box stand on the screen before the first guest.
- One figure takes about 2.5 s to build and render on this machine's CPU.

## (a) Art quality and coverage — T45, T46

**Framing.** The floor is a diamond, so the corners of the screen are free. Zone views fit the active zone to the height of the screen and the HUD lives in the corners. Shift the view where a HUD box would cover a station, table or guest of that zone. The HUD is compact at 667×320 and with «Великий текст», not by the camera's choice. The room shrinks to clear it, and never below release acceptance 1; if even that leaves something covered, the view that covers the least wins. The hall view and the overview keep the bistro's name beside the door on screen as they keep a chair. The menu board (right of the hall) and the containers join a view when that covers nothing tapped and the room shrinks by at most 7%, in the overview 40%. The fit reserves space for the work panel and first message when it can, and counts every chair and till place as taken. During hand work the panel counts as a fixed part of the HUD so the camera can keep the board and stove clear. Other panels, messages and guests coming and going leave the room still.

**Canvas.** It takes the shape of the viewport, from 16:9 to 20:9, and is 900 px high («Висока», the default) or 720 («Економна»). That is at most 2000×900, fewer pixels than the 1920×1080 trial. The world stays 960×540 units. If the high setting averages under 45 rendered FPS over ten continuous active seconds at the 60 FPS cap, drop to 720 once for the session; a pause, resize or change of cap starts the count again. An explicit `?size=` in the harness is never changed.

**Sprites.** Render sprites directly at 3× of the logical frame. Tap areas are the silhouettes of the models plus a margin of 8 CSS px that never enters another silhouette; the active hero has none (Playtest2 §5).

**Files.** Blender → `art/out/` → `art/pack.py` → `src/scene/art/`: lossy WebP sheets of at most 2048×2048 with a Phaser JSON hash, 2 px between frames, trimming allowed because the JSON keeps the full size and the foot. Sheets: stations, food, ware, decor, signals, and one per person. The sheet is the smallest unit: `art/game.py -- lev` renders all frames of that sheet and lists them for this run; `pack.py` packs only listed sheets, refuses unknown names and incomplete sheets, and leaves the others alone, so stale or missing files in `art/out/` do no harm. The room is its own picture at 2.5×, cropped to its bounds (1,670 px wide); only the current one is loaded and in memory, the other comes when the hall grows, and the hall's wall and floor colours are multiplied in where its half-size mask (`room-mask.webp`) is opaque. After painting, only the canvas stays. A change of room or colours drops it before loading the source and mask again. The kitchen always keeps the plaster and brick of the style target.

**Figures.** Scale 1.05 instead of 0.9 and a head 1.2 times larger, in a 64×72 frame with room for swinging arms. Keep the feet at the core position and use (32, 67) in the frame. The bare crown is 52.3 units above the foot and the head measures 17.5 units.

**Coverage.** Each line ends with no canvas-drawn picture left behind it:

| Where | What |
|---|---|
| Room | Brick, window, wall lamps with baked warm light, shelves, plinths, both sizes, both terrace states |
| Food | 16 dishes and variants, 85 frames at 36×27: raw, each step, served, and heating and burnt where applicable |
| Ware | Clean and dirty plates and cups; the pieces on the rack, drainer and counter follow the counts |
| Signals | Bubbles, heat stages, progress, patience, order tags, the next dish and the hint arrow in one set of shapes |
| Bought things | Every decor piece, containers, chalkboard, name sign, and any other item the player buys for the room |
| Interface | Hero, staff and guest portraits, 19 ingredients, 18 shop items, dishes, skills, status and section icons |
| Story | Title picture, app icons, the 17 comic panels re-rendered with the same figures and sets |

Ukrainian lettering is never baked into a picture. State shapes from the Style Guide stay: colour is never the only sign.

## (b) Character variations — T47

- **Ordinary guests** (`student`, `grandma`, `office`, `couple`, `gourmet`, `freelancer`): four looks each. Looks differ in at least three of hair, skin, build, age, clothes and accessory, and include women and men; `grandma` stays a grandmother. The type's own silhouette and accessory remain, so a type is still known at a glance.
- **Named people** (heroes, staff, `regular`, `oksana`, `taras`, `critic`): one look each, never shared with a passer-by.
- **Choice.** A pure function of the guest's type and ID (`g<day>-<number>`): the number plus an offset from day and type, modulo 4. So neighbours in number never look alike within a type, and a reload changes nothing. The same look may return when others came in between. Nothing new is saved.
- **Couple.** Four paired designs in the `couple()` builder; still one seat, one foot and one order.
- **Data.** Looks are entries of `CAST` in `art/people.py` (pairs in `COUPLES`), named `student-1` … `student-4`. A look's portrait comes from the same entry. The guest book shows the type's name and first look.

## (c) Animation — T48

**Making frames.** `person()` takes a pose: hips, knees, shoulders, elbows, lean, head turn and height, and a tool. A clip is a small function from phase to pose. The body is rebuilt for each frame; there is no rig. Render two directions, front and back three-quarter, and mirror them for the other two. Lev's work has one, turned right and mirrored: on the screen he stands beside every station except the pass, never behind it. The first frame alone must tell the work. `clips` and `cast` in `src/scene/motion.ts` repeat `CLIPS` in `art/game.py`; a unit test compares them with the sheets.

| Who | Clips (frames) | Total |
|---|---|---|
| Hero | idle 2 and walk 8 and carry 8, each in 2 directions, and the two-handed tub walk `haul` 4 in 2; Lev's work 6 each, Mira's 4 each; reach 3; Lev also gather 3, pour 2 | Lev 70, Mira 57 |
| Staff | idle 2, walk 8, carry 4, in 2 directions; two kinds of work, 4 each (reach 3); the cook also gather 3, pour 2 | 35–41 |
| Guest look | idle 2; walk 8 in 2 directions; sit 2; eat 4; pleased 2 | 26 |

Reach and gather play their frames there and back. Lev's work is chop, stir, wash, reach, gather, pour. Mira's is write, clear, reach, talk. Lev, Mira and the helper hold the tub in both hands walking, standing and at a second dirty table. Staff: helper clear and wash, waiter write and reach, cook chop, stir, gather and pour, assistant chop and wash. About 1,000 frames; keep one slice under 300. Objects add about 60.

**What plays when.** Guest: queue, idle; to the table, to the till and leaving, walk; ordering and waiting for food, sit; eating, eat; paying, idle; smiling at the table, pleased, which is a seated clip. In the line only the bubble tells a smile. A guest returning ware has it in the hand they walk with, so guests walk with that forearm raised and keep it so if they stop. A standing picture stores the point of its hanging near hand. Heroes and staff:

| Operation | Clip |
|---|---|
| `chop`, `wash`, `clear` | the same name |
| `mix`, `assemble`, `heat` | stir, at the counter or the stove; plating a dish with its own words for it (tea, soup) is pour |
| `take` at the products and the tea corner | gather: the near hand keeps the load, also at the second source |
| `order`, `board` | write |
| `warn`, greeting | talk |
| `pickup`, `deliver`, `return`, `pass`, putting on and taking off the stove, payment | reach; who has no such clip stands in the first carry frame |

Greetings, orders, handoffs and payments end in the core at once. `session.ts` turns their events into a short cue for one person, which the scene shows for about 0.5 s, or until that person walks or starts other work; it is not saved and the core never waits for it. `GUEST_GREETED` is Mira's. `ORDER_TAKEN` and `ORDER_PAID` go to their `characterId`; with null there is no hero to move. `FOOD_SERVED` names Mira also when the waiter carried the dish, and `byStaff` marks who cooked it, so a handoff comes from the change in that person's hands. `WORKER_DONE` cues the worker, which also tells the waiter's order from an electronic one. Unit tests check each cue after the task is gone. At work a person faces the station and is drawn over it, or it would hide their hands.

`session.ts` gives the scene what it lacks: walking direction of heroes, workers and guests, and the ware a guest returns. In the harness `spriteFrame(id)` keeps answering with the character (`lev`, `student`) and the new `spriteClip(id)` with the animated frame, so tests of identity stay valid.

**Playing.** A walk frame comes from the distance covered, two cycles per cell, so feet do not slide and a pause stops them. Work frames follow game ticks. Idle and eating run at 2–6 frames a second. Food in hands is a separate sprite on a hand point stored with the frame and mirrored with it. Guests sit on a chair that stands at each seat. The chair is a picture of its own, drawn also when it is empty, and no sit or eat frame contains one. While a couple orders, waits or eats, a bench (`bench`, once bought `comfy-bench`) takes the chair's place. `src/scene/seats.ts` puts chair and guest 0.78 cells behind the middle of their own table, facing it, on the stored side of the chair; the core seat is the cell where the chair is drawn (Playtest2 §5). On the left everything is mirrored, the laid table too. `art/game.py` cuts what the table hides out of the seated frames at the same distance, and the scene draws them over the table and under the dish. Change both numbers together, and the table's shape only with the guests. Objects get at most 4 frames: steam, flame, sizzle, sink water, fridge and entrance opening. Reduced motion holds the first frame and keeps every state sign; the doors of the fridge and the entrance only stand shut or open. Nothing animates off screen.

**Loading.** The first frame needs the heroes, objects, current room, built terrace and one standing sheet with front and back views of all ten guest types and four workers. Load two at a time, with staff on shift first, then guests in the room and the day's arrivals in order. Reserve at most six looks, evicting only unused ones. Standing figures cover delays, failures and a full cache. Downloads can finish during a paused restore, but the picture changes only on resume.

**First visit.** The page loads only what the title and the first shift need. The service worker, which downloads the whole build, is registered on a first visit only when the first morning can be played, not on the title; a returning player has it already. Until then the title shows no offline status. The same note, with its progress, failure and retry, stands on the title and in the pause menu, and «Офлайн готово» still appears only after the check. If the scene or a picture required for its first frame fails to load, the player sees that error and nothing is registered until a morning works.

## (d) Interface — T49, T50

**Shift screen.** What stands there without a tap:

| Corner | Content |
|---|---|
| Top left | One line: time, cash, rating. Tap: the day so far, shift, stop list, all notices. |
| Top right | «Бістро» and pause; «Відкрити» in the morning |
| Left | Up to three orders: number, dish picture, table, patience. The first also says its next step or its reason. Tap one for its guest, price, substitution, warning, «Першим», «Попередити», «Відмовити», which still asks once more. «+N» beside the third opens them all. The list never scrolls. |
| Bottom left | Two portraits with a status icon and at most three words; the other hero's most urgent need; «Огляд» |
| Bottom right | At most three actions that are possible now: break, throw away, queue, repair, set aside |

In the room a patience bar sits just over a seated guest's head; over somebody on their feet (line, way, till) it is smaller and shows only below half. Bars that would overlap are stacked.

More orders or actions than three show as «+2», and one tap opens the full list. Where a third one would reach the portraits (large text with safe edges on a small phone), it waits behind «+N» too. A critical alert stays visible during hand work.

**Removed from the permanent screen:** station signs, ware signs, the captions over the staff, «Видача n/m», today's served and lost, prices, the «Увага» box, «Назад» (moves to pause), «Без підказок» (already in pause).

- A station's name shows for 2 s when the active hero arrives, never permanently (Playtest2 §5). Tables keep a small number. It is the table's own and looks different from an order's place in the cooking line, which changes with «Першим». A full pass says so at the pass.
- Ware has no number: its stacks and the pieces on the rack show the count. A missing clean plate or cup is said in the reason on the ticket.
- One hint at a time, at most two lines and one button. A hint, a message and a context panel never show together: panel first, then message, then hint.

**Other screens.** Night and «Бістро»: a rail of sections with icon and name on the left, one content column, one main button. Shop, stock, menu and staff are cards: picture, name, price, one line of effect; the rest opens on tap. The evening report starts with three numbers (result, guests, rating) and one piece of advice; tables sit under «Докладніше». Title, pause, settings, comics, save errors and the rotate hint use the same parts.

**Parts.** One small set in `src/ui/` used everywhere: button (main, quiet, danger), icon button, chip, card, panel, tab rail, meter, toast. One filled main button per screen; the rest are quiet. Colours, spacing (4, 8, 12, 16), radii and type sizes are CSS variables. Reading surfaces are paper #F4EAD8 with ink #3E3028; the HUD is slate. Headings and numbers use one bundled OFL font with full Ukrainian letters, at most 60 KB, licence beside it; body text stays the system font. Transitions last at most 200 ms, transform and opacity only.

**Accessibility.** Text at least 14 px, 13 for secondary; «Великий текст» makes it 1.2 times larger. Contrast 4.5:1, 3:1 for icons and borders. Controls and list rows are at least 44×44 CSS px; places in the room and overview taps follow Playtest2 §5. Visible focus, keyboard order and a spoken name for every control and icon. Shape or word beside every colour. A tap alternative to every gesture. Stations, tables and heroes are also reachable in the list «Місця й дії», by touch, keyboard and screen reader, with the reason when an action is blocked. A panel keeps the focus inside and gives it back when closed. Reduced motion and opaque panels stay. Every word is Ukrainian, short and in the words the game already uses.

## (e) Sound — T51, T52

This is the starting position. The first two slices of T51 are the Opus and Sol discussion: one agent tests and rewrites this section, the other checks that revision. Building starts only when the model that did not write the last revision approves it (`loop/PLAN.md`). Neither can hear: judge by loudness, peaks, length and spectrogram pictures, and never write that something sounds good.

- **Effects.** Recorded CC0 sounds where the ear expects a real object (knife, plates, door, coins, steps); synthesis for sizzle, boil, steam, signals and interface taps. Kenney's audio packs are CC0 and need no account; check the licence of each file when downloading. No Freesound: its originals need an account.
- **Music.** Our own short pieces, written as notes in a script and rendered with synthesised plucked strings, soft keys, bass and brushes: one for the shift, one for evening and night, and one that replaces the shift music once the record player is bought. No imitation of an existing song.
- **Building.** `sound/make.ts` runs with Node alone and `ffmpeg` encodes; numpy is not installed. Used originals lie in `sound/src/` and `sound/SOURCES.md` gives file, author, address, licence and date. Results are committed to `src/assets/sound/`. Nothing is fetched at run time.
- **Format.** MP3: Safari, Chrome and the test browsers all decode it. Effects mono 64–96 kbps, music 96–128. Loops carry 0.1 s of repeated sound at each end and play between loop points, so encoder padding is not heard.
- **Playing.** One Web Audio context in `src/platform/audio.ts`; Phaser's audio stays off. T51 writes one table that maps every sound to a command result, a tick event or a change between two states: the core has no event for a dish getting ready or burning, a breakdown or low patience. A restored save sets the starting point silently. Nothing here changes the state. At most 8 sources at once, music and ambience included; signals (ready, burning, guest losing patience) push out steps and ware. Two or three versions of frequent sounds with small pitch changes.
- **Mix.** Effects peak between −9 and −3 dBFS, music near −20 LUFS, ambience near −28. The loudest eight sources mixed together by the script stay under −1 dBTP. Loop seams are checked in the decoded file. Music drops 6 dB under a critical signal.
- **Control.** «Звук» in pause and on the title: one mute switch and sliders «Ефекти», «Музика», «Атмосфера», kept with the graphics preferences. Defaults 80, 45 and 50%. Sound starts with the first tap on «Грати» or «Продовжити».
- **Silence.** Pause, a hidden page and a lock stop everything, and no old sound plays on return. A refused context, a file that fails to decode or one that finishes decoding after a pause leaves the game playable and quiet. Every sound has a visible twin.
- **Listening page.** `?sounds=1` in the harness lists every sound with a play button, so the owner can name the ones to change.

**Sounds needed:** door, steps, chop, stir, sizzle, boil, dish ready, burning, plate, cup, wash, clear, order taken, payment, guest pleased, guest leaving, breakdown, tap, buy, new skill, day opened, day closed; quiet room, street or rain outside.

## Budgets

| What | Limit |
|---|---|
| Download before the title and first shift can start | 5 MB |
| Offline cache of one version | 15 MB: art 9, sound 3, the rest code and fonts. The kept previous version is reported separately. |
| Textures in memory | 96 MB in the fullest late-game room, by real sheet sizes, including the repaint peak with the new canvas, source and mask, two looks in flight and Phaser's text textures. Over it, cut in this order: looks in memory from 12 to 8, room at 2.5×, staff frames, then looks from 8 to 7 to 6 for the street. `art/budget.py` reads the real sheet of every look. |
| Outside picture and its moving parts (T61) | One picture of 1400×800 world units, from 1 px per unit: 4.5 MB in memory, up to 7 at 1.25, 150–250 KB to download; one 512×512 sheet, 1 MB. Inside the limits above. |
| Room source (T60) | The larger room frees 9.44 MB after painting. Reserve 4 MB for new kitchen art. |
| Decoded sound | 32 MB: effects 8, ambience 4, one piece of music 20, which is at most 50 s in stereo or 100 s in mono |
| Draws | 60 FPS and frame limits of TR §6.1, with 2 heroes and 20 people |

**Projection.** The last T45 slice scales its trial clips up to complete sheets (60, 48 and 26 frames), adds the object sheets, icons, portraits and comics, and for memory the larger room's source picture and repaint surface and two loads in flight. A broken limit is met by these cuts, in order, and the projection is run again; the cast is not expanded before every limit holds.

- **5 MB start.** Loaded later, when first needed: staff, looks not due on Day 1, the larger room and terrace, night pictures, comics after the first, music. Then WebP quality from 85 to 75 for the sheets that remain.
- **9 MB art.** WebP quality 75 for people and comics; walk and carry from 8 to 6 frames; guest sheets at 2.5×; comics at 2×.
- **96 MB textures.** The order in the table.

**T45 trial.** After `npm run build`, `python3 art/budget.py` projects 3.09 MB to start, 5.49 MB of art, 11.41 MB offline including 3 MB reserved for sound (another 11.41 MB for the previous version), and 93.47 MB of textures. The original 115.27 MB fell to 105.83 with eight looks, 98.37 with 2.5× rooms and 93.47 with 36 staff frames.

T61 counts the packed kitchen sheets and 4.80 MB for the lane with both patches plus 1.05 MB reserved for motion. With six looks and two more in flight, the projected repaint peak is 95.98/96 MB. On desktop at 844×390, a real expanded-room floor change measured 69.52 MB in Chromium and 69.55 MB in WebKit, including text, both lane patches, source, mask and new canvas; releasing the source and mask freed 9.44 MB. After an offline harness reload, initial paint measured 49.54/49.57 MB and the later resident scene with both patches 59.85/59.89 MB. These are RGBA source-dimension estimates, not GPU or process memory; the night fixture does not fill all six looks or both in-flight slots.

T61 start measurement (2026-12-30): a fresh production visit through the first playable morning transferred 2.275 MB in Chromium and 2.275 MB in WebKit, including the lane and street; text assets used gzip, WebP and fonts were sent as-is. Offline installation was excluded and later downloads settled. The conservative `art/budget.py` projection includes the lane and street: start 4.74/5 MB, art 7.02/9 MB, offline 13.98/15 MB, resident textures 86.55 MB and repaint peak 95.98/96 MB. Actual compressed bytes depend on hosting; real-phone startup timing remains pending.

T61 desktop stress (2026-12-30, headless Canvas, 844×390, 60 cap, two heroes and 20 people): Chromium 161 at 1948×900 rendered 644 intervals, 58.03 FPS, p50 16.7 ms, p95 19.5 ms, 0.16% over 50 ms. WebKit 27.2 had already dropped to 1558×720 and rendered 462 intervals, 42.07 FPS, p50 23 ms, p95 26 ms, 1.73% over 50 ms; it misses the 60-cap targets even after the existing resolution drop. Both held 106 textures and 549–550 objects across 20 scene replacements; Chromium held 17 title listeners. These are desktop software-renderer measurements, not phone results; the phone gate and renderer choice remain provisional.

T63 smoothness (2026-12-30, headless desktop Canvas, 844×390, 60 cap; a shared machine, so take ±3 FPS). In Chromium a camera that rests for six draws has the lane laid once into a picture of the screen's size (7.2 MB at most; projected textures 93.75 MB, repaint peak still 95.98 MB, since it is given back while a room loads). Scaling the lane anew had cost about a third of a frame. Full cast, mean FPS and p50/p95 frame intervals:

| | Chromium 161, 1948×900 | WebKit 27.2 |
|---|---|---|
| Stress spec, about 11 s | 58.9, 16.7/17.9 ms | 39.5, 25/29 ms (1948×900, then 1558×720) — miss |
| Resting overview | 60, 16.7/17.5 ms | 1948×900: 42.3, 23/26 ms — miss; 1558×720: 58, 17/20 ms (53 in another run) |
| Panning | 58.2, 17/18.5 ms | 1558×720: 55.8, 17/24 ms |
| Zooming | 58.4, 17.1/18.3 ms | 1558×720: 58.6, 17/18 ms |

The WebKit column is from before the change below.

**WebKit Canvas (T48, 2026-12-30).** A frame of the sharp full cast took about 22 ms there: 10 to present a canvas of that size with nothing on it, 2.5 for the game's own step, 4 for the still lane, 3 for the full-screen tint, 3 for the rest. So the lane's pictures now lie in the page under a transparent canvas (`underlay` in `art.ts`) and the hour's colour over them there; the canvas washes only the moving parts, `source-atop`. This works because WebKit's tint is a plain alpha wash, not Chromium's multiply. Paused pictures at noon, evening, frost and rain differ from the old ones by at most 6 of 255. No texture was added. In every renderer a box check comes before the outlines of what the rain passes under (1 ms less in WebKit), and drops off the screen or under the floor are not drawn.

The full cast on a rainy day from the first draw, about 12 s, the walk on a simulated 120 Hz screen at the 60 cap, 844×390:

| | Chromium 161 | WebKit 27.2 | WebKit before |
|---|---|---|---|
| 1948×900, mean, p50/p95 | 58.7, 16.7/18.7 ms | 55.4–57.1, 17/20–21 ms (5 runs) | 45.4, 21/25 ms, dropped to 1558×720 |
| 1558×720 | 59.4, 16.7/17.6 ms | 58.6, 17/18 ms | 58 |
| Walk, callbacks/s (over 108) | 120 | 114–116 | 78–83 |

All meet TR §6.1, WebKit at 1948×900 by about 1 FPS (54.8 once before the hidden drops went), so little may be added to its canvas. Tried and dropped there: a canvas kept on the CPU (`willReadFrequently`) presents in 2 ms but draws the scene in 37; a second canvas copied 1:1 for the lane or the room gains nothing; tinted copies slowed the walk to 29 FPS. No phone has run this, and players get WebGL, whose lane is drawn as before.

**The moving sheet (T61).** `street` holds every moving part and is counted as a full 512×512, so it may grow to that and no farther. Each part has its own clock in game ticks (`src/scene/street.ts`). The clock stands while the camera has taken what the part shows off the screen; what leaves the screen or comes onto it by itself goes on, and the visitors wait at most 10 s. What stays in place also stops before it gets within 8 CSS px of a place that can be tapped, or under a mark, a face or an open panel, and a glint under one is not drawn. A visitor goes on and thins out unseen there, or it would hang and no other would come. The HUD is opaque and stops nothing.

**Light and weather (T61).** The hour's tint and the rime of a frosty day (`src/scene/sky.ts`) lie between the lane and the room, so nothing inside changes its colours. Lit panes, their glow, drops and rings are frames of `street`. The rain does not stop for what lies over it: a drop or ring under a place or a mark is not drawn. Rings open only on open water and paving (a move of the lane's scenery in `art/lane.py` moves them too), and reduced motion draws no drop.

In the seeded rooms at 667×320 the counts and the ready triangle are told apart in grey, but the three dishes on the pass are too small to name in the full hall: T59 must keep their names in the order list.

T60 desktop stress measurement (2026-12-29, headless Chromium 161, Canvas, 844×390 viewport, 1948×900 render, 60 cap): 646 rendered intervals over about 11 s, 59.48 FPS, p50 16.7 ms, p95 19.5 ms, 0% over 50 ms. Twenty title/shift scene replacements with 2 heroes, 4 staff and 16 guest looks held 106 textures, 366–367 live objects, one game and 17 window/document listeners at the title; no browser or load errors. Heap and GPU memory were not measured. `art/budget.py`: start 4.49 MB, art 6.77 MB, offline 13.70 MB, textures 86.25 MB, repaint peak 95.69 MB (projected).

Phone results stay pending until the owner tests; never claim them.

## Release acceptance

Browser checks at 667×320, 844×390, 926×428 and 915×412 unless said otherwise. Pictures come from the same seeded scenes each time: kitchen, starting hall, larger hall with terrace, with three orders in the larger hall; the starting room has only two tables and two seated orders.

1. **Size.** With three orders open, a hero from sole to crown and the head from chin to crown, both without the hat and from points the renderer stores in the sheet, measure at least 56 and 18 CSS px at 844×390 and 40 and 13 at 667×320. In the larger hall with the terrace 48 and 16, and 34 and 11. Safe insets are included; large text uses the compact HUD.
2. **Coverage.** A test lists every frame ID the scene and content can ask for and finds each in a sheet, uncut and with its foot point; no drawing code for placeholders remains. Contact sheets at game size, in colour and grey, exist for every sheet.
3. **Variety.** A run over 30 days shows all 24 ordinary looks; neighbours in number of one type differ; a reload keeps every look, also after guests left without a review.
4. **Motion.** Every phase of a hero, worker and guest has its clip; a pause and reduced motion hold a frame; feet stay within one logical pixel of the core's position, and carried food in the mirrored hand. The stress scene plays real clips with 2 heroes, 4 staff and more than 12 looks; failed loads and 20 scene changes leave no error and no growth. The harness's stress scene keeps the game's six looks in memory: its sixteen wear theirs in three groups in turn, and the others stand.
5. **Calm screen.** With three orders and no hint the HUD covers at most 18% of 844×390 and 26% of 667×320, and no station, table or guest of the active zone; every place there keeps the tap square of Playtest2 §5.
6. **Access.** Automatic checks for contrast, hit areas with the numbers of Playtest2 §5, clipping, focus return, names and Ukrainian-only text on every screen, at both text sizes. One test plays a whole day by keyboard and one by taps alone, without harness commands.
7. **Sound.** Unit tests for the choice, limit and priority of sounds; browser tests for a refused unlock, pause, hidden page, resume and mute after a reload; a script that checks length, peak, loudness and licence notes of every file.
8. **Budgets.** A script prints the sizes above and fails over a limit.
9. `npm run check` and the whole browser suite pass, and each agent has compared the contact sheets and seeded pictures with the style target and named in its commit message what it looked at and which defects it found. Whether it is beautiful is for the owner to say.
