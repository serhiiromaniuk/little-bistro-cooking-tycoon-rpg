# Little Bistro art direction

Make the bistro feel like a small, well-used model restaurant. From across the room, the player should spot the stove, the handoff and the next dirty table. Up close, a worn wood edge or a glazed cup should reward a second look.

The sizes, IDs and camera behavior below come from the game. The material choices, character proportions, production steps and visual checks are proposed art rules. Use English for production notes and Ukrainian for every player-facing word, including signs, portraits, comic lettering and accessibility labels. Keep IDs internal.

## Approved style target

The owner approved this look on 2026-12-27. New art must match it.

![Approved kitchen corner](style-target.jpg)

[corner.py](../../art/corner.py) builds it and is the source of truth for materials and light. Run `python3 art/textures.py` once, then `/snap/blender/current/blender -b -P art/corner.py`. It shows style only: the game layout and the station grid stay as they are.

In short: matte surfaces, real wood, brick and plaster textures, pale neutral floor, olive painted cabinetry, red hardwood tops, stone masonry, soft pastel colour and lived-in small props. No gloss and no flat plastic fills.

## What to take from the reference

The owner supplied a Manor Cafe promotional render by Gamegos / RetroStyleGames. Use it as a study of light, scale and materials only. Build from Little Bistro’s own floor plan, story and equipment. Design original silhouettes, patterns and lettering. Leave out the reference’s room arrangement, individual object designs, logos and branding.

| What the image shows | What to do on a phone |
|---|---|
| A small uncolored model beside a finished cutaway. Parallel edges, upright walls, rounded corners and soft shading give the scene a miniature look. | Render solid forms from a fixed camera. Keep the front open and the rear walls low so a player can see feet and controls. |
| Pale kitchen tiles and warmer dining tiles separate the work areas. Broad reddish tops sit over muted green fronts. | Give each zone a different floor pattern and value. Keep the shared pass easy to find even after the player changes the hall colors. |
| Table and counter tops sit low enough to show dishes. Tall storage hugs the walls. Small bright objects draw attention against quiet surfaces. | Keep work surfaces low and clear. Reserve the strongest accents for food, hands and task signals. Leave walking lanes empty. |
| Soft shadows gather under legs and in corners. Metal catches narrow highlights, wood shows grain and lamps have warm halos. | Bake contact shadows and use one broad highlight per material. Reduce grain to a few marks and keep lamp halos still. |
| The large render has individual stones, rows of vessels, thin rails, tiny clock marks and a raised level. | Keep stones, jars, grain and panel frames: they carry the style and still read at phone size. Drop only extra floor levels and marks under one game pixel. Never let decoration hide a target. |

The image suggests an orthographic view and a 2:1 floor slope. It cannot establish the original camera settings, software, source colors, lighting setup, sprite resolution or runtime cost. It shows no people, motion, touch controls or game states. The following choices for those areas belong to Little Bistro.

## Projection and scale

Use logical pixels at zoom 1. The `view` in [iso.ts](../../src/scene/iso.ts) sets **64×32**, origin **(400, 105)** and projection zoom **1**.

- Project a grid point to `(400 + 32(x − y), 105 + 16(x + y))` before the camera. Each +x step goes right 32 and down 16. Each +y step goes left 32 and down 16.
- Floor edges run **26.565°** above or below horizontal, with slope 1:2. Keep verticals vertical. In Blender use an orthographic camera on the grid diagonal, 45° around vertical and 30° above the floor. Align the axes to the steps above. The 30° elevation gives a vertical scale of half the horizontal scale on the floor.
- Calibrate with a unit square. Its diamond must span 64×32. At this scale one unit of upright height projects to about 39.2 px. Use a 62 px wall, a 52 px figure before headwear and a worktop about 24–28 px above its local floor.
- A station or table uses a **96×76** frame with its foot at **(48, 76)**. A person uses **64×72** with the foot at **(32, 67)**. The pass has 4 px above, and the deck 4 px on either side. Use the stored foot to place each frame.
- [BistroScene.ts](../../src/scene/BistroScene.ts) projects the station’s bottom corner `(position.x + footprint.w, position.y + footprint.h)`. For a 1×1 footprint the floor center is 16 px above that foot. For the 1×2 counter and pass it is 16 px right and 24 px up. The full diamond extends 64 px right of the foot, but the frame ends at 48 px. Shorten the right end and keep the shadow compact, or its edge is cut straight. Check both sides of the pass.
- Feet determine depth by grid x + y, then ID on ties, with tables behind figures at the same depth. Keep feet fixed between poses. Check overlap with the neighbor in front, especially the fridge and board. A tall silhouette must leave the next station’s tool visible.
- Room and deck use top-left origins. Food uses its center, ware and decor their stored foot. The scene centers a meal 46 px above the table foot and carried food on the hand point of the pose, else 18 px right and 22 px above the actor foot. A dish is drawn at 0.85 of its frame in hands, 0.9 on the pass and tables, 1.2 while worked on and 0.75 in a tag; pans, pots and kettles are drawn at 1.1 both on the burner and in hands, over the middle of the frame, so that they stand on the ring (`FOOD` in [BistroScene.ts](../../src/scene/BistroScene.ts)). Ware stands at the points in `wareSpots` there: clean at the near end of the counter, dirty on the drainer of the sink, foam in the basin. Leave those spots clear and never model a plate or cup into the furniture, since every one the player sees is counted. Check the pass with several dishes and the board with the knife.

### Camera and phone checks

[camera.ts](../../src/scene/camera.ts) fits the zone to the screen with 48 px per side, 104 above and 20 below, then moves it out from under each HUD box ([RL (a) «Framing»](../Release_Look_UI_Sound.md)). A switch takes 200 ms, with a snap for reduced motion.

CSS px per world unit at 844×390 and, after the slash, 667×320, with nothing in the way:

| Layout | Kitchen | Hall (`dining`) | Overview |
|---|---:|---:|---:|
| Start, 12×8 | 1.12 / 0.92 | 1.12 / 0.92 | 0.88 / 0.72 |
| Both projects built | 1.12 / 0.92 | 0.98 / 0.81 | 0.79 / 0.65 |

A crowded HUD can shrink a zone to 1.08 / 0.78, a larger hall to 0.93 / 0.67. Phone size in CSS px = logical size × this number. Check again with tickets open.

- At the smallest view aim for **2 CSS px** across an essential stroke or gap and **6 CSS px** across a defining shape. Start with 5 and 14 logical px respectively. Merge smaller shapes. If a cue falls below the minimum, repeat it in a readable DOM control or ticket.
- At overview size show the person, station and state. Let the zone view and ticket identify the exact dish. Test silhouettes in grayscale at actual size without magnification.
- Taps follow the silhouette of the model, without shadow, steam or empty margin ([Playtest 2](../Playtest2.md) §5), so give each station a compact outline that its neighbours do not cover.

## Palette and surfaces

The swatches below set hue for props, interface and the player's decor choices. For wood, floor, plaster, brick and stone the textured materials in [corner.py](../../art/corner.py) win: match the approved render, not a flat swatch. Keep the floor quieter than the food and the people.

| Material | Base | Light | Shade |
|---|---|---|---|
| Kitchen tile | #DCE5D5 | #F1F3E6 | #B9C8B5 |
| Hall plaster | #B8CAA9 | #E4E8CB | #84977C |
| Honey floor and terrace boards | #CDA980 | #E6C69A | #956A4B |
| Warm wood tops | #A65336 | #D98A57 | #633624 |
| Painted cabinetry | #79875A | #A7B580 | #47583B |
| Stone and grout | #A48A70 | #D6C1A5 | #745E50 |
| Steel and iron | #76848A | #DCE4E3 | #35454B |
| Brass and lamp light | #BF8C3F | #FFE59A | #76512D |
| Porcelain | #F4F1E8 | #FFFDF6 | #AABDBD |
| Window and glazed doors | #37636A | #8FBABA | #223D46 |
| Leaves | #4E793E | #91B85A | #294B36 |
| Linen and aprons | #E6D4B9 | #FFF8EB | #AC8D73 |
| Food accents | Tomato #C94532 | Yolk #FFBF38 | Basil #31733D |

The player's colours paint only the hall: its boards, the wall (light shade) and the boarding below the rail (dark shade). Materials whose name is in `TINTED` of [rooms.py](../../art/rooms.py) make the mask. Keep the editable shade pairs from [decor.ts](../../src/content/decor.ts). Use the first pair by default. Preserve the choices in the shop preview and room.

- Floors [dark, light] — `honey` #CDA980 / #DFBD94, `terracotta` #BB735A / #CD8A6E, `walnut` #8F6A4F / #A37D60, `cream` #DED0AE / #ECE1C4.
- Walls [dark, light] — `sage` #A9C1A7 / #C4D4B8, `peach` #DC9F7E / #EEBB9C, `sand` #CFB473 / #E3CC92, `rose` #C08A8E / #D6A9AB.

### Light, edges and texture

- **Key light:** sun from upper left, strength 2.6, colour (1.0, 0.95, 0.86), 24° soft angle, rotation (38°, 7°, −10°).
- **Fill:** colour (0.72, 0.77, 0.84), strength 0.60. View transform AgX, no look, exposure 0.55.
- **Lamps and candles:** warm point lights near the walls give the cosy accents. Bake them into the art.
- **Matte:** roughness 0.84 and specular 0.23. Other metals 0.48, brushed steel 0.38, both with specular 0.5.
- **Pastel:** saturation 0.93, then 5% toward #D8CDB8.
- **Contact shadows:** ambient occlusion within 0.18 units, at 30% strength.
- **Textures:** CC0 photo textures from Poly Haven, listed in [textures.py](../../art/textures.py), tinted to the palette. Painted wood keeps only the grain from its photo. The game ships rendered pixels, not the textures.
- **Edges:** small bevels catch light. Stones have uneven faces and clear joints. No black outlines; keep strong outlines for interaction and state marks.
- Keep the game free of live lights, shaders, blur and refraction.

## UI and state language

Keep the warm button treatment in [main.css](../../src/styles/main.css). Use a shallow gradient, a thin cream rim, a bright top edge and a short dark lip. A pressed button loses the lip and gains an inset mark. Use 10 px corners and 8 px spacing. Keep content panels solid enough to read over the busiest floor.

| Role | Colors and treatment |
|---|---|
| Scene surround and HUD | Slate #29343A, deep panel #172126, light text #FFFAF0 |
| Title, paper and reports | Paper #F4EAD8, ink #3E3028, headings #805B42 |
| Controls | Top #A16C4D to base #79462F, rim #F4DDB6 at 50%, lip #402C21, hover #6F402E |
| Active and focused | Gold #FFDF71 inset ring and pressed state. Use a 3 px outer focus ring with a contrasting gap. |
| Tutorial and selection | A cyan #6FE0FF arrow for a hint. No frame or outline on a place, table or person; a refused action says its reason in words. A gold frame marks the dish on the pass that goes next. |
| Disabled and destructive | Muted #B9C3C1 on slate with a reason. Deep red #9C2A12 with cream text and an explicit action for discard. |

Use the system sans for Ukrainian labels and tabular numbers. Use Georgia for large titles. Aim for 14–16 CSS px for actions and 13 px minimum for secondary text. Check contrast at 4.5:1 for normal text. Darken the button top behind small lettering if needed. Keep 44×44 CSS px touch areas, safe insets and room for long Ukrainian names.

Keep the top strip for time, cash, rating and pause. Add a small face beside each name in the bottom hero buttons in [Hud.tsx](../../src/ui/Hud.tsx). Keep one short status and «Огляд». Use the same features in portraits, comics and figures. Keep at most five HUD groups, two dialogue lines, one urgent signal, one context panel and one manual gesture. Leave planning screens scrollable and opaque.

Use the following marks on a dark backing. Pair them with Ukrainian text in the relevant ticket, count or context panel. Test with color removed.

| State | Color | Shape and other cue |
|---|---|---|
| Clean | #F4F6F4 | Clear rim, empty center, small glint |
| Dirty | #8A5A2B | Uneven brown smear, three rising curls on the table |
| Heating | #83C9F4 | Filled circle with the seconds left and cooking status |
| Almost ready | #8EDB83 | Ring round the seconds left, with skill `F04` |
| Ready | #8EDB83 | Solid triangle and ready text on the ticket |
| Warning | #FFC35A | Square for overcooking. Shortening bar for impatience. |
| Urgent | #FF7D70 | Cross for burnt food, sawtooth bar and exclamation triangle for low patience, warning sign and reason for a fault |

The scene already draws the heat shapes and changes the patience bar below 25%. Keep these cues visible above new art. They are the frames of the signals sheet ([signals.py](../../art/signals.py)), whose enamel keeps the colours above exactly. Give normal, attention and urgent portrait signals distinct icons and words. Use drawn marks for final graphics.

### GDD wording to change

The [GDD](../Little_Bistro_GDD.md) §12 glass rule fits this world if it applies only to controls and navigation. Use CSS opacity, rim and gradient. In opaque mode use solid fills. In reduced motion mode remove decorative motion and snap the camera.

- **§12 line 563, LOCK.** Change the style clause to “Landscape, cozy isometric 2D with a softly lit miniature look, hybrid camera and minimal permanent HUD. Controls and navigation take their finish from Apple Liquid Glass.”
- **§12 line 565, Style.** Specify original orthographic renders exported as 2D sprites, warm wood, muted greens, soft baked shadows, distinct station silhouettes and shape plus text for states.
- **§12 line 584, Glass.** Specify “Use a translucent fill, fine rim and shallow gradient on controls and navigation only. Keep reading surfaces opaque. Provide solid controls in opaque mode. No live blur or refraction.”
- **§12 line 583, Modes.** Name reduced motion and opaque mode separately. Keep §1’s 2D runtime and Ukrainian labels, §11’s comic direction and §12’s originality rule.

## People and motion

Figures come from one detailed body in [people.py](../../art/people.py): a face with eyes, brows, nose, mouth and ears, hair strands, hands with fingers, clothes and one accessory each. `/snap/blender/current/blender -b -P art/preview.py` renders the whole cast for review. Run `python3 art/preview.py -- phone` for the packed cast at 667×320, in grey (`art/out/phone.png`) and colour (`phone-colour.png`) with the named people in the last row, `-- sheets` for contact sheets of every packed frame at that size in `art/out/contact/`, and `-- page` for the title, app icons and lettered comic panels there. A new comic sign must hold its words in Noto Serif Bold, which Android shows for Georgia. The owner has not approved the figures yet.

The reference gives no character model. Start with rounded figures about three heads tall, a 17–19 px head, broad hands, short legs and substantial shoes. Show a three-quarter face, two dark eye marks and one readable expression. Use distinct hair shapes and varied skin tones. Save fine expression and fabric detail for portraits.

Chosen on 2026-12-27, for the owner to judge: large dark eyes with a coloured glow, a catch light and hardly any white, thin raised brows, a button nose, soft cheeks and a thin smile a shade darker than the skin. The `look` of an entry in `CAST` varies them, `shoulders`, `belly` and `part` vary the build and the parting. Cloth, hair and skin use `textured()`, never the plain `material()`: its pattern follows the limb, while `surface()` stays fixed in the room and would swim from frame to frame. Skirts and aprons hang through `over_legs()`, so a knee cannot come through. `pack.py` adds 5 units under a figure's frame, so its shadow fades out inside it, and refuses a cut one; marks over a guest hang from the top of the picture.

- **Lev** is a sturdy retired chef. Give him a broad stance, white toque, silver side hair, wide moustache, cream sleeves and a brick apron #C2553F. Keep his working hand clear on the right. His work stays in the kitchen.
- **Mira** is alert and inventive. Use a high bun, gold clip, round glasses, green #4F8A73 dress and sand apron. Keep her silhouette narrow with an open serving hand. She runs the hall. Show the transfer between them at the pass.
- **Staff** wear simpler aprons and lower headwear. Give the cook a flat cap and dark jacket, the waiter a light apron, the assistant rolled sleeves and the helper a green cap. Keep the helper distinct from the guest `taras`.
- **Guests** get one strong accessory each. Students carry backpacks, grandmothers wear scarves with their long skirts and office guests carry briefcases. Gourmets wear tall dark hats and freelancers big headphones that contrast with the hair. Keep the couple in one frame with one shared foot point and one order.

Use the clips in RL (c). Pause holds the current pose, reduced motion holds the first. The chair is a picture of its own (`chair`, or `comfy-chairs` once bought); a couple sits on `bench` or `comfy-bench`.

## Asset list and order

Dimensions are logical width × height in px. **A** is the evening trial, **B** completes everyday service, **C** covers later content and customization. These are art priorities. The current game already has these content paths. Keep all frame names available during migration.

| Priority | Frames | Size | Art brief |
|---|---|---|---|
| A | `table-1`, `stove` | 96×76 | Round wood top with a clear center. Single dark burner, pale enamel surround and two broad knobs. |
| B | `fridge`, `cutting-board`, `sink` | 96×76 | Tall cool door, pale board with a notch, deep basin and high tap. |
| B | `counter`, `pass` | 96×76 | Two-cell surfaces. Closed prep cabinet and open handoff shelf with room for dishes. |
| B | `entrance`, `cash-desk`, `dish-return` | 96×76, the doorway 96×128 | Stone jambs, lintel and striped canopy with a glazed leaf of its own, till with display, hatch with an empty steel tray. |
| B | `table-2` | 96×76 | Reuse the table model. Keep the number legible. |
| C | `stove2`, `table-3`, `table-4`, `table-5`, `table-6`, `table-7`, `table-8` | 96×76 | Second burner, larger hall and terrace. Reuse geometry, keep distinct names. |
| A | `lev` | 64×72 | `hero-1` |
| B | `mira`, `student-1`…`4`, `grandma-1`…`4` | 64×72 | `hero-2` and opening guests |
| C | `office-1`…`4`, `couple-1`…`4`, `gourmet-1`…`4`, `freelancer-1`…`4`, `regular`, `oksana`, `taras`, `critic` | 64×72 | Guest types |
| C | `helper`, `waiter`, `cook`, `assistant` | 64×72 | Worker frames for `helper-1`, `waiter-1`, `cook-1`, `assistant-1` |
| B | `food-<dish>`, `food-<dish>-<n>`, `food-<dish>-heating`, `food-<dish>-burnt` | 36×27 | Every dish served and after each earlier step ([food.py](../../art/food.py)); `-0` is the load just taken, raw on a tray turned onto the room's grid (tea starts in its still kettle). The step in the iron has three pictures that differ in grey: `-heating` is pale and flat, the step's own frame is bright or steams, `-burnt` is dark under grey smoke. Served food is in crockery, uncooked food lies on a tray, a board or in a mixing bowl, cooked food not yet plated is still in its iron, black there once burnt. A family recipe carries a heart. |
| B | `clean-plates-1`…`6`, `clean-cups-1`…`2`, the same for `dirty-` | 32×32 | A stack for each count ([ware.py](../../art/ware.py)). Clean stands straight and empty, dirty is crooked with smears and a fork, so grey tells them apart |
| B | `tub-<plates>-<cups>`, up to three pieces | 40×40 | What a hero carries dirty ware in. The rack and the drainer show each piece in its own place, as a stack of one |
| B | `clean-plate-icon`, `clean-cup-icon`, the same for `dirty-` | 22×18 | Leave the sheet when T55 removes the ware counts |
| B | `dirty-plate`, `dirty-cup` | 40×44 | Left on a table, with curls. The cup lies on its side, or the curls look like the steam of a fresh tea |
| B | `bubble-order`, `bubble-smile`, `heat-<stage>`, `patience-*`, `progress-*`, `frame-pick`, `hint-arrow` | by [signals.py](../../art/signals.py) | Marks of a fixed size. A bar is a track and a filling, which the game shows from the left |
| B | `tag-*`, `frame-select`, `frame-refused`, `frame-work`, `frame-hint` | by [signals.py](../../art/signals.py) | Cut and stretched to size (`panelCuts` in [art.ts](../../src/scene/art.ts)), so whatever must not stretch lies within the cut of a corner |
| B | `work-wash-plate`, `work-wash-cup`, `work-clear` | 40×38, 34×24 | Foam round what is being washed, wiping cloth |
| B | `room` | 960×540 | Start floor and rear walls |
| B | `lane` | 1400×800 | The district at 1×, centred on the room. Place the top left at (−220, −130). |
| B | `street` | up to 512×512 | What moves on the lane, at 1×. Every frame keeps its place in the picture of the lane, and tree tops are cut from the same scene, so they lie on the still ones. |
| C | `room-large` | 960×540 | Extend the hall to 11 rows. Keep the kitchen at 8. |
| C | `terrace`, `terrace-closed` | 256×160 | Both at (528, 321). Add wet boards and a barrier when closed. |
| C | `plant`, `ficus`, `lamp`, `sideboard`, `record-player`, `pro-knife` | by [decor.py](../../art/decor.py) | Floor pieces and board tool. The packer trims the decor sheet |
| C | `garland`, `painting`, `family-photos` | by [decor.py](../../art/decor.py) | Modelled on the back wall, height included. Under the hall's window stand only low pieces and its two wall lamps stay bare (`decorSpots`). |

Check IDs against [layout](../../src/content/layout.ts), [projects](../../src/content/projects.ts), [dishes](../../src/content/dishes.ts), [guests](../../src/content/guests.ts), [staff](../../src/content/staff.ts) and [decor](../../src/content/decor.ts). Food and ware render with the Standard view at exposure −0.2, since the room's AgX view washes its colours out. `python3 art/preview.py -- food` shows the dishes at phone size in colour and grey.

The `chalkboard`, `name-sign` and `container` are decor frames; the first two are front-facing and cut in nine, so nothing that must not stretch lies farther than `SIGN_EDGE` from a corner. Keep the player’s name, prices and portions live. For B add two proposed 64×64 portrait crops displayed at 32 CSS px. For C use the same faces in the 960×672 [comic panels](../../src/content/comics.ts).

## Production on Linux

**Choose Blender renders for the shipped sprites.** Image generation is quick for exploring colors or a character’s clothing. It takes extra cleanup to match the exact tile slope, repeat a pose, keep a foot fixed and change only one material. Blender lets us reuse one camera, light rig, model and set of poses. Use ChatGPT, Claude or Gemini for exploration and critique, and Codex for the export script, packing and checks.

Run from the repo root. Omit the names after `--` to render all sheets.

```sh
python3 art/textures.py
/snap/blender/current/blender -b -P art/game.py -- stations lev
python3 art/pack.py
python3 art/pack.py --check
```

- Use `stations` for all equipment and tables, `ware` for plates and cups, `signals` for the marks, `terrace` for both deck states, `room` or `room-large` for one room, or a character ID for that person's sheet. The texture script only downloads missing maps. The packer reads the last render manifest in `art/out/` and writes just those sheets to `src/scene/art/`, where the game picks them up by name ([art.ts](../../src/scene/art.ts)). Commit the WebP and JSON together.
- The title picture and the app icons share one motif, the cream family pot with the heart under the striped awning ([title.py](../../art/title.py)). Render them with `-P art/title.py` (add `draft` for a quick look) and pack them with `python3 art/pack.py --title` into `src/ui/art/` and `public/`. On the maskable icon the pot must stay in the middle circle of 80%; the script refuses it otherwise.
- Render the comic panels with `-P art/comic.py` and pack with `python3 art/pack.py --comic`. A panel with a sign prints where each word goes on the page's 320×224 grid; copy that into [comics.ts](../../src/content/comics.ts). The words stay live in the page. Comic sets reuse the game's cooker, cupboards and worktops; a hand that holds or points is a `grip` of `hero()`, and each panel has one clear gesture.
- The faces beside names are the `portraits` sheet: `bust()` in [game.py](../../art/game.py) leans the room's own figure back to eye height, so a change to `CAST` needs both that person's sheet and `portraits` rendered again. Sheets for the page are listed in `PAGE_SHEETS` in [pack.py](../../art/pack.py) and go to `src/ui/art/`, where the room never loads them; [Portrait.tsx](../../src/ui/Portrait.tsx) shows them.
- Every ingredient, item and dish has a 48×48 frame on the page's `icons` sheet ([icons.py](../../art/icons.py), [Icon.tsx](../../src/ui/Icon.tsx)). A new content ID needs one, and a change to a food or decor model it reuses needs `icons` rendered again.
- Render sprites at 3× and rooms at 2.5×. Keep the base pose under its existing name and use suffixes such as `lev-walk-front-01` for new poses. The Phaser hash uses untrimmed source pixels for `foot`, `chin`, `crown` and the carrying `hand`. Rooms carry their crop offset in `spriteSourceSize`. Keep 2 px between frames and leave names to the game.
- Inspect at game size. Check both renderers, the hall repaint, a cold start, offline reload and a return from pause when integrating the sheets. Measure the current art and room memory with `--check` and project the release with `python3 art/budget.py` after the production build.

### Budgets from the technical requirements

Use [TR §§5–6](../Little_Bistro_Technical_Requirements_and_Tasks.md) as acceptance targets. The [owner log](../../loop/PROGRESS.md) leaves WebGL provisional and phone checks pending.

- The canvas is 900 or 720 px high, at most 2000×900. Keep the HUD in CSS. Cull offscreen draws, animate visible sprites only and avoid per-frame pixel reads or texture reloads.
- Core plus initial art must fit **5 MB** of actual compressed transfer. The MVP offline cache must fit **15 MB**. Measure the whole build. Cold Start-ready target is 5 s on controlled Wi-Fi, cached or offline 2.5 s.
- At 60 FPS cap aim for ≥55 rendered FPS, median interval ≤18 ms and p95 ≤25 ms. At 30 cap aim for ≥28, median ≤35 ms and p95 ≤42 ms. Keep intervals over 50 ms below 1% outside loading and transitions. First visible feedback p95 ≤100 ms.
- Test two heroes plus 20 NPCs. Check texture and object counts return to baseline after 20 transitions. Use actual rendered frames. Record phone results on iPhone Safari and Pixel Chrome before choosing the renderer or expanding production.

## Owner decisions

1. How much local character should the room have? Default to a contemporary Ukrainian neighborhood bistro with a restrained woven motif on linen and a family photo wall.
2. How stylized should the family look? Default to the three-head figures above, with more natural expressions in the comics.
3. How prominent should station names be? Decided in playtest 2: only for 2 s when the active hero arrives, never permanently ([Playtest 2](../Playtest2.md) §5).
