# Little Bistro — Game Design Document

**v1.1 · 25.12.2026 · Baseline for implementation by agents**  
Companion documents: [Roadmap](Little_Bistro_Roadmap.md) · [Technical Requirements & Tasks](Little_Bistro_Technical_Requirements_and_Tasks.md).

This document defines the rules of the game. The Roadmap defines the delivery order; the Technical Requirements define the architecture, tasks and acceptance criteria. Requirements marked **LOCK** were agreed in discussion; **BASELINE** is the document author's own detail, which agents may implement without further approval; **TUNE** is a starting balance value that must be changed through configuration, not code. Do not treat the numbers as playtest results: there is no game yet. Text in «guillemets» is what the player sees, quoted in Ukrainian.

## Contents

- [1. Concept and principles](#1-concept-and-principles)
- [2. World, story and heroes](#2-world-story-and-heroes)
- [3. Game time and loop (GD-01)](#3-game-time-and-loop-gd-01)
- [4. Space, camera, controls (GD-02)](#4-space-camera-controls-gd-02)
- [5. Cooking, ware and recipes (GD-03)](#5-cooking-ware-and-recipes-gd-03)
- [6. Guests, behavior and the guest book (GD-04)](#6-guests-behavior-and-the-guest-book-gd-04)
- [7. Communication, reputation and demand (GD-05)](#7-communication-reputation-and-demand-gd-05)
- [8. Character growth and the tree (GD-06)](#8-character-growth-and-the-tree-gd-06)
- [9. Items, buffs, staff (GD-07 / GD-08)](#9-items-buffs-staff-gd-07--gd-08)
- [10. Economy, reports and building (GD-09 / GD-10)](#10-economy-reports-and-building-gd-09--gd-10)
- [11. Living world, events and retention (GD-11)](#11-living-world-events-and-retention-gd-11)
- [12. UX / Art / Audio (GD-12)](#12-ux--art--audio-gd-12)
- [13. Scope and design criteria](#13-scope-and-design-criteria)
- [14. References and decisions after research](#14-references-and-decisions-after-research)
- [15. Decision log and boundaries](#15-decision-log-and-boundaries)

## 1. Concept and principles

**LOCK.** A single-player cozy restaurant RPG / tycoon with active time management.

- **World.** A small family bistro, one location, with no discrete levels and no losing the restaurant after a failure.
- **Heroes.** The player controls a father who is a chef and a daughter who runs the restaurant, switching between them.
- **Rhythm.** Active service by day; strategy, growth and experiments by night.
- **Platform.** Mobile web, landscape screen, isometric 2D graphics without real 3D.
- **Boundaries.** Progress is local only; no accounts, server logic, ads, real-money purchases or demands to log in daily.

**The promise to the player:** "I made this restaurant mine, and it got better because I understood its problems." At the start she washes every plate; at the end she trains the team, chooses the menu and manages the flow; manual work always stays available.

Five design principles:

1. Pressure comes from parallel tasks and limited resources, not from unpredictable penalties or a demand for superhuman speed.
2. Every improvement removes a problem the player has already felt or opens a new way to play. A peak of load is followed by a period of relief.
3. Knowledge ≠ item ≠ staff ≠ reputation. They interact but do not replace one another.
4. Depth lives in the simulation, not on the HUD. The player sees what she needs right now; the rest is one tap away or at night.
5. Real life comes first: pause at any moment, zero background game progress, the active shift is restored.

Goal: one short break can hold part of a shift, and a full session holds a shift plus night planning. The game does not require finishing a day in one sitting. The starting language is Ukrainian: **LOCK**, everything the player sees is in Ukrainian only, including station labels on the scene, hero names and messages; names and strings live in a dictionary for future localization. To the player the game is called «Маленьке бістро»; Little Bistro is the project's working title. The currency is notional ₴; there is no connection to real money.

## 2. World, story and heroes

**LOCK.** The father is a warm, kind, sturdy, experienced retired chef who loves tea and calm. The archetype is Iroh from Avatar, not a copy of the looks, name or voice.

- **Daughter.** Curious, technical, inventive, thinks processes through in advance; the archetype is Gadget Hackwrench.
- **Originality.** Both are original characters. Working names: Lev and Mira (BASELINE; replaceable without changing systems).
- **Start of the story.** The game begins when they open a small bistro in a cozy district; their aim is not a chain at any cost but a family business of their own.

| Hero | Domain | Growth | Limits at the start |
|---|---|---|---|
| Father | Kitchen, quality, recipes, prep, kitchen team | Getting back in shape, techniques, modern tools, mentoring | 6-hour working shift, basic stations |
| Daughter | Guests, menu, service, till, finances, purchasing, organization | Observation, communication, management, engineering | Basic knowledge, short task queue |

**LOCK. The division of labor is the point of the game.** One hero cannot do everything: the day depends on the kitchen and the hall working together, and the player decides where she is needed right now.

- **Lev** works only in the kitchen: fridge, dry shelf, cutting board, stove, counter, tea corner, sink, drainer, set-aside shelf, and the kitchen side of the pass and of the dirty rack.
- **Mira** works only in the hall: tables, entrance, till, and the hall side of the pass and of the dirty rack.
- **The pass** is the only place where a dish goes from Lev to Mira. Lev does not carry food to a table; Mira does not cook or wash ware.
- **The other's job.** Tapping it sends nobody; it briefly says whose job it is and offers to switch.
- **Growth.** Skills, items and staff strengthen a hero's domain or take away routine, but do not erase the line between the heroes.
- **Balance.** Orders must load both; if one hero can be ignored, that is a balance bug.

**Tone:** warm irony, everyday jokes, light arguments about experience versus numbers.

- **Dialogues** are 1–3 short lines and do not block the game for long.
- **Evening.** In the evening: optional story scenes, new skills and reactions to events.
- **Sample line.** For example: «Це не підгоріло. Це інтенсивна карамелізація». — «Запишу як інтенсивні збитки». ("It's not burnt. It's intensive caramelization." — "I'll book it as intensive losses.")
- **Day.** By day: short bubbles over the heroes; an important tutorial may be stopped with a pause.
- **Voice.** Voice acting: original short hums, laughs, sighs and emotional syllables; do not synthesize copies of recognizable voices.
- **Story pace.** The story advances with actions, not calendar deadlines; skipping the tea ritual does not block required mechanics.

## 3. Game time and loop (GD-01)

**LOCK:** morning and day have a timer; evening and night are unlimited; the next day starts only after a button. Background time does not count. The day counter is the unit for building, stock, wages and news.

**BASELINE:** a single ratio of 1 game minute = 2 real seconds, 30×.

- **Shift length.** This gives 12 min for 6 hours (not exactly 10), 20 min for 10 hours, 30 min for 15 hours.
- **Day 1.** To keep the first session closer to 10 min, Day 1 has a shortened 5-hour story shift; from Day 2 the base is 6 hours.
- **Constancy.** Time does not speed up as the business grows.
- **Units.** All action durations, patience and physical movement are stored in simulation ticks, not wall-clock time; the UI shows time as the context requires.

| Phase | Time | Actions / transition |
|---|---|---|
| Morning | 08:30–09:00, 60 real s (TUNE) | Lay out prep, check stock, short hints; «Відкрити» (Open) skips the rest of the preparation without completing unfinished actions |
| Day | 09:00–14:00 (Day 1), later until 13:00 / 15:00 / 17:00 / 19:00 / 22:00 / 00:00 | Guest flow, active cooking, hall, till. The schedule is chosen at night within the available staff. Closing at 13:00, 17:00 and 19:00 from 0.2; at 22:00 and 00:00 from 0.3+ |
| Closing | Up to 60 real s (TUNE) | Let no new guests in; finish accepted orders and payments. When everyone has left, go straight to the evening; at the deadline cancel the remainder with a transparent consequence |
| Evening | No timer | Day summary, reviews, finances, story dialogues; the report is generated exactly once |
| Night | No timer | Menu, purchasing, building, skills, staff, decor, lab; the «Перейти до ранку» (Go to morning) button |

The length of morning and closing is not part of the working 12/20/30 min.

- **New day.** The game calendar moves to the next day atomically after «Перейти до ранку» is pressed: the previous day's closing is already recorded; building, stock age and news update once.
- **Midnight.** Passing 00:00 does not advance the day by itself.
- **Return.** On returning from a pause the player presses «Продовжити» (Continue).
- **Strategy screens.** The clock is stopped on strategy screens. The clock also stops while «Бістро» is open by day; the player returns to the same moment (Playtest1 (a) 3).

The schedule grows through stamina and shift rotation of the staff.

- **The father's limit.** The initial 6 hours is the father's limit, not the whole game's.
- **Warning.** Night planning warns when there will be no qualified cook after the father leaves.
- **Prohibition.** Do not allow a schedule that is guaranteed to be impossible to serve; after hiring, longer shifts can be opened.
- **Long shifts.** Until 22:00 or 00:00 a cook who knows the whole menu must be on shift. A change of staff or menu checks coverage again. If it is missing, show the reason and shorten the day under the T26 rules.
- **Stamina** in the first version is a working-time budget, not an extra permanent bar on screen. Rest and perks are added later.

Renovation (GD-10): e.g. +4 tables for 3500 ₴, 5 working days, −25% of the available day window during the works, +80 ₴/day upkeep after completion (TUNE).

- **Shift shortening.** The clock starts at 09:00, the shortening is rounded down to the nearest game minute; 6 h → 4:30 (9 min of real time).
- **Costs.** Daily costs are not reduced automatically.
- **Counting days.** The first day of works is the next open day; only finished working days count; an early close counts, a full day off does not.
- **Completion.** The extension activates after the fifth closing and is available at night.
- **Transparency.** Show these terms before purchase.

## 4. Space, camera, controls (GD-02)

**LOCK:** isometric / pseudo-3D, fixed slots with moving and upgrades. Hybrid camera: kitchen, hall, overview. One hero is active, switched by portrait. The inactive one performs the current task passively. No joystick, free walking, complex physics or 3D camera is needed.

Starting map: kitchen (dry shelf and fridge, cutting board, single-burner stove, sink, drainer, counter «Стільниця», tea corner, set-aside shelf; sink to shelf is one unbroken run on the left wall), the partition with the pass and the shared dirty-ware rack, and hall (2 tables, entrance, till). No signs: a place shows its name for 2 s when the active hero arrives, then it fades; an idle tap explains the place. One person per standing cell and per chair; three places at the till, others wait seated (Playtest2 §2, §5).

- **The pass** is a shared boundary, reachable by both from the matching point.
- **Ware.** At the start six clean plates and two cups as a configurable resource (TUNE).
- **Rearranging.** Fixed stations occupy slots; moving them at night between compatible slots is allowed if a connected path exists.
- **Decor** may be cosmetic, with no mandatory buff.
- **Data.** Sizes, station variants and interaction points are described by data.

- **Free camera** (T63). A swipe pans and a pinch zooms within the room limits; neither runs a command.
- **No highlights.** Places, tables and people get no frames or outlines.

On a switch the camera moves for 180–250 ms (TUNE), then rests on the zone instead of constantly following the character.

- **Overview** does not switch the active hero; interacting with the other's zone suggests a switch and does not run a command covertly.
- **Switching during a minigame.** Tapping the other hero's portrait works during an active minigame too: it goes passive and progress is kept.
- **Quick switches.** On a repeated switch the camera does not stack animations; it recomputes the end point.
- **Tap targets.** Tight to the model, not a common box; places in a zone view at least 36 px square at 844×390 and 30 at 667×320, about 28 in the overview. The full-size way to do everything is the list «Місця й дії» (Playtest2 §5).

**Tap-to-task:** tap a table, station or object → one obvious action at once, several options open a small selector → the hero walks to the point automatically → performs it. For orders, the station shows what the hero would do there now, taken from the numbered list; the choice is made on arrival, and «Першим» changes it until then. The list orders the kitchen, not serving. The selector stays for cutting ahead.

- **Redirecting.** The hero can be redirected while moving.
- **One task.** By default one current task; replacing it asks for confirmation only if resources would be lost. Dropping a half-done step is announced.
- **Queue.** A queue of 2–3 tasks can be unlocked by a perk; outside the active zone the inactive hero finishes the current task and the already assigned queue but invents no new ones.
- **Workers** act on their own by rules.
- **Reservation.** Busy stations are reserved rather than becoming a source of duplication.

## 5. Cooking, ware and recipes (GD-03)

A hybrid of manual and passive actions.

- **Manual and passive.** A manual minigame speeds up the work on successful gestures, while passive is slower but needs no attention.
- **Attention to passive work.** Passive does not mean automatically flawless: operations with their own timer may need taking off the stove.
- **Automation.** A skill or upgrade level may automate the finish.
- **Limit.** At any moment there is at most one manual minigame.

| Operation | Manual (real s, TUNE) | Passive (real s, TUNE) | Note |
|---|---:|---:|---|
| Chop a portion | 2.3 | 4.5 | 3–5 short swipes or equivalent taps |
| Wash a plate | 2 | 6 | Swipe/tap, the washed piece stands on the drainer until it is stacked |
| Stir | 2.3 | 4.5 | Circular gesture or tap |
| Assemble a dish | 2.3 | 4.5 | Tap the ingredients or drag/drop |
| Fry / boil | Fixed process, manual flipping/removal | The same heat process | Swipes do not speed up heating; passive needs attention until the finish |
| Clear a table | 2 | 5 | Daughter, ware → rack, carried by hand |
| Take products | 1 per source | 1 per source | Dry shelf, fridge or tea corner |
| Stack washed ware | 1 | 1 | Part of the washing job |

For active operations progress is normalized 0..1; passive finishes the remainder at its own speed.

- **Return to manual.** Returning to manual uses the part already done; a failed swipe takes no resources.
- **Parallelism.** A work station is busy, but the character can leave a self-running heat operation and go to another station (from the base start for the simplest recipes; skills increase parallelism). One shelf, there from Day 1, takes one load that is not plated.
- **Serving.** Cooked food does not teleport to the guest: it needs the pass, ware and serving.
- **Dish chain**: take the products → prepare → heat → take off → plate → pass → serving → payment. Every recipe starts with taking; an empty burner, board or counter starts nothing. Full chains per dish: Playtest2 §3.
- **Mistakes.** Spoiled dishes can be written off and the order repeated; the cost and reason appear in the report.

**Recipes.** The father's base book, themed books for money, required techniques, suppliers and equipment.

- **Availability.** A known recipe may be unavailable because a station or ingredients are missing.
- **Recipe contents.** A recipe is a sequence of operations, quantities, allowed substitutes, tags, cost, base price and quality.
- **Simplification.** No full physico-chemical food simulation is needed.
- **Ingredients.** Unlocking a recipe does not buy its ingredients automatically.
- **Menu.** Recipes are added to the active menu at night; by day an entry can be excluded temporarily through the stop list. A new recipe is announced once, the night before; one button adds it and fills the basket for 4 portions (TUNE).

Starting data for 0.1 (TUNE; all portions are abstract):

| Recipe | Ingredients | Stations / operations | Price / cost ₴ |
|---|---|---|---:|
| «Чай» (tea) | tea, water | tea corner → heat → cup | 30 / 6 |
| «Тост із сиром» (cheese toast) | bread, butter, cheese | products → assemble → stove → plate | 55 / 24 |
| «Яєчня» (fried eggs) | eggs, butter | products → stove → plate | 70 / 24 |
| «Овочевий салат» (vegetable salad) | tomato, cucumber, oil | products → chop → plate | 75 / 26 |
| «Паста з томатами» (tomato pasta) | pasta, tomato, oil | products → chop → boil → plate | 100 / 35 |
| «Домашній суп» (homemade soup) | carrot, potato, water, stock | products → chop → boil → plate | 85 / 29 |
| «Гарячий бутерброд» (hot sandwich) | bread, cheese, tomato | products → chop → assemble → stove → plate | 85 / 30 |
| «Млинці» (pancakes; after the «Домашні сніданки» book) | flour, egg, milk, butter | products → mix → fry → plate | 95 / 32 |
| «Салат капрезе» (caprese salad; Italian cooking book, 0.2) | mozzarella, tomato, basil, oil | products → chop → plate | 100 / 31 |
| «Брускета» (bruschetta; same book) | bread, tomato, basil, oil | products → chop → assemble → stove → plate | 95 / 26 |
| «Паста з грибами» (mushroom pasta; same book) | pasta, champignons, cream | products → chop → boil → plate | 140 / 34 |
| «Піца Маргарита» (pizza Margherita; same book) | flour, mozzarella, tomato, basil | products → mix → bake on the stove → plate | 130 / 30 |

**Heat windows** (real seconds, TUNE). Heating → ready window at full quality → overcooking with falling quality → burning and write-off.

| Recipe | Heating | Ready window | Overcooking until burnt |
|---|---:|---:|---:|
| Tea | 8 | 20 | Does not burn |
| Cheese toast | 10 | 8 | 8 |
| Fried eggs | 12 | 8 | 8 |
| Hot sandwich | 12 | 8 | 8 |
| Pancakes | 14 | 8 | 8 |
| Tomato pasta | 20 | 12 | 12 |
| Homemade soup | 30 | 20 | 20 |
| Bruschetta | 10 | 8 | 8 |
| Pizza Margherita | 20 | 10 | 10 |
| Mushroom pasta | 22 | 12 | 12 |

F03 and F04 lengthen only the ready window. Vegetable salad and caprese salad have no heat operation.

**Dish quality** (BASELINE, numbers TUNE): `Q = clamp(0.45*technique + 0.35*doneness + 0.20*freshness + mastery, 0, 100)`.

- **Technique.** Passive is exactly 55; manual is from 55 to 100 by the share of work sped up by successful gestures. A failed gesture does not punish. For mixed execution it is the average weighted by share of progress. Plating or pouring into a cup counts as assembling, so every recipe has technique.
- **Doneness.** 100 within the ready window; during overcooking it falls linearly to 40. Without a heat operation the factor is absent and the other weights are normalized.
- **Freshness.** 100 for 15 s after the dish is ready, then −2 per second, minimum 40.
- **Mastery.** +0 / +3 / +6 / +10 for the four mastery levels.
- **Consequence.** A timely passive dish without mastery gives 79.75, just below the high-quality threshold (80). Manual precision or mastery clears it.

On Day 1 tea, toast and fried eggs are available. On the nights before Days 2–5 salad, pasta, soup and hot sandwich are added to Lev's book in turn. The player adds them to the menu herself. Pancakes are unlocked by buying the «Домашні сніданки» (Home Breakfasts) book with F05. The Italian cooking book (250 ₴, F05) is bought the same way: its four dishes are dearer, their tags aim at office guests, couples and gourmets, and mozzarella, basil, champignons and cream spoil after 12 days. Each recipe of a book gives Lev 25 XP on the first purchase. Selling a book removes its dishes from the menu but does not take back the experience, nor give it again on a repeat purchase.

- **Purchases** happen at night (in the base version delivery is instant, by morning); a future supplier system may introduce lead times and discounts.
- **Batches.** Products have batches, quantity and price; write-off is FIFO from the first release with inventory (0.0.2). Shelf life in game days applies from 0.2; before that only spoiled and unserved dishes cause losses.
- Do not write off raw ingredients twice.
- **Mise en place** (0.2): before the perk only single preparation is available; after the first real write-off a batches/containers branch appears. After the perk and containers: prep of up to 6 portions, visible expiry, automatic use of the oldest compatible batch.
- **Losses.** A write-off is part of the cost, not an XP farm.

**Recipe mastery** (TUNE: 0/3/8/15 successful servings): familiarity → command → consistency → mastery (later unlocks training cooks).

- **Bonus limits.** Faster manual preparation and wider tolerances do not stack without limit.
- **Lab.** The family lab (0.3+) is unlocked by a joint node of father and daughter after the matching branches.
- **Trials.** At night allowed recipe variations are tested; there is no timer.
- **Cost of a trial.** Spend ingredients on a trial; show quality, cost, tags and required stations; let the player give it her own name.
- **Variations.** Lev picks a known recipe and swaps one product. The direction of the swap determines taste and tags, not the F06 discount. Mira names the dish and decides whether to add it to the menu. One trial spends one portion from the stock on hand and goes to write-off. Show the result before the next trial.
- **Saving.** Only successful variations enter the family book, one per combination. They stay after the source book is sold and have their own price and mastery. The name is in Ukrainian, up to 24 characters, unique among dishes. The book can be exported locally.
- **Failures.** Allow failed experiments with no reputation penalty.

## 6. Guests, behavior and the guest book (GD-04)

A deterministic flow with random variations.

- **Guest state.** Each guest has a budget, base patience, preferences, weights of quality/service/atmosphere, behavior after eating, review state and, if needed, a persistent ID.
- **Guest type.** A type is a tendency, not a guarantee.
- **Hints.** Texts and behavior must give understandable hints.
- **Example.** A student may bring ware back to the till and a grandmother may leave it on the table; some individual guests behave differently.
- **Basic visibility.** The game does not hide the basic order or a necessary action, even before the first perk.

| Archetype | Hint in their line | Typical preference | Typical behavior |
|---|---|---|---|
| Student | «Що є ситне й недороге?» (Anything filling and cheap?) | Budget, filling food | Often returns ware |
| Grandmother | «Як пахне домашнім супом!» (It smells of homemade soup!) | Homely, traditional | Often leaves ware |
| Office guest | «У мене коротка перерва» (I have a short break) | Fast, affordable | Impatient |
| Couple | «Яке затишне місце» (What a cozy place) | Comfort, presentation | Eats longer |
| Gourmet | «Що порадить шеф?» (What does the chef recommend?) | Quality, new dishes | Demanding about taste |
| Freelancer (later) | «Є місце біля розетки?» (Is there a seat by a socket?) | Drinks, comfort | Holds a table longer |
| Regular (later) | «Мені як завжди» (The usual for me) | Individual memory | Loyalty depends on history |

Life cycle: arrival → queue → seated → ordering → waitingFood → eating → waitingPayment → departed. The line has 5 places (TUNE). A guest who finds them full leaves without a review and counts as lost.

- **Table.** A table has its own state: clean / reserved / occupied / dirty.
- **Ware.** The 8 pieces are always in exactly one visible place. A guest carries returned ware to the shared rack on the partition, Mira carries cleared ware there; Lev takes it, washes it and stacks it on the counter; only stacked pieces can be used (Playtest2 §4).
- **Leaving.** A guest may leave before ordering, after a refusal or after a long wait; a paid dish is not paid for again.
- **0.1 scope.** In 0.1 one guest and one dish per table; groups and several courses come later. A "couple" in 0.1 is one guest entity with one shared order.
- **Archetype releases.** Student and grandmother work in 0.0.2; the first five archetypes of the table in 0.1; those marked "later" from 0.3+.
- **Patience** is spent only in the matching phases; waiting for food does not happen while eating.

Recipe tags (homely, filling, light, sweet, spicy, traditional, premium, vegetarian) are understandable in the menu.

- **Dynamic tags.** "Cheap" comes dynamically from budget and price, "fast" from actual service.
- **Choosing** an order uses the menu the guest knows, their budget and tags.
- **Nothing wanted.** When what they want is missing, a refusal, an alternative dish or leaving is possible.
- **Day 1.** The rules are simplified on the first day so that learning is not punished.

**Archetype parameters** (TUNE; patience and eating time in real seconds):

| Archetype | Share in 0.0.2 | Share in 0.1 | Patience | Budget ₴ | Eating | Returns ware |
|---|---:|---:|---:|---:|---:|---:|
| Student | 55% | 30% | 99 | 40–80 | 20 | 70% |
| Grandmother | 45% | 25% | 132 | 50–95 | 30 | 20% |
| Office guest | — | 20% | 77 | 60–110 | 15 | 40% |
| Couple | — | 15% | 121 | 90–160 | 40 | 30% |
| Gourmet | — | 10% | 110 | 100–200 | 35 | 20% |

From Day 8 (T34, TUNE) the shares are: student 27%, grandmother 22%, office guest 18%, couple 13%, gourmet 8%, freelancer 12%. The regular is one person outside the shares.

| Archetype | Patience | Budget ₴ | Eating | Returns ware | Preference |
|---|---:|---:|---:|---:|---|
| Freelancer | 143 | 50–90 | 70 | 60% | drinks |
| Regular (neighbor Marko) | 121 | 90–130 | 30 | 80% | their own «як завжди» (the usual) |

- **The regular.** "The usual" is the first dish served to them; it changes only when it is removed from the menu. Only Mira offers it (the electronic queue waits for her, a waiter takes an ordinary order); when the dish is out or too expensive, Mira recommends a similar one and the review counts it as a substitute. Loyalty 0–5 (start 3): a review of 75 or more adds 1, below 55 takes 1 away. At loyalty 3–5 they come every day, at 1–2 every other day, at 0 once in four days.
- **Patience spending.** Round changes to the nearest patience unit. One reserve for the whole visit: 0.5 per second in the queue; 1 per second while ordering, waiting for food and paying. A guest who has eaten does not leave without paying: zero patience only spoils the review.
- **Learning days.** Patience ×1.5 on Day 1, ×1.25 on Day 2 and ×1.1 on Day 3; on Days 2–3 the lunch rush is also eased further (§15, T62).
- **Honest warning (D04)** restores 20% of the starting patience, once per guest.

**Guest book:** the daughter's first perk (D01), available to buy on the night of Day 1. The guest book section does not exist on any screen until D01 is learned.

- **Facts.** Records facts from real events; split into "noticed once" and "typical behavior" (after 3 confirmations, TUNE).
- **XP.** A new entry gives XP once per fact; the move to "typical behavior" gives none.
- **Messages.** Do not spam with messages.
- **Contents.** The player sees the guest's line, the reason, the source of the observation, known tags, visits and undiscovered facts.
- **Growth.** Later: group analysis, personal regulars, demand forecast.
- **Ambient lines.** Guests may say ambient lines, but these give way to urgent signals.

## 7. Communication, reputation and demand (GD-05)

The main strategic mechanism is managing expectations.

- **Without the board** a guest may ask for a dish from the announced menu that has run out.
- **With the board.** The board lets the stop list be announced before an order is taken; it lowers the number of disappointed guests, but some will not come in.
- **Always available.** Basic accepting and declining of orders is always available.
- **Updating the board** is a concrete action of the daughter, later automatic.
- **A warning** about a queue or delay costs time; it restores part of the patience once when the promise is truthful; repeated promises give no endless bonus.
- **Compensation.** An alternative, a discount and a complimentary item have costs, a visible effect and limits.
- **Stop taking guests.** The «Повна посадка» (House full) sign or a controlled stop of intake is unlocked through skills.

Restaurant reputation: 0..100 internally, 1..5 stars on the HUD.

- **Dimensions.** Six dimensions: food quality, speed, hospitality, atmosphere, value for money, reliability.
- **A review** is computed only from the relevant factors: a customer who left before the food does not rate the taste.
- **Explanation.** A review comes with a short explanation of the dominant factors, with no invented reasons.
- **Honest refusal.** A guest who turned back at the door after an honest board is not a negative review (but is lost demand).
- **Effect.** New reputation changes gradually. Positive reviews and loyalty affect future flow, tips and expectations; they do not create new guests in the middle of an already computed wave. The evening says how the rating changes tomorrow's flow "with today's plans", apart from news and staff; the numbers stay with D08.

**BASELINE/TUNE:** the internal rating starts at 65; after a day with reviews `R_new = clamp(0.75*R_old + 0.25*mean(reviewScores), 0, 100)`, where each `reviewScore` is 0..100.

- **Without reviews** the rating is unchanged.
- **Stars** `1+4*R/100`, rounded to 0.1 for the HUD.
- **Weights** are individual and normalized over the factors present.
- **Reliability.** The reliability rating may receive one separate review for an early close (not −5% for every tap).
- **Flow** (TUNE): `guests per game hour = 2.0 * P(R) * (1 + 0.06*(dishes on menu − 3)) * wave`. The menu multiplier stays within 0.8..1.3. The wave is 1.5 at 12:00–14:00 and 18:00–20:00, otherwise 0.75. `P(R)` is linear between 0→0.3, 50→0.7, 65→1.0, 80→1.25, 100→1.5 (TUNE). After «Більша зала» (Larger Hall) the flow is multiplied by 1.5, Sofiia on shift by 1.2, Olia by 1.15; of this combined product only `1 + gate*(product−1)` applies, `gate = clamp((R−40)/25, 0, 1)` (TUNE). No ceiling by tables: the line and patience are the limit. Day 1 has 8 scripted guests; Day 2 with R=65 and three dishes has 12. On Days 2–7 arrival times blend the wave equally with even spacing and start 50 s earlier, leaving time for the last guests to sit down.
- **Demand** by interval depends on the previous day's reputation, opening hours, menu, capacity, weather, news and marketing; no ceiling by tables.
- **Control.** High reputation must not automatically make the game unbeatable: the player limits seating, schedule and menu.

**Review weights by archetype** (%, TUNE):

| Archetype | Quality | Speed | Hospitality | Atmosphere | Value | Reliability |
|---|---:|---:|---:|---:|---:|---:|
| Student | 20 | 15 | 10 | 10 | 35 | 10 |
| Grandmother | 30 | 5 | 30 | 15 | 10 | 10 |
| Office guest | 15 | 40 | 10 | 5 | 15 | 15 |
| Couple | 20 | 10 | 20 | 35 | 5 | 10 |
| Gourmet | 50 | 5 | 15 | 15 | 5 | 10 |

Each dimension is 0..100 (TUNE):

- **Quality** = the dish's `Q`.
- **Speed** = `min(100, 200 * remaining patience / starting patience)`.
- **Hospitality** = 70; +15 for a greeting (the daughter takes the order herself or walks up to the entrance while the guest is queuing), +15 for a truthful warning or compensation, −30 for a refusal after the order was accepted.
- **Atmosphere** = 50 + decor bonuses, at most 100; each decor category has its own ceiling (§9).
- **Value** = `clamp(80 − 100*(price/recommended − 1) + 0.4*(Q − 80), 0, 100)`.
- **Reliability** = 100 if what was ordered is served; 40 for an agreed substitute; 0 for a cancellation by the bistro.

Early closing after perk D05 (0.2): stop taking new guests, finish those already accepted; a shortening announced in advance has no penalty, an unexpected closing lowers reliability, and cancelling accepted orders lowers it more.

- **Pause.** Pausing or leaving the browser never has a game penalty.
- **No bankruptcy.** There is no final bankruptcy: if there is no money for minimum stock, offer a one-off recovery loan/aid with a cooldown, or a basic recovery menu; optional equipment can be sold at 50% of its price (TUNE).
- **Protected equipment.** Never take away the starting stove, table or minimum tools.
- **Abuse protection.** Aid cannot be farmed endlessly: do not grant it if there is enough cash or stock.
- **Loan** (TUNE): 400 ₴ interest-free. Available at night if the till holds less than 200 ₴ and stock is not enough for 6 portions. Repayment is 50 ₴ per open day, starting on the third day after receiving it; a payment does not push the till below 200 ₴, the rest carries over. One loan at a time; the next one 7 open days after full repayment.
- **Recovery menu.** If the loan condition is met but the loan is unavailable, the game gives ingredients, butter included, for exactly 6 teas and 6 toasts. They cannot be sold, and the remainder disappears after closing.

## 8. Character growth and the tree (GD-06)

**LOCK:** a large PoE2-style graph map, perks with characterful names and artful descriptions in the spirit of KCD2.

- **Exploration.** Future branches can be explored, the map zoomed and panned, a node tapped for its full description.
- **Structure.** **BASELINE:** one tree with two starting points and shared nodes in the center; separate XP and SP for father and daughter.
- **Status of the decision.** This is a proposed decision that had not been approved directly before; chosen for the shared culinary lab and clear interdependencies.
- **Scope.** Do not build 300 nodes before the basic loop is proven.

Nodes: small (simple bonus), named perks (situational property), large (mechanic or item), keystones (strategic trade-off), hidden story nodes (optional).

- **The map** shows different shapes and a short name; the panel on tap shows the artful description, effect, exact range, conditions, SP and linked items; an extra section holds the formula/limits.
- **Visibility.** Locked visible nodes can be read; hidden ones appear through events.
- **Navigation.** Search and path highlighting in 1.0; in the MVP pan/zoom and tap are enough.
- **Spending SP** only at night, with confirmation for large nodes.
- **Respec** at night (0.2+) for a moderate price; do not remove a node needed by owned equipment or staff without a warning and resolving the dependencies. The price is 200 ₴ per node (TUNE), the SP returns to its owner; while later nodes, things or workers depend on a node, it cannot be given back.

| XP source | Father | Daughter |
|---|---:|---:|
| Dish served successfully | 5 | — |
| High quality (≥80 of 100, TUNE) | +3 | — |
| Guest served successfully | — | 5 |
| Guest waited for the food after the D04 warning (once per visit, from 0.2) | — | +5 |
| New guest book entry (once per fact) | — | +10 |
| First new recipe | +25 | — |
| Profitable day | +15 | +15 |

TUNE: the threshold from level L to L+1 = 30 + 15*(L−1) XP; 1 SP per level. Excess XP carries over.

- **Node cost.** A node costs 1 SP of its hero unless the table says otherwise.
- **Day 1 guarantee.** At the end of Day 1 guarantee at least 1 SP for the daughter through a one-off story reward if there is otherwise not enough.
- **Farming protection.** No XP for repeated write-offs, meaningless tapping or failed fake tasks.
- **Workers.** After hiring, 50% of the matching XP for a worker's successful result goes to the mentor (TUNE); do not duplicate manual bonuses; the worker's experience is separate.

The starting tree has 28 nodes (14 father, 12 daughter, 2 joint). A node's release is the first version where its effect works: 4 nodes in 0.0.2, 13 in 0.1, 27 in 0.2; J01 waits for the lab in 0.3+. The list below is a seed backlog, not a promise of the final balance. Recipes, items and mechanics use stable node IDs.

| ID | Node | Prerequisite; effect (TUNE) | Release |
|---|---|---|---|
| F01 | «Точна рука» (Sure Hand) | Each successful stroke at the cutting board and counter lasts 1 tick longer, so manual work is more precise | 0.0.2 |
| F02 | «На око» (By Eye) | F01; +20% tolerance for manual stirring and assembling | 0.1 |
| F03 | «Не перша моя сковорідка» (Not My First Pan) | F01; +15% ready window | 0.0.2 |
| F04 | «Вогонь — мій друг» (Fire Is My Friend) | F03; earlier ready signal, +10% window without burning | 0.1 |
| F05 | «Кулінарні спогади» (Cooking Memories) | New themed books in the shop | 0.1 |
| F06 | «З нічого — вечеря» (Dinner from Nothing) | F05; allowed ingredient substitutes | 0.2 |
| F07 | «Кожному своє місце» (A Place for Everything) | First write-off; batch prep, containers in the shop | 0.2 |
| F08 | «Акуратні заготовки» (Tidy Prep) | F07; prep keeps a day longer, but no longer than its least durable ingredient | 0.2 |
| F09 | «Дві справи одразу» (Two Things at Once) | F07; father's queue of 2 tasks | 0.2 |
| F10 | «Старий вовк біля плити» (Old Hand at the Stove) | F09; hiring/training kitchen staff | 0.2 |
| F11 | «Спочатку — чай» (Tea First) | Once per shift, a break of 15 game min (30 real s) restores 45 min of working budget | 0.2 |
| F12 | «Скрипить, але тримається» (Creaks but Holds) | F11 + 3 shifts with a break + 500 ₴ for orthopedic shoes; +1 h work limit | 0.2 |
| F13 | «Здоровий темп» (Healthy Pace) | F12; a further +1 h limit, the F11 break restores 60 min instead of 45 | 0.2 |
| F14 | «Сучасна кухня» (Modern Kitchen) | F05; professional stations/dishwasher | 0.1 |
| D01 | «Цікаві спостереження» (Curious Observations) | Guest book; first recommended perk | 0.0.2 |
| D02 | «Я знаю, чого ви хочете» (I Know What You Want) | D01; preference tags and type statistics | 0.1 |
| D03 | «Посмішка нічого не коштує» (A Smile Costs Nothing) | +10% starting patience after a greeting | 0.0.2 |
| D04 | «Чесна розмова» (Honest Talk) | D03; one-off delay warning | 0.1 |
| D05 | «Дайте мені п’ять хвилин» (Give Me Five Minutes) | D04; stop new guests/early close | 0.2 |
| D06 | «Я все порахувала» (I've Done the Math) | Cost breakdown and payback forecast | 0.1 |
| D07 | «Копійка до копійки» (Every Penny) | D06; −5% on the matching wholesale purchase | 0.1 |
| D08 | «Районний радар» (District Radar) | D02+D06; customer/demand forecast | 0.2 |
| D09 | «А якщо прикрутити ось це?» (What If We Bolt This On?) | Engineering modifications of stations | 0.2 |
| D10 | «Це не баг, це особливість» (It's Not a Bug, It's a Feature) | D09; temporary recovery of a faulty station (after events) | 0.2 |
| D11 | «Я не можу розірватися» (I Can't Split Myself) | D03; daughter's queue of 2 tasks and the electronic queue (T22), hiring a cleaner/dishwasher (T23), hiring a waiter from 0.2 | 0.1 |
| D12 | «Передай далі» (Pass It On) | D11; mentoring, worker priorities | 0.2 |
| J01 | «Сімейна кулінарна книга» (Family Cookbook) | F06+D02 and one of Lev's dishes at "consistency"; 1 SP from each, original recipes | 0.3+ |
| J02 | «Сімейна справа» (Family Business) | F10+D12; 1 SP from each, at night choose the dish that the cook and the waiter serve first when they can | 0.2 |

In 0.1 do not show as an available perk one whose effect is not implemented; it may be shown grayed out as a "future possibility" only in dev/demo.

- **Tree growth.** Gradually grow to 80–120 meaningful nodes in 0.3–0.9; the target is 150–250 in 1.0, not a required number for release.
- **Tangibility.** No more than two levels of small +% nodes in a row without a tangible result.
- **Keystones** (T34, TUNE), joint, 1 SP from each, appear with the district news (Day 8). «Сімейні традиції» (Family Traditions; F04+D08, for signature cooking): +8 quality on Lev's dishes, a 3 ₴ tip for a dish of theirs with quality 90 or more; cooks get no bonus. «Кухня майбутнього» (Kitchen of the Future; F14+D10, for a team; appears with D09–D10): stove, cutting board, counter, sink and dishwasher times −25% of base for heroes and staff, a 5 ₴ tip for serving within 60 s of the order, upkeep +95 ₴ per day. «Місце для своїх» (A Place for Our Own; F10+D08, for family play): Oksana and Taras come every day, separately from Marko; each of the three leaves a 10 ₴ tip; ordinary flow is 5% smaller. A node’s tips add to the tips for prep and service. Only one of the three can be learned at a time until a respec. Each must give 3–15% more in its own build than the game without it, and take no more than 8% from the others (§15).
- **Secrets.** Optional secrets for positive recovery after a mistake or for funny events; do not reward deliberately spoiling dozens of dishes.

## 9. Items, buffs, staff (GD-07 / GD-08)

Shop: basic items for money, professional ones for money + a skill, special ones for story/reputation.

- **Decor.** About half of the decorative items need no SP.
- **Roles of the systems.** An item may change a station, capacity, speed or comfort; a skill, the ability to act or a hero's effectiveness; a worker is who performs; reputation is the consequence of service.
- **Transparency.** Tapping a characteristic shows the base, the sources and the total.
- **Modifier limits.** TUNE: additive speed modifiers stay within 0.5..2.0 of base; patience within 0.6..1.6; different categories apply to their own quantities.
- **Decor ceiling.** Do not add up endless plants: a decorative bonus has a ceiling per category/zone.
- **The «Декор» (Decor) tab** (night): the bistro's name (dish name rules, except uniqueness), hall floor and wall colors (free) and decorations, each in its own place by the hall wall, occupying no cells. Categories with a ceiling (TUNE): greenery 10, light 12, walls 12, comfort 16. The name is shown on the title screen, above the door and in the evening report.

| Item | Price ₴ (TUNE) | Effect / condition |
|---|---:|---|
| «Дошка» (chalkboard) | 250 | Manual stop list, a direct action of the daughter |
| «Рослина» (plant) / «Лампа» (lamp) | 80 / 120 | Atmosphere +5 / +8: greenery / light |
| «Великий фікус» (large ficus) / «Гірлянда» (string lights) | 180 / 150 | +8 / +7: greenery / light; D01 / D03 |
| «Сімейні фото» (family photos) / «Картина з соняхами» (sunflower painting) | 100 / 350 | Walls +6 / +10; painting: D02 |
| «Бабусин буфет» (grandma's sideboard) | 400 | Comfort +10; F05 |
| «Зручні стільці» (comfortable chairs) | 250 | +15% patience of seated guests |
| «Вініловий програвач» (record player) | 450 | Comfort +12, optional sound |
| «Професійний ніж» (professional knife) | 450 | −20% chopping time; F01 |
| «Контейнери» (containers) | 250 | 6 portions of prep; F07 (0.2). If a dish from prep is served within 60 s of the order, the guest leaves a 30 ₴ tip. Tips enter revenue at payment; the menu price and the value rating do not change. |
| «Друга конфорка» (second burner) | 800 | +1 parallel heat process |
| «Домашні сніданки» book (Home Breakfasts) | 300 | Pancake recipe; F05 |
| Italian cooking book | 250 | 4 recipes; F05, ingredients required (0.2) |
| «Посудомийка» (dishwasher) | 2400 | Passive washing of a batch; F14 |
| «Електронна черга» (electronic queue) | 1200 | Partial automation of order taking; D11 |
| «Авто-стоп-лист» (auto stop list) | 1800 | Shows availability from stock, reservations and ready dishes; replaces manual board updates while the player owns it; D12 (0.2) |

Items without a release mark are part of 0.1: 10 entries in total.

Staff are purely passive, not manually controlled avatars.

- **Hiring order.** The first hire in 0.1 is a cleaner/dishwasher (D11). From 0.2: a cook's assistant and a cook (F10) and a waiter (D11); the hiring order depends on the bottleneck. Barista and administrator from 0.3+.
- **0.2 roles** (TUNE). Cook, 200 ₴: makes the dishes they know on their own, from the first step to the pass. Ostap gives a free Lev 20 s to take an order and reserves the first open order for 20 s while Lev holds food or has a pan on the stove. An order Lev is collecting stays his. Cook's assistant, 180 ₴: chops the chosen prep into containers and washes. Waiter, 220 ₴: takes orders and carries dishes. Guests tip 20 ₴ for each dish Sofiia delivers. Precise manual work stays with Lev; greeting, warnings and payment stay with Mira.
- **Worker data.** Each has an ID, name, role, available tasks, speed, quality, training, daily wage, assigned shift, priorities.
- **Mentoring.** The father trains kitchen workers, the daughter the hall.
- **Training** a recipe at night requires the father's mastery, a cost and one finished day before it is available; the untimed evening does not allow endless free training.
- **Priorities.** First a simple priority list; later conditions such as "if clean plates <3, wash".
- **Limit.** A cook does not make a recipe they do not know.
- **Wages** are 120–350 ₴/shift per worker (TUNE; the first cleaner/dishwasher is 120) if assigned for the day; an unscheduled shift is unpaid.
- **Hiring and firing.** Hire/fire at night; warn about available funds, training, role and wage.
- **Productivity.** Workers may outdo the father's passive work, but never create resources or orders from nothing.
- **Out of scope.** No mechanics of complex labor contracts, mood or HR simulation in the MVP.

## 10. Economy, reports and building (GD-09 / GD-10)

Starting balance 900 ₴ + starting equipment and stock for a training day (TUNE).

- **Fixed costs.** Starting fixed costs are 100 ₴ per open day; family wages = 0.
- **Visibility.** The player sees the till, daily operating costs, stock, cost, margin and a forecast of funds until morning.
- **Prices** can be changed at night within a transparent range (TUNE: 0.8–1.5 of the recommended one); a guest reacts to the price-to-value ratio.
- **Tips** enter revenue as a separate line.
- **Inventory** is FIFO; a reservation is not a write-off; consumed ingredients go into the cost of the sold dish or into write-off, but not both.
- **Buying** stock is a cash outflow, not a second expense when used.
- **Equipment.** Buying equipment is a cash outflow, not an operating expense; depreciation and taxes are out of scope.

One-day example: opening 850, revenue 900, purchases 200, wages 120, upkeep 100, upgrade 250 → till 1080.

- **Operating result.** If the cost of food sold is 260 and write-offs 30, the operating result is 900−260−30−120−100 = 390.
- **The difference** between cash and profit is explained by stock and the purchase.
- **The closing report** records the active shift and shows night purchases as a separate block of the same day; the move to the next day carries the closing cash over.
- **Precision.** Financial records are integers (kopiikas, not float).
- **Bookkeeping.** One ledger of transactions and per-day aggregates is enough.

Report: revenue, operating profit, cash, customers served/lost, average bill, write-offs, top dishes, reviews, reasons for losses, station load, workers' earnings.

- **Reasons.** An explanation like "4 guests left because of the queue" must come from actual events.
- **Two styles.** A high family margin vs a smaller margin with workers and greater throughput: both styles are viable.
- **Example.** A simplified example: 22 orders * 65 ₴ contribution margin − 200 = 1230; a team 45 * 65 − 200 − 650 = 2075; at 22 orders the team gives 580.
- **Balance.** Do not balance on absolute profit alone: manual work has a price in the player's attention.

Building: hall, extra kitchen zone, storage, terrace, all within one location.

- **Terrace** (T34, TUNE). 1500 ₴, 3 days of works (shifts 10% shorter), upkeep 10 ₴ per day, two tables outside beyond a wall with a door. Closed in rain and frost: nobody sits at them and there are no extra guests; in dry weather demand ×1.25, as far as the rating gate of §7 lets it. The bulletin and the radar say so the day before. Built before or after «Більша зала» (Larger Hall).

- **Timing.** For the duration/shortening rules see GD-01.
- **Payment.** Money is taken once at the start, progress is shown; one active building project until 1.0, to keep the schedule simple.
- **Slots.** New slots are available after completion; equipment is moved only at night, without blocking paths.
- **A chain** of restaurants belongs strictly to 2.0; do not create a simulation of other locations now.

## 11. Living world, events and retention (GD-11)

The first days are scripted onboarding built on real situations, then organic progression.

- **Pace.** The first shift is 5 h / 10 min, but the first order comes within 30–60 s; the first reward within 2–3 min; the first evening choice after the shift summary.
- **Hints** are small, skippable and can be re-read.
- **Skipping** the tutorial does not block mechanics.
- **Comic and explanations** (owner's decision).
  - **Intro.** A new game begins with a short comic of 3–5 panels: who Lev and Mira are, why they are opening a bistro, why each takes their own part of the work and where the starting money comes from.
  - **The starting budget** is part of the story, not just a number: 900 ₴ is Lev's savings (working version), and a panel says what it has to cover.
  - **Key moments.** A further 1–3 panels each: the first evening, the first helper, the first named family dish, the summary of the first week and of the first month (evening of Day 30). The panels explain what is happening from the story's point of view.
  - **Light explanations.** A new mechanic is explained by a short card when it is first needed; these continue the hints of the first order rather than duplicating them.
  - **Controls.** Panels are turned by touch, can be skipped and re-read from the pause menu; game time stands still meanwhile.
  - **Drawings.** First simple panels in the game's style, the final ones together with the art (T28).
- **Retention.** Measure retention for this private game through a voluntary playtest; do not add analytics or telemetry.

| Day / trigger | Problem → opportunity |
|---|---|
| 1 | Meeting the heroes, first order, first payment, guest book |
| 2 | Parallel guests, manual vs passive, buying a small item |
| 3 | A product shortage → the board and the stop list |
| 4 | Dirty ware → a chance to optimize / first automation |
| 5 | First write-off → the reason for losses in the report, more accurate purchasing. The event is saved and from 0.2 unlocks F07 and the container |
| 6 | F05 and the «Домашні сніданки» book → menu choice |
| 7 | Weekly report → first helper (D11) or an investment |

This is the order of introduction, not forcibly scripted defeats.

- **Flexibility.** If the real problem did not arise, give another learning situation or postpone.
- **Goals.** The early tree and shop show clear goals.
- **Waves.** After day 7, waves: demand → bottleneck → upgrade → relief.
- **Difficulty.** Do not scale by a fixed % every day regardless of the player.
- **Events.** Weather, local happenings, discounts, delivery delays, repairs, a critic, regular visitors.
- **Event limits.** No more than one significant negative event per day, with a cooldown (TUNE: 3 days); warn about forecast events through the district bulletin.
- **The street.** Outside the building is a drawn old-town lane with garden and stream, quiet constant motion and rare passers-by. It has no effect on the game (Playtest2 §5).
- **The critic** (T34, TUNE). On the day of the news about them one person outside the shares comes: budget 250–350 ₴, takes the best-mastered dish on the menu, quality counts for 60% of the review. The review counts as 5 ordinary ones in the day's average and is printed in the evening as a column. From 85 points it is praise: for the next three days there are 60% more gourmets; a bad review has no consequences beyond the ordinary daily rating step.
- **No external data.** Do not simulate real weather, calendar, geolocation or external APIs.
- **Late game**: different restaurant builds, signature recipes, decor, staff, long shifts, renovation.
- **Ending.** There is no mandatory ending; a small bistro is success too.

## 12. UX / Art / Audio (GD-12)

**LOCK:** landscape, cozy isometric 2D, inspired by Apple Liquid Glass, hybrid camera, a minimum of permanent HUD.

- **Style.** The visual direction is warm wooden surfaces, pastel greens, soft static shadows, original stylized heroes; recognizable station silhouettes, a clear difference between clean, dirty and ready.
- **Placeholders.** Do not use emoji as final graphics; placeholders are acceptable until a mechanic is confirmed.
- **Originality.** Do not copy the graphics of the references.

| Layer | What it shows |
|---|---|
| L0 — permanent | Top: day/time, cash/rating, pause; bottom: portraits of the two heroes with 1 status and an overview button |
| L1 — world | Ware, a guest's hand, food, steam, short progress, every guest at a table or the till shows one sign of need; speech at most two bubbles |
| L2 — context | The available action, order contents, a reason, the minigame; at most one context panel |
| L3 — strategy | Separate screens for menu, stock, shop, characters/tree, guest book, staff, reports, building, settings |

Do not turn strategy screens into an active HUD.

- **During a shift** a quick order/stop-list panel is available; «Бістро» opens the available sections by day, read-only, with the game paused (Playtest1 (a) 3).
- **Signal from the other zone.** The most important signal of the other zone is aggregated on the portrait: normal/attention/urgent, color + icon + short text.
- **Signal priority.** At most one critical signal at a time, without losing the other reasons in the context view.
- **Accessibility.** Color is not the only carrier of information.
- **Touch.** Buttons, portraits and list rows are at least 44×44 CSS px; places in the room follow GD-02 «Tap targets». Do not overlap safe edges, the notch or browser bars.
- **Modes.** Two modes of animation/transparency.
- **Glass** is only for controls and navigation: translucent fills, outlines, gradient; no constant refraction or blur of the Canvas.
- **The minigame** is compact and allows a tap alternative; a gesture interrupted by a system screen keeps the completed part.

- **Sections.** A section appears when it becomes usable; one that was not there on the first night is marked «Нове» until first opened (Playtest1 (a) 1).
- **Orders.** Tickets are numbered in cooking order. The pan shows its dish.

A strategy screen is ordinary readable DOM panels with scroll and filters; the large tree uses pan/zoom, nodes and a detail panel.

- **Pause menu.** The pause menu has: continue, sound, graphics, save, exit.
- **PWA.** Support a Home Screen PWA as an option; do not require installation.
- **Fullscreen and portrait.** At the start a «Грати / На весь екран» (Play / Fullscreen) button; if the browser does not support fullscreen, play in the available area with an explanation; in portrait, pause and suggest rotating.

Sound: door, steps, chopping, sizzling, boiling, ready, ware, till, new entry, SP, the heroes' humming.

- **Concurrency.** No more than 6–8 simultaneous sources (TUNE), prioritize functional signals; sound information is duplicated visually.
- **Volume.** Separate volumes for music/ambience/effects/voices, mute.
- **Pause.** Silence on pause; playback starts after a user gesture.
- **Limits.** No heavy video and no procedural sound in the background.

## 13. Scope and design criteria

- 0.0.1: graybox kitchen/hall, two heroes, real controls, manual/passive chopping, timer, pause/restore.
- 0.0.2: 2 tables, 3 recipes, 2 archetypes, a full Day 1 and the move to Day 2, 4 nodes, the board.
- 0.1: one restaurant, 6–8 recipes, 12–20 ingredients, 4–5 archetypes, a full daily loop, shop, stop list, guest book, basic reputation, finances, 13 nodes, the first passive helper.
- 0.2: 27 nodes with real effects, training, batches, events, building, detailed reports.
- 0.3–1.0: lab, story, large branches, deep automation, customization, scaling within one location.
- 2.0: several restaurants.

The exact order and gates are in the Roadmap.

The design passes the check if a new player understands within 1–2 min how to switch and how to take, cook and serve an order; understands why a guest refused without outside instruction; after the first day can name a desired upgrade and its benefit; after 5–7 days does noticeably fewer repetitive manual actions or deliberately chooses a manual family strategy. These are criteria to observe, not proven conclusions. Do not require 100% success on every day. The actual balance is adjusted from playtests.

## 14. References and decisions after research

Checked 25.12.2026. Official pages and developers' materials were studied; we do not claim to have played these games ourselves. We borrow principles, not content.

- [PlateUp! — developer's account on Xbox Wire](https://news.xbox.com/en-us/2024/02/16/plateup-combining-kitchen-chaos-and-management/): day work, night planning, equipment, automation. Our decision: a permanent restaurant, without a roguelite reset.
- [Chef RPG — official Steam page](https://store.steampowered.com/app/1796790/Chef_RPG) and [developer updates](https://steamcommunity.com/app/1796790/allnews/): RPG navigation, recipes, separate branches for manual and automatic cooking; our approach is shorter tasks, two heroes and mobile UX.
- [Good Pizza, Great Pizza — TapBlaze on Google Play](https://play.google.com/store/apps/details?id=com.tapblaze.pizzabusiness): readable orders, equipment growth, decor. [Good Coffee, Great Coffee — press kit](https://tapblaze.com/gcgc/press/): tactility, short interactions, atmosphere and story.
- [Diner Dash — publisher's video](https://www.youtube.com/watch?v=wYnhLF0fGXQ): the logic of seating, serving and clearing. Do not copy the rigid level race.
- [Path of Exile 2 — Steam / Grinding Gear Games](https://store.steampowered.com/app/2694490/Path_of_Exile_2/): large graphs, routes and specializations; [Kingdom Come: Deliverance II — official page](https://www.deepsilver.com/games/kingdom-come-deliverance-ii): growth through using skills, perks, mentors and story. Little Bistro's tree is deliberately much smaller.
- [Apple HIG — Materials](https://developer.apple.com/design/human-interface-guidelines/materials): separating the control layer from the content; our glass style is cheap visual styling, not literally the system technology.

## 15. Decision log and boundaries

Approved: isometry, switching, the division of labor between Lev (kitchen) and Mira (hall), all game texts in Ukrainian, hybrid cooking, passive workers, fixed slots, no final bankruptcy, time/pause, hybrid camera, a large tree, characters, the guest book, one location, a chain in 2.0.

- **Details** without separate approval: the names Lev/Mira, a shared tree, one time speed + a short Day 1, XP/reputation formulas, starting prices and inventory, 28 seed nodes, local Ukrainian language, renovation limits.
- **Changes.** These must not block agents; change them after a playtest with a short note of the reason.
- **Out of scope.** Do not add combat, network, payment or social systems or complex accounting.
- Do not expand the scope for the sake of a technical demonstration.

**Clarifications of 25.12.2026** (removing contradictions between documents, BASELINE):

| Decision | Reason |
|---|---|
| Every seed node has a release | 0.1 required at least 12 nodes but did not name them |
| F07, containers and shelf life are 0.2 | Day 5 in 0.1 referred to a mechanic that the Roadmap delivers in R4 |
| The first hire is a cleaner/dishwasher through D11 | F10 depends on F09 and F07, so a kitchen hire is unreachable in 0.1 |
| J01 is 0.3+ | The lab is delivered in R5 |
| The «Домашні сніданки» book, 300 ₴ | Pancakes needed a book that was not in the shop |
| F02 applies to stirring and assembling | There is no "dosing" operation |
| F13 strengthens the F11 break | A loss of speed at the end of a shift is described nowhere |

**Starting balances of 25.12.2026** (TUNE). Patience, budgets, flow, quality, heat windows, review weights, the loan and the F11 break are set in §5–§8. The guide is a simplified simulation: 500 seeds per row, 2 tables, 60% manual actions, the basic 6 hours (Day 1: 5 hours). It is not a playtest: burning, gesture errors, the stop list and the player's decision time were not modeled.

| Scenario | Served | Lost | Margin before fixed costs ₴ | Average review |
|---|---:|---:|---:|---:|
| Day 1, 8 guests | 8.0 | 0.0 | 241 | 82 |
| Day 2, 12 guests | 12.0 | 0.0 | 363 | 81 |
| 0.1, 18 guests, one burner | 16.0 | 1.8 | 523 | 73 |
| 0.1, 22 guests, one burner | 17.3 | 4.0 | 536 | 67 |
| 0.1, 22 guests, two burners and a cleaner/dishwasher | 20.3 | 1.3 | 695 | 76 |

"Served" and "lost" do not always add up to the total: the remaining guests are still inside at the end of closing.

**Baseline at a human pace, 30.12.2026** (T58 method, figures after T62; `tests/unit/player.ts`). One person gives one order at a time, 2 s after seeing the move, changes portraits, and leaves the work alone or strokes the hero in front. These are bot runs.

Days 1–7, two tables, one burner, full stock, seeds 1–5, alone / by hand. Days 6 and 7 are the same run.

| Day | Paid | Lost | Served % | Result ₴ | Orders a minute | Order to plate, median and slowest tenth, s | Slowest tenth at the door, s |
|---|---:|---:|---:|---:|---:|---|---:|
| 1 | 8 / 8 | 0 / 0 | 100 / 100 | 142.8 / 142.8 | 8.5 / 8.5 | 37.5, 48.9 / 34, 43.4 | 1.4 / 1.4 |
| 2 | 13 / 13 | 0 / 0 | 100 / 100 | 339 / 339 | 11.2 / 11.2 | 38.8, 48.5 / 36.6, 43.3 | 1.4 / 1.4 |
| 3 | 13 / 13 | 0 / 0 | 100 / 100 | 337.4 / 337.4 | 11.3 / 11.5 | 41.3, 52.9 / 36.5, 46 | 2.3 / 1.4 |
| 4 | 13.6 / 14 | 0.4 / 0 | 97 / 100 | 358.4 / 378.4 | 11.7 / 12.2 | 43.1, 63.7 / 37, 51.1 | 48.6 / 23.6 |
| 5 | 14.2 / 14.6 | 0.8 / 0.4 | 95 / 97 | 357 / 389.8 | 12.1 / 12.7 | 46.8, 65.5 / 40.1, 57.2 | 51.4 / 36.5 |
| 6–7 | 14.6 / 15.6 | 1.4 / 0.4 | 91 / 98 | 388.2 / 421 | 12.7 / 13.2 | 46.3, 58.3 / 41.3, 53.9 | 67.4 / 49.3 |

A hundred days, average of seeds 7, 19 and 31. The team is Taras, Ostap and Olia, the last two from the larger hall on.

| Build | Paid / came | Lost a day: food late / unserved at closing / door full / left the line | Result ₴ | Orders a minute, busiest | Order to plate, s | Hall bought |
|---|---:|---|---:|---:|---|---|
| Family, alone | 1334 / 1887 | 1.5 / 2.8 / 1.0 / 0.3 | 41217 | 11.8, 21 | 46, 64 | – |
| Family, by hand | 1462 / 2008 | 1.1 / 2.9 / 1.2 / 0.3 | 46691 | 12.8, 21 | 41, 55 | – |
| Team, alone | 4646 / 5020 | 3.0 / 0.7 / 0.1 / 0 | 116702 | 11.2, 24 | 47, 87 | Days 16–18 |
| Team, by hand | 4860 / 5234 | 3.0 / 0.6 / 0.1 / 0 | 124790 | 11.6, 24 | 45, 87 | Days 14–16 |

- **What T58 tuned.** Hand work 5 / 2.5 s, then patience +10%, the softened lunch rush of Days 2–7, Ostap's 20 s for Lev, Sofiia's 20 ₴ a dish, and last the terrace: 1800 → 1500 ₴ to build, 20 → 10 ₴ a day.
- **Lev beside the team** cooks 42–44% at this pace (35% wanted, §2). The bot also takes his break (F11) and learns F12 and F13; without them it was 31% on seed 7.
- **Noise (measured at T58).** One seed moves the terrace by weeks: alone it pays back on Days 26 and 35 on seeds 19 and 7 and not by Day 45 on seed 31, while the mean pays back on Day 35. More demand than ×1.25 does not help: the heroes cannot serve it.
- **Still weak.** The family loses about 30% of its guests over the hundred days, half of them unserved at closing.

**Balance of the late days, 30.12.2026** (`npm run test:sim`, the same bots, hand work left alone, seeds 7 / 19 / 31).

**100 days**, decisions every 0.5 s.

| Build | Paid / lost | Result ₴ | Till ₴ | Save KB |
|---|---:|---:|---:|---:|
| family | 1644/366, 1678/353, 1657/341 | 56052, 56386, 56204 | 53808, 54162, 53975 | 91–92 |
| with a team, 15 h | 5058/255, 5084/263, 5073/239 | 129584, 130229, 132522 | 123399, 124139, 126469 | 265–274 |
| signature | 1594/238, 1581/263, 1596/226 | 54424, 50661, 52421 | 53161, 49779, 51535 | 87–89 |

The team earns 2.31–2.36 times as much as the family (`test:sim` requires 1.9–2.5), and Lev serves 46–48% of its dishes.

**A larger team, 45 days, 15 h, the larger hall**, result ₴.

| Seed, decisions every | Pair (Taras, Ostap) | + Sofiia | + Olia | All four |
|---|---:|---:|---:|---:|
| 7, 0.5 s / 2 s | 27330 / 24434 | 31724 / 34745 | 49864 / 41260 | 59706 / 64507 |
| 19, 0.5 s / 2 s | 28978 / 24832 | 33943 / 36049 | 50445 / 43478 | 60446 / 68124 |
| 31, 0.5 s / 2 s | 27551 / 22008 | 31284 / 32505 | 50750 / 39133 | 61568 / 62192 |

**Three big choices**, 45 days, decisions every 0.5 s: the result with the node as a % of the game without it; **bold** marks the build whose result `test:sim` holds to 103–115%.

| Choice | Family | Team, hall and 15 h | Signature |
|---|---:|---:|---:|
| «Сімейні традиції» (Family Traditions) | 106.5 / 110 / 108.7 | 106.4 / 105.8 / 104.8 | **108.2 / 108.5 / 111.4** |
| «Кухня майбутнього» (Kitchen of the Future) | 104.8 / 108.5 / 106.6 | **109.5 / 109.7 / 111.1** | 100.6 / 105.4 / 103.7 |
| «Місце для своїх» (A Place for Our Own) | **107.4 / 108.9 / 110.4** | 102.2 / 103.2 / 104.5 | 117.2 / 112.8 / 119.8 |

- **What T40 tuned.** Terrace upkeep 30 → 25 ₴ (seed 31 paid back on Day 41). A Place for Our Own −15% guests and 15 ₴ tips → −5% and 10 ₴ (it took up to 12% from the team). Ostap waits 20 s instead of 6 s and staff gain 8% speed a level instead of 10% (Lev cooked under 35% beside a team).
- **A short till.** More guests can empty the stock sooner. The loan card appears on the night the money is spent, above every tab, and again the next night if the player went on without it.
- **Limits.** A Place for Our Own gives signature cooking more than the family one, and the rating-driven demand alone does not cure the heroes' idle time.

**Tuned from the picture play, 30.12.2026** (T62). The player who reads the screen waited 46–54 s for a plate on Days 1–3, the bot 38–42 s.

- **Hand work 5 / 2.5 → 4.5 / 2.3 s.** It was up to 9 s of a ticket on Days 1–3 and 20 s in a late shift; Playtest2 §3 loosens hand work before the chains.
- **Days 2–3: patience ×1.25 and ×1.1, arrivals eased ¾ of the way to even** (both were as later days: ×1, ½). Guests waited 26–37 s for a table and one left on Day 2. A bot answering after 3.5 s lost 2.3 and 2.5 guests on those days before and 1.4 and 1.9 after (20 seeds). Days 4–7 keep the lunch rush and the patience.
- **Take stays 1 s a source.** The notes do not single it out: walking was up to 10 s of a ticket, and a pickup is one or two sources.
- **Both heroes stay needed.** Beside the team Lev still cooks 42–48% of the dishes.
- **The book's payback.** Over 30 days seeds 1–4 did not earn back the Italian book on their mean, while over 16 seeds it gains more than before (476 against 408 ₴); `simulation-payback.test.ts` takes eight.

The picture play before and after, one run each, so a change of path moves the tails:

| Shift | Paid | Order to plate, median and worst, s |
|---|---|---|
| Day 1 | 8/8 → 8/8 | 46.1, 62.1 → 44.6, 55.5 |
| Day 2 | 11/14 → 11/14 | 49.7, 65.7 → 47.1, 62.3 |
| Day 3 | 11/15 → 11/15 | 54.4, 76.4 → 55.4, 75.4 |
| 12 alone, Day 41 | 12/12 → 11/12 | 45.7, 128.8 → 42, 142.1 |
| 20 with staff, Day 41 | 20/20 → 20/20 | 49.7, 78.6 → 40.5, 93.2 |

The wait at the door on Days 2–3 did not fall in this play (26 → 29 s, 37 → 35 s), unlike the bots'.
