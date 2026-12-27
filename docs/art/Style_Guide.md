# Little Bistro art direction

Make the bistro feel like a small, well-used model restaurant. From across the room, the player should spot the stove, the handoff and the next dirty table. Up close, a worn wood edge or a glazed cup should reward a second look.

The sizes, IDs and camera behavior below come from the game. The material choices, character proportions, production steps and visual checks are proposed art rules. Use English for production notes and Ukrainian for every player-facing word, including signs, portraits, comic lettering and accessibility labels. Keep IDs internal.

## Approved style target

The owner approved this look on 2026-12-27. New art must match it.

![Approved kitchen corner](style-target.jpg)

[corner.py](../../art/corner.py) builds it and is the source of truth for materials and light. Run `python3 art/textures.py` once, then `blender -b -P art/corner.py`. It shows style only: the game layout and the station grid stay as they are.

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

Use logical pixels at zoom 1. In [iso.ts](../../src/scene/iso.ts) the tile dimensions come from the view. [grayboxAtlas.ts](../../src/scene/grayboxAtlas.ts) sets **64×32**, origin **(400, 105)** and projection zoom **1**.

- Project a grid point to `(400 + 32(x − y), 105 + 16(x + y))` before the camera. Each +x step goes right 32 and down 16. Each +y step goes left 32 and down 16.
- Floor edges run **26.565°** above or below horizontal, with slope 1:2. Keep verticals vertical. In Blender use an orthographic camera on the grid diagonal, 45° around vertical and 30° above the floor. Align the axes to the steps above. The 30° elevation gives a vertical scale of half the horizontal scale on the floor.
- Calibrate with a unit square. Its diamond must span 64×32. At this scale one unit of upright height projects to about 39.2 px. Use a 62 px wall, a 44–50 px figure and a worktop about 24–28 px above its local floor.
- Keep frames untrimmed. A station or table uses a **96×76** frame with its foot at **(48, 76)**. A person uses **48×54** with the foot at **(24, 54)**. These are bottom-center anchors, measured from the top left. Pack padding outside the frame.
- [BistroScene.ts](../../src/scene/BistroScene.ts) projects the station’s bottom corner `(position.x + footprint.w, position.y + footprint.h)`. For a 1×1 footprint the floor center is 16 px above that foot. For the 1×2 counter and pass it is 16 px right and 24 px up. The full diamond extends 64 px right of the foot, but the frame ends at 48 px. Shorten the right end and keep the shadow compact. Check both sides of the pass.
- Feet determine depth by grid x + y, then ID on ties. Keep feet fixed between poses. Check overlap with the neighbor in front, especially the fridge and board. A tall silhouette must leave the next station’s tool visible.
- Room and deck use top-left origins. Props use their centers. The scene centers a meal 46 px above the table foot, dirty ware 52 px above it and carried food 17 px right and 14 px above the actor foot. Leave those spots clear. Check the pass with several dishes and the board with the knife.

### Camera and phone checks

[camera.ts](../../src/scene/camera.ts) fits the projected zone corners plus 48 px per side, 82 above and 12 below. It takes the smaller of available width divided by padded width and available height divided by padded height. The HUD, tickets, viewport and extensions change the result. A switch takes 200 ms, with a snap for reduced motion.

The table uses the [camera test](../../tests/unit/camera.test.ts) insets of 10 px left/right and 90 px top/bottom at 960×540. The game recalculates zoom as the available space changes.

| Layout | Kitchen | Hall (`dining`) | Overview |
|---|---:|---:|---:|
| Start, 12×8 | 1.132× | 1.132× | 0.870× |
| Both projects built | 1.132× | 0.984× | 0.779× |

Phone size in CSS px = logical size × camera zoom × displayed canvas height / backing height. At 667×320 with the example insets, a 48×54 frame is about 32×36 CSS px in the starting kitchen and 22×25 in the expanded overview. The 24×18 dish shrinks to about 11×8 there. Check again with tickets open.

- At the smallest view aim for **2 CSS px** across an essential stroke or gap and **6 CSS px** across a defining shape. Start with 5 and 14 logical px respectively. Merge smaller shapes. If a cue falls below the minimum, repeat it in a readable DOM control or ticket.
- At overview size show the person, station and state. Let the zone view and ticket identify the exact dish. Test silhouettes in grayscale at actual size without magnification.
- The scene adds 6 logical px on each side for hits. A hero’s 60×66 hit box is only about 28×30 CSS px in the expanded example. Use a 44×44 CSS px button or open the zone when a target is too small. Keep the frontmost target and active hero behavior intact. Avoid invisible padding that steals nearby taps.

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

Keep the editable shade pairs from [decor.ts](../../src/content/decor.ts). Use the first pair by default. Preserve the choices in the shop preview and room.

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
| Tutorial and selection | Cyan #6FE0FF double outline with arrow for a hint. Gold rectangle for a selection. Coral #FF7D70 plus a reason for a refused action. |
| Disabled and destructive | Muted #B9C3C1 on slate with a reason. Deep red #9C2A12 with cream text and an explicit action for discard. |

Use the system sans for Ukrainian labels and tabular numbers. Use Georgia for large titles. Aim for 14–16 CSS px for actions and 13 px minimum for secondary text. Check contrast at 4.5:1 for normal text. Darken the button top behind small lettering if needed. Keep 44×44 CSS px touch areas, safe insets and room for long Ukrainian names.

Keep the top strip for time, cash, rating and pause. Add a small face beside each name in the bottom hero buttons in [Hud.tsx](../../src/ui/Hud.tsx). Keep one short status and «Огляд». Use the same features in portraits, comics and figures. Keep at most five HUD groups, two dialogue lines, one urgent signal, one context panel and one manual gesture. Leave planning screens scrollable and opaque.

Use the following marks on a dark backing. Pair them with Ukrainian text in the relevant ticket, count or context panel. Test with color removed.

| State | Color | Shape and other cue |
|---|---|---|
| Clean | #F4F6F4 | Clear rim, empty center, small glint and «Чисті» count |
| Dirty | #8A5A2B | Uneven brown smear, three rising curls on the table and «Брудні» count |
| Heating | #83C9F4 | Filled circle and cooking status |
| Almost ready | #8EDB83 | Hollow triangle with skill `F04` |
| Ready | #8EDB83 | Solid triangle and ready text on the ticket |
| Warning | #FFC35A | Square for overcooking. Shortening bar for impatience. |
| Urgent | #FF7D70 | Cross for burnt food, sawtooth bar and exclamation triangle for low patience, warning sign and reason for a fault |

The scene already draws the heat shapes and changes the patience bar below 25%. Keep these cues visible above new art. Give normal, attention and urgent portrait signals distinct icons and words. Use drawn marks for final graphics.

### GDD wording to change

The [GDD](../Little_Bistro_GDD.md) §12 glass rule fits this world if it applies only to controls and navigation. Use CSS opacity, rim and gradient. In opaque mode use solid fills. In reduced motion mode remove decorative motion and snap the camera.

- **§12 line 563, LOCK.** Change the style clause to “Landscape, cozy isometric 2D with a softly lit miniature look, hybrid camera and minimal permanent HUD. Controls and navigation take their finish from Apple Liquid Glass.”
- **§12 line 565, Style.** Specify original orthographic renders exported as 2D sprites, warm wood, muted greens, soft baked shadows, distinct station silhouettes and shape plus text for states.
- **§12 line 584, Glass.** Specify “Use a translucent fill, fine rim and shallow gradient on controls and navigation only. Keep reading surfaces opaque. Provide solid controls in opaque mode. No live blur or refraction.”
- **§12 line 583, Modes.** Name reduced motion and opaque mode separately. Keep §1’s 2D runtime and Ukrainian labels, §11’s comic direction and §12’s originality rule.

## People and motion

Figures come from one detailed body in [people.py](../../art/people.py): a face with eyes, brows, nose, mouth and ears, hair strands, hands with fingers, clothes and one accessory each. `blender -b -P art/preview.py` renders the whole cast for review. The owner has not approved the figures yet.

The reference gives no character model. Start with rounded figures about 2.7 heads tall, a 17–19 px head, broad hands, short legs and substantial shoes. Show a three-quarter face, two dark eye marks and one readable expression. Use distinct hair shapes and varied skin tones. Save fine expression and fabric detail for portraits.

- **Lev** is a sturdy retired chef. Give him a broad stance, white toque, silver side hair, wide moustache, cream sleeves and a brick apron #C2553F. Keep his working hand clear on the right. His work stays in the kitchen.
- **Mira** is alert and inventive. Use a high bun, gold clip, round glasses, green #4F8A73 dress and sand apron. Keep her silhouette narrow with an open serving hand. She runs the hall. Show the transfer between them at the pass.
- **Staff** wear simpler aprons and lower headwear. Give the cook a flat cap and dark jacket, the waiter a light apron, the assistant rolled sleeves and the helper a green cap. Keep the helper distinct from the guest `taras`.
- **Guests** get one strong accessory each. Use a backpack, bun, briefcase, paired heads, tall hat, headphones, scarf, bread basket, cane or notebook. Keep the couple in one frame with one shared foot point and one order.

Start with one idle pose, two alternating walk poses and one work or serving pose. Reuse idle for pauses. Add a seated pose for guests only if the table still reads. Use the carried dish as a separate layer. Keep work motion tied to progress, as with the current bobbing props. Stop on pause and offscreen. In reduced motion hold a stable pose and retain state marks. The current scene moves single character frames. Pose changes need explicit wiring.

## Asset list and order

Dimensions are logical width × height in px. **A** is the evening trial, **B** completes everyday service, **C** covers later content and customization. These are art priorities. The current game already has these content paths. Keep all frame names available during migration.

| Priority | Frames | Size | Art brief |
|---|---|---|---|
| A | `table-1`, `stove` | 96×76 | Round wood top with a clear center. Single dark burner, pale enamel surround and two broad knobs. |
| B | `fridge`, `cutting-board`, `sink` | 96×76 | Tall cool door, pale board with a notch, deep basin and high tap. |
| B | `counter`, `pass` | 96×76 | Two-cell surfaces. Closed prep cabinet and open handoff shelf with room for dishes. |
| B | `entrance`, `cash-desk`, `dish-return` | 96×76 | Open threshold and mat, till with display, low rack with stacked plates. |
| B | `table-2` | 96×76 | Reuse the table model. Keep the number legible. |
| C | `stove2`, `table-3`, `table-4`, `table-5`, `table-6`, `table-7`, `table-8` | 96×76 | Second burner, larger hall and terrace. Reuse geometry, keep distinct names. |
| A | `lev` | 48×54 | `hero-1` |
| B | `mira`, `student`, `grandma` | 48×54 | `hero-2` and opening guests |
| C | `office`, `couple`, `gourmet`, `freelancer`, `regular`, `oksana`, `taras`, `critic` | 48×54 | Guest types |
| C | `helper`, `waiter`, `cook`, `assistant` | 48×54 | Worker frames for `helper-1`, `waiter-1`, `cook-1`, `assistant-1` |
| B | `food-tea`, `food-toast`, `food-fried-eggs` | 24×18 | Cup with handle, square toast, two yolks |
| C | `food-salad`, `food-pasta`, `food-soup`, `food-pancakes`, `food-hot-sandwich` | 24×18 | Distinguish bowl, stack, wedge and ingredient masses. |
| C | `food-caprese`, `food-bruschetta`, `food-mushroom-pasta`, `food-pizza` | 24×18 | Alternating slices, two strips, mushroom caps, round crust |
| C | `food-salad-cucumber-basil`, `food-soup-water-milk`, `food-toast-cheese-mozzarella`, `food-pancakes-milk-cream` | 24×18 | Family recipes with the replacement ingredient and a heart |
| B | `clean-plate-icon`, `dirty-plate-icon` | 20×16 | Count signs |
| B | `clean-cup-icon`, `dirty-cup-icon` | 20×17 | Count signs |
| B | `dirty-plate`, `dirty-cup` | 36×32 | Table overlays with curls |
| B | `bubble-order`, `bubble-smile` | 34×34 | Order pad and greeting |
| B | `work-wash`, `work-clear` | 40×32, 36×24 | Foam and wiping cloth |
| B | `room` | 960×540 | Start floor and rear walls |
| C | `room-large` | 960×540 | Extend the hall to 11 rows. Keep the kitchen at 8. |
| C | `terrace`, `terrace-closed` | 256×160 | Both at (528, 321). Add wet boards and a barrier when closed. |
| C | `plant`, `lamp`, `record-player`, `pro-knife` | 32×48, 32×48, 40×48, 34×14 | Floor pieces and board tool |
| C | `ficus`, `sideboard`, `garland`, `painting`, `family-photos` | 40×60, 44×50, 168×100, 34×44, 40×46 | Keep wall pieces aligned with the wall slope. |

Check IDs against [layout](../../src/content/layout.ts), [projects](../../src/content/projects.ts), [dishes](../../src/content/dishes.ts), [guests](../../src/content/guests.ts), [staff](../../src/content/staff.ts), [decor](../../src/content/decor.ts) and the [atlas](../../src/scene/grayboxAtlas.ts). The scene enlarges food to 1.5× during work. Keep the core shape readable at both sizes.

The board, name sign, containers, progress, heat and patience use scene graphics or text. Style them together with the atlas. Keep the player’s name and prices dynamic. For B add two proposed 64×64 portrait crops displayed at 32 CSS px. For C use the same faces in the 320×224 [comic panels](../../src/content/comics.ts).

## Production on Linux

**Choose Blender renders for the shipped sprites.** Image generation is quick for exploring colors or a character’s clothing. It takes extra cleanup to match the exact tile slope, repeat a pose, keep a foot fixed and change only one material. Blender lets us reuse one camera, light rig, model and set of poses. Use ChatGPT, Claude or Gemini for exploration and critique, and Codex for the export script, packing and checks.

1. Save one master scene with the unit diamond, camera, light rig and shared materials. Model each object in its own collection. Check the projected footprint and the action spot with a temporary grid.
2. Render transparent sRGB RGBA at 4× the target frame, then downsample once to the listed size. Keep a clean background and a separate shadow pass. Inspect the final pixels at 1×. Use the same exposure and color settings throughout.
3. Name the source collection and PNG after the exact frame, for example `cutting-board.png`. Keep the base pose under its existing name. Use suffixes such as `lev-walk-01` for new poses. Keep Ukrainian station names in a separate label pass from `entry.name`. The current atlas draws those names over each station. Preserve them during the swap and provide readable DOM text when they shrink.
4. Pack a transparent PNG and Phaser JSON hash, for example `bistro-v1.png` and `bistro-v1.json`. Use a `frames` map keyed by frame ID with pixel rectangles, original sizes, `trimmed: false` and `rotated: false`. Extrude 2 px of edge color outside each rectangle and leave 2 px clear between extrusions. Check for overlaps, missing names and changed anchors.
5. Start with a 1024×1024 page for objects and actors. Profile a 2048×2048 page if needed. Keep room layers separate. The current `graybox` is a 2048×1200 canvas texture built in `BistroScene.create()`. Its room frames are repainted when the floor or wall changes.
6. For the trial, preload the three PNGs and draw them into the existing canvas frame slots before the final texture refresh. Preserve the label pass. Leave the other frames available. Compare both renderers with the same game state.
7. For the full swap, preload the packed atlas once and point the scene’s object and actor lookups at its key. Move `view` and `terraceBox` into shared geometry. Give the room its own canvas texture. Composite pre-rendered material masks and shading with the selected colors on creation and style changes only. Keep both room sizes and both deck states. Retire the generated object art after checking every frame.
8. Version and precache the PNG and JSON together. Check a cold start, offline reload, a color change and a return from pause. Keep the previous complete set available until the update is ready. No external runtime assets.

### Budgets from the technical requirements

Use [TR §§5–6](../Little_Bistro_Technical_Requirements_and_Tasks.md) as acceptance targets. The [owner log](../../loop/PROGRESS.md) leaves WebGL provisional and phone checks pending.

- Cap the canvas at 960×540 or the 1280×720 quality candidate. Keep the HUD in CSS. Cull offscreen draws, animate visible sprites only and avoid per-frame pixel reads or texture reloads.
- Core plus initial art must fit **5 MB** of actual compressed transfer. The MVP offline cache must fit **15 MB**. Measure the whole build. Cold Start-ready target is 5 s on controlled Wi-Fi, cached or offline 2.5 s.
- At 60 FPS cap aim for ≥55 rendered FPS, median interval ≤18 ms and p95 ≤25 ms. At 30 cap aim for ≥28, median ≤35 ms and p95 ≤42 ms. Keep intervals over 50 ms below 1% outside loading and transitions. First visible feedback p95 ≤100 ms.
- Test two heroes plus 20 NPCs. Check texture and object counts return to baseline after 20 transitions. Use actual rendered frames. Record phone results on iPhone Safari and Pixel Chrome before choosing the renderer or expanding production.

## One evening in the game

Spend about four hours on **one table, one station and one hero**. Use the existing room, food, signals and other characters for context.

1. **30 min** — Set up the camera, light and diamond. Save a before view in kitchen, hall and overview.
2. **90 min** — Model `table-1` and `stove`. Check the top surfaces with a plate and the heat marker. Render both frames.
3. **75 min** — Build a single idle `lev` from simple rounded shapes. Check the toque, moustache, apron, feet and carrying position. Render at 48×54.
4. **45 min** — Insert the three frames and play the first tea order. Use Mira to take the order, Lev to heat at the stove, collect, plate at the counter and leave it at the pass. Switch back to Mira for delivery.

Stations, figures, rooms and the terrace are built with `blender -b -P art/game.py && python3 art/pack.py` (run `python3 art/textures.py` once first) and load from `src/scene/art/`. Food, icons, decor pieces and the board are still graybox. In the harness build (`npm run preview:phone`), add `?art=2x` to the address for the larger stations and figures. The rooms stay at 1× in both.

### 2× resolution test

The reference is far richer than 48×54 px sprites can show, and a 960×540 canvas may look soft on a sharp phone screen. Settle this in the same evening, before making more assets.

- Render the three trial frames twice from the same scene: at the sizes above and at **2×** (`table-1` and `stove` 192×152, `lev` 96×108). The 4× source render serves both.
- Draw the 2× set on a 1920×1080 canvas with the same logical layout, so positions, anchors and hit areas do not change. A test flag is enough.
- Compare both on the two phones at kitchen, hall and overview zoom: sharpness of the face, hands, burner and wood edges. Record FPS, p95 frame interval, start time, transfer size and texture memory for each.
- Adopt 2× only if the difference is visible at arm's length and every budget below still holds. It exceeds the current canvas cap, so adopting it changes TR §§5–6 and the atlas page sizes.
- Without a phone check, the result stays pending; a desktop screenshot does not decide it.

Accept the trial only when these checks pass.

- At 667×320 and 844×390, identify Lev, the burner and the table without zooming the screenshot. Repeat in grayscale. Check the other TR sizes, 926×428 and 915×412, for clipping.
- The feet match the old positions within one logical px. The stove is tappable beside the board. The table remains selectable beside its guest. Test a switch mid-motion and reduced motion.
- The cup sits on the tabletop and clears Lev’s face. The first guest returns the cup, so use the [service test](../../tests/e2e/service.spec.ts) setup for a dirty table. Substitute a cup for the plate and reduce the clean cup count by one. Compare clean, occupied and dirty views.
- Check the heat circle and ready triangle in the first order. Use a save with `F04` for the hollow triangle and let a second order run past ready for the overcooking square. Tea never burns. Use toast for the burnt cross. [Heat rules](../../src/core/heat.ts)
- Check both Canvas and WebGL for edge fringes, missing labels and depth errors. Try opaque mode, a hall repaint and a reload. Confirm the three frames survive each change.
- Record transfer size and a stress run against the old build. Mark any untested device checks as pending. If a cue disappears, simplify the shape or move the cue into the HUD before making more assets.

## Owner decisions

1. How much local character should the room have? Default to a contemporary Ukrainian neighborhood bistro with a restrained woven motif on linen and a family photo wall.
2. How stylized should the family look? Default to the 2.7-head figures above, with more natural expressions in the comics.
3. How prominent should station names be? Default to compact Ukrainian signs in the scene and a full-size name on selection. Keep the names visible until phone play confirms the silhouettes work.
