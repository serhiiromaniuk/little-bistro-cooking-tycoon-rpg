# Playtest 2: real kitchen, real people, a living street

Date: 2026-12-27. Written by the planner (Opus) and GPT Sol (`gpt-6.2-sol`). Code facts are from commit 92dab06; screenshots were taken at 844×390. Game texts are Ukrainian. Numbers marked TUNE may change after play.

**One rule for everything: one tap is one job at one visible place, and every thing and every person is somewhere you can see.**

## 1. Diagnosis

**1. Tap boxes.** `BistroScene.ts` gives every station the same 96×76 box plus 6 units on each side (`camera.ts hitBox`). At 844×390 that is **121×99 CSS px** for each station, while neighbours in the back row stand only 40 px apart. Boxes of the fridge, board and stove overlap by about 70%; the model fills only 14–30% of its box. The active hero also wins every tap on his 85×94 box. The rule comes from RL (a) "Tap areas use 96×76" and TR §3.3.

**2. Cooking.** Tea and eggs have only two steps, `heat` and `plate` (`dishes.ts`). `heat.ts useStove()` makes the food out of the stock count when Lev touches an empty burner. The fridge even says «Продукти беруться звідси самі». The board and counter do the same through `beginFood()`. Playtest 1 (a) 6 had rejected carrying products; this playtest overrules it.

**3. Words.** GDD §4 and Playtest 1 (a) 7 ask for a sign with a second line on every station. On the first morning 10 station signs, two ware signs and the bistro name are on screen.

**4. Kitchen, ware, people.**
- The sink is at (0,2), the counter at (0,4), and cell (0,3) between them is empty.
- `clearTable()` and the returning guest do `wares.dirty++`: the plate jumps from the hall to Lev's sink. Washing does `clean++`: it jumps to the counter.
- Every payer walks to the one cell (9,6) (`guestCells.desk`).
- The chair of table 2 is drawn in cell (8,4). That is also Mira's place for table 2, while the core believes the guest is in (9,5). So they stand in each other. Table 1 has the same mismatch.
- Guests enter and leave through (10,3), which is also Mira's place at the entrance.
- TR §3.3 allows it: "actors may visibly pass through each other".

**5. Outside.** Nothing is drawn there. RL (a) covers the room and the terrace only; behind them is the flat colour #29343a, and the name sign hangs in it.

## 2. The kitchen

Grid stays 12×8, Lev's zone x 0–5, Mira's x 6–11. Only the marked places change.

| Place | Model at | Stand at | Holds |
|---|---|---|---|
| «Продукти»: dry shelf (new) | (0,0) | (0,1) | bread, pasta, flour, potato, oil, spices, bottled water |
| «Продукти»: fridge | (1,0) | (1,1) | eggs, butter, cheese, milk, cream, broth, mozzarella, tomato, cucumber, carrot, basil, mushrooms |
| Board | (2,0) | (2,1) | knife |
| Stoves 1 and 2 | (3,0), (4,0) | (3,1), (4,1) | a frying pan and a pot at each burner; a covered worktop until burner 2 is bought |
| Sink | (0,2) | (1,2) | tap, tub |
| Drainer (new, closes the gap) | (0,3) | (1,3) | washed pieces; the bought dishwasher stands under it |
| Counter (was 1×2, now 1×1) | (0,4) | (1,4) | clean plates and cups in stacks, place to work, whisk, spoons |
| Tea corner (new) | (0,5) | (1,5) | kettle, tea tin, a jug of the same bottled water |
| Shelf (new) | (0,6) | (1,6) | one place to set a load aside; bought containers above, scrap bin beside |
| Pass | (5,2–3) | (4,2) or (4,3); hall (6,2) or (6,3) | three plates |
| Dirty rack (moved from (6,4)) | (5,4) | (4,4); hall (6,4) | all 8 pieces in visible slots |

- The left wall is now one unbroken run: sink, drainer, counter, tea corner, shelf. Food goes along the back and left walls; dirty ware crosses the open middle in three cells and the player sees it.
- Fridge and dry shelf are **one target** with two silhouettes. Sink and drainer are one target too.
- The partition stays low and holds only the pass and the rack: whatever stands there hides Lev's hands (that is why the sink does not move to it).
- Olia starts at (3,5): (4,4) becomes the rack's kitchen side.
- Food models change with the load: raw on a tray, cut, in the pan, plated. Lev's hands always show it.

## 3. Cooking

### Rules

1. A new step `take` starts every recipe. Only `take` makes a food and takes units from the stock. An empty burner, board or counter with empty hands starts nothing. A prepared portion starts after its `chop` and promises its ware when it is taken from the containers.
2. One tap on «Продукти» collects the whole recipe on a tray. Lev visits the dry shelf first and then the fridge if both are needed, 1 s each (TUNE). The same units, FIFO, substitutes and costs as now. The whole recipe leaves the stock and the ware is promised at the first touch. Cancelled before it: nothing is spent. After it the pickup is finished, even if the guest has left.
3. The next dish is the first order for this source that is not started; «Першим» changes it until Lev touches the first product. Tea waits at the tea corner, food at «Продукти», so choosing a place already chooses between them. The first ticket says the step in words: «Візьми яйця · стіл 2». If that order is blocked, the ticket says why. The game never silently starts another dish.
4. A clean plate or cup is **promised at `take`**. No free one: «Немає чистих чашок», and the sink is pointed at. This stops Lev from standing with a full kettle, no cup and no free hand. The promise is counted from unfinished food; it is not a new saved field.
5. One load in hands. No place is highlighted (owner, 28.12, replaces the soft outline): the player remembers the places, the 2 s name identifies them.
6. The shelf takes one load that is not plated: raw, half-made or just off the stove. If Lev holds a load and the player taps a ready pan while the shelf is free, one button says «Відкласти й зняти»: he walks to the shelf and back, and the pan is judged again when he arrives. Unfinished work at the board or counter can also be moved there.
7. A begun load is finished, set aside or thrown away («Викинути»); it does not go back to the fridge. It may serve any order for the same dish. Thrown or burnt food is one write-off, as now. Lev takes a thrown load to the bin; Mira, with no bin in the hall, throws it where she stands. Throwing away a plated dish leaves a dirty plate in the hands.
8. Heat, ready windows, burning, quality, mastery, stamina, breakdowns and prices stay. Hand work of chop, mix, assemble and plate takes 4.5 s alone and about 2.3 s with good strokes (T62 tune, previously 5 / 2.5).

### Full chains

The times in this table and the paper run are the original 6 / 3 s estimates, kept for comparison; current hand work is 4.5 / 2.3 s.

Each arrow is one tap. Every hot dish ends with: take it off the burner → counter → pass.

| Dish (from day) | Chain | Taps | Work and heat, s: by hand / alone | Price / cost ₴ |
|---|---|---:|---:|---:|
| **Чай** (1) | Tea corner: fill the kettle, put in tea → burner, 8 s → take the kettle off → counter: pour into a cup, kettle goes back to its place beside → pass | 5 | 12 / 15 | 30 / 6 |
| **Яєчня** (1) | «Продукти»: eggs, butter → burner: butter in the pan, eggs on it, 12 s → take off → counter: onto a clean plate → pass | 5 | 16 / 19 | 70 / 24 |
| **Тост із сиром** (1) | «Продукти»: bread, **butter**, cheese → counter: butter two slices, lay cheese, close → burner: fry 10 s → take off → counter: cut in half, plate → pass | 6 | 18 / 24 | 55 / 24 (was 18) |
| **Овочевий салат** (2) | «Продукти»: tomato, cucumber, oil → board: cut → counter: oil, plate → pass | 4 | 8 / 14 | 75 / 26 |
| **Паста з томатами** (3) | «Продукти»: pasta, oil, tomato → board: cut tomato → burner: pot, 20 s → take off → counter: toss, plate → pass | 6 | 28 / 34 | 100 / 35 |
| **Домашній суп** (4) | «Продукти»: potato, water, carrot, broth → board: cut → burner: pot, 30 s → take off → counter: ladle into a deep plate (counts as a plate) → pass | 6 | 38 / 44 | 85 / 29 |
| **Гарячий бутерброд** (5) | «Продукти»: bread, cheese, tomato → board: cut tomato → counter: lay on open bread → burner, 12 s → take off → counter: plate → pass | 7 | 23 / 32 | 85 / 30 |
| **Млинці** (book) | «Продукти»: flour, eggs, milk, butter → counter: whisk → burner, 14 s → take off → counter: stack, plate → pass | 6 | 22 / 28 | 95 / 32 |
| **Салат капрезе** (book) | «Продукти»: mozzarella, tomato, basil, oil → board: slice → counter: lay in turns, basil, oil → pass | 4 | 8 / 14 | 100 / 31 |
| **Брускета** (book) | «Продукти»: bread, tomato, basil, oil → board: cut tomato and basil → counter: spread on bread → burner, 10 s → take off → counter: plate → pass | 7 | 21 / 30 | 95 / 26 |
| **Паста з грибами** (book) | «Продукти»: pasta, mushrooms, cream → board: cut mushrooms → burner: pot, 22 s → take off → counter: toss, plate → pass | 6 | 30 / 36 | 140 / 34 |
| **Піца Маргарита** (book) | «Продукти»: flour, mozzarella, tomato, basil → counter: dough, tomato, cheese → burner: covered pan, 20 s → take off → counter: slice, plate → pass | 6 | 28 / 34 | 130 / 30 |

Times count 1 s for each source, 3 s or 6 s for each hand job and the heating. Walking adds 5–8 s to an order, from the pass back to the pass (0.3 s a cell): eggs and salads 4.8, pasta and soup 5.4, tea 6.0, toast, pancakes and pizza 7.2, hot sandwich and bruschetta 7.8. Lev is free while a pan heats.

- Owner's question «а що ще треба, сам хліб смажиться і все?»: a toast needs butter and cheese and is put together before the pan.
- Butter joins the emergency supplies (`stock.ts EMERGENCY_INGREDIENTS`), or a penniless morning cannot make a toast.
- Water for pasta and pizza is tap water in the picture only: no new cost.
- **Kettles**: one per burner; the second comes with the second burner. The free ones are seen in the tea corner. A kettle that is lifted or set aside is busy: «Чайник зайнятий».
- **Prepared portions**: tap the containers on the shelf to take one; it starts after the board step. Limits, expiry and tips stay.
- **Lab dishes** use the chain of their base recipe.
- **Staff** follow the same steps, sources and hands. No worker has an invisible supply.

Is it too much tapping? Today's egg order costs 4 kitchen taps, the new one 5. The paper run below counts 9 commands a minute for both heroes at 8 guests, 10–11 at 12 and 15–17 at 20, with 13, 20 and up to 28 in the busiest minute. T58 measured 8.5 at 8 guests and 10–11 at 12–16 with bots (GDD §15 «human pace»), T62 checks it by play; the first thing to loosen is hand work, not the chain.

### Starting numbers and the paper run

The original paper-run inputs (TUNE): take **1 s** per source, hand work of chop, mix, assemble and plate **6 s alone / 3 s** with good strokes, washing **6 / 2 s** a piece, stacking **1 s** a trip, clearing 5 / 2 s, walking 0.3 s a cell. Patience, heating and ready windows stay as they are.

A simplified model of the old and the new chains and ware on this layout: average of 200 seeds, one player giving one command at a time to both heroes. "Alone" leaves the work passive and answers after 0.5 or 2 s, "strokes" works by hand and answers after 1 s. It knows no breakdowns, wrong taps or stop list; it is neither the game nor a playtest.

| Day | Lost, old → new: alone 0.5 s / alone 2 s / strokes | Order to plate at 2 s, median and slowest tenth, s | Patience used by the slowest tenth, at 2 s |
|---|---|---|---:|
| 8 guests, Day 1 | 0 / 0 / 0 | 26, 34 → 30, 39 | 26 → 28% |
| 12 guests, 2 tables | 0 / 0 / 0 | 27, 36 → 31, 42 | 45 → 54% |
| 20 guests, 2 tables, 1 burner | 1.6 → 3.1 / 2.8 → 4.4 / 0.2 → 1.0 | 33, 50 → 38, 56 | 84 → 87% |
| 20 guests, 4 tables, 2 burners, Taras | 0 → 0.1 / 0.2 → 0.6 / 0 → 0 | 35, 56 → 40, 63 | 65 → 74% |

- **Patience holds** at 8 and 12 guests. At 20 guests a family alone on two tables loses about 1.5 more; strokes, tables and a helper win that back, which is what they are for.
- **Heat windows hold, but 6 s is the ceiling for hand work.** If a pan gets ready just as Lev starts plating another dish, he plates 6 s, walks to the pass 1.2 s and to the stove 0.9 s: 8.1 s against the shortest window of 8 s, then 8 s more before it burns. At 7 s every such overlap costs doneness. Washing may be left after each piece (6.9 s to the stove), and an unplated load goes to the shelf.
- **If T58 has to loosen it:** hand work alone 5 s first (about 0.5 of the 1.5 guests come back), then patience +10% (about 0.4). A second burner alone brings back 0.3, a pickup of 2 s costs 0.3.

## 4. Ware

There are 6 plates and 2 cups. Each one is always in exactly one place: clean stack, under food, with a guest, on a table, in somebody's hands, rack, tub, drainer, dishwasher.

1. A guest who leaves the dish: it stays on the table. Mira taps the table, clears it (as now, 5 s / 2 s) and **carries the piece to the rack by herself**. Another dirty table tapped before she puts it down adds a stop, up to three pieces. Any other job waits until her hands are free.
2. A guest who returns the dish carries it to the rack on the way to the till.
3. The rack has a slot for all 8 pieces, so it can never be full and needs no extra rule. The pressure comes from running out of clean ware.
4. Lev taps the rack: he takes up to three pieces (cups first when no clean cup is left) and carries them to the sink himself. While a hired hand holds the sink he takes none (`target-reserved`); a load in hands can still go back. He washes them one by one, 6 s / 2 s each. Each washed piece stands on the drainer.
5. When the last is washed he **stacks them on the counter, 1 s, in the same job**. Only stacked pieces can be used. If he is called away, a tap on the sink goes on with washing and stacking. No drying time.
6. Dishwasher: the tub at the sink collects what the trips of up to three bring; the machine takes up to 6 pieces from it (8 with `double-rack`), 12 s as now. The clean load stays inside until somebody unloads and stacks it, 1 s.
   After his work budget runs out, Lev can still stack clean ware, including a finished batch, but cannot start washing.
7. Taras carries from tables to the rack and from the rack to the sink. Olia washes. Both use the same places and hands.
8. Closing leaves dirty and washed pieces where they are; the dish of a guest who is still seated stays on their table; pieces in hands go to the nearest rack or drainer. Food written off from hands, shelf and pass leaves its plate dirty on the rack.

## 5. People, taps, words, street

### Standing and walking

- **A standing cell belongs to one person.** It is reserved when they set out. If it is taken they use the next listed cell, or wait where they are and try again.
- **Nobody waits for somebody who walks.** Two people may cross; the scene draws each to their own right so that they pass side by side and their bodies share no floor: a body is 0.72 cells wide, a couple 0.86, and each moves half the sum of the two, eased by distance. Their pictures still overlap, one in front of the other, because from this camera only two cells between the lines would prevent it. This is deliberately not collision physics: it cannot deadlock.
- Routes go round people who stand, when there is a way. When a place becomes free or taken, routes are checked again.
- Somebody who has finished, or only waits for another place, steps aside when their place is needed; the longest waiting goes first.
- **Chairs are furniture.** The seat cell becomes the cell where the chair is drawn: table 1 (8,1), table 2 (8,4), table 3 (7,7), table 5 (7,9); the others already match. The side of the chair is written down so the seated art does not change. Nobody else may walk there; the guest takes one last step onto the chair.
- Mira serves table 2 from (7,5) or (8,6). Mira's start cell moves from (8,4) to (7,4). Cell (9,5) stays free as the way out from the till.
- **Till** (10,6): Mira behind it at (10,5). Payers at (9,6), (9,7), (8,7); only the first pays. A guest reserves a place before leaving the chair, and with a dish to return also the rack; until both are free they stay seated and show the coin there.
- **Entrance**: (10,3) is only walked through. Mira greets from (9,3). The line keeps its five cells and fills strictly in order, each newcomer coming up the aisle (9,3)–(9,0) once the one before stands; a guest whose way is blocked waits outside, and whoever only stands idle in it steps aside.

### Tap areas

1. Panels and buttons first.
2. The **silhouette** of the model, front-most visible first. `art/pack.py` makes a polygon of at most 12 points from the picture, without shadow, steam or empty margin.
3. A tap that misses takes the nearest silhouette within **8 CSS px**. This margin never enters another silhouette.
4. The active hero has no tap area, so he never blocks a station: a tap on him follows the same rules for what is behind him and does nothing if nothing is there. The other hero is chosen by silhouette or portrait. A tap on a guest means their table.

**T54 proof.** With every table occupied, both heroes and the HUD, the smallest winning square in a zone was 39 CSS px at 844×390 and 32 at 667×320. At 667×320 the board and counter had only 28 until the camera tried compact tickets before zooming out and the conversation panel narrowed with them.

| Overview below 28 px | Start | Larger hall | Terrace, with or without larger hall |
|---|---|---|---|
| 844×390 | None | Board, counter | Board, stove 1, counter, tea corner, pass |
| 667×320 | Board, stove 1, counter | Board, stove 1, counter, tea corner, pass | Board, stove 1, counter, tea corner, pass |

With the T60 kitchen floor and three tickets, the smallest square in a zone is 39 px at 844×390 and 32 at 667×320. The drainer itself wins at least 41 and 33 px respectively with Lev at (1,4). In the overview at 844×390 the counter is below 28 in every room, also the board and stove 1 with either expansion. At 667×320 all three, the tea corner and the pass are below 28 in every room; the cash desk is also below 28 with both expansions.

Decision: buttons, portraits and every row of the list «Місця й дії» are 44×44 always. In a zone view, places in the room get at least 36 px square at 844×390 and 30 at 667×320, measured with heroes, guests and panels on the final art. The overview aims at 28; where a place gets less, a tap there opens its zone and starts nothing. All of this is above the 24 px minimum of WCAG 2.2 (AA). «Місця й дії» is a plain list of places, actions and reasons for touch, keyboard and screen readers; it is the full-size way to do everything.

### Words

- When the active hero arrives at a place, its name appears above it, stays, and fades out: 2 s together, the last 0.4 s is the fade. Walking away ends it. No repeat while he stands there. Reduced motion: no fade.
- No permanent station names, action lines, ware signs, staff captions or leader lines, in the overview neither. No setting to bring them back.
- What stays: the small table number on the table, the bistro name fixed above the door, state pictures (wanted dish, coin, patience, ready, burning, broken). Counts of ware are seen as stacks. The till has one coin, over whoever pays next (and over a guest still waiting on their chair for a place there).
- A blocked tap says why in one short line.

### Outside

An old-town lane, our own picture in the game's materials, a little softer and quieter than the room:

- right of the building a cobbled lane; guests come up it and go away down it, crossing the hall's edge only through the door; it goes round the terrace (12–14, 3–7);
- below the kitchen a small herb garden; below the hall a lawn with a pear tree, which the larger hall later takes;
- behind the walls roofs of neighbours, a bakery chimney, trees; at the far edge a low stone wall, a stream and a footbridge;
- the building gets outer walls and ground under it, the name sign hangs from an arm on a post at the right end of the back wall, above everybody's heads (beside the door it crossed the lane and the guest at table 7). The door stands on the hall's open edge at y 4.5–5.5, below the entrance's own cell: higher up that edge, a door as tall as a guest crosses the line on screen.

**Always moving, barely noticed:** tree tops sway, smoke rises, water glints, laundry moves, a cloud shadow drifts over the street (never over the room), windows and lamps light up at 17:00. **Rare, one at a time, every 20–60 s at random:** a cat walks the wall and sits down, sparrows land and fly away, a cyclist or a neighbour with a basket passes, a shutter opens. Rain gives ripples, frost pale edges. Nothing moves under a tap area or a signal; pause stops everything, reduced motion holds a still picture. No seasons.

The scene shows a guest in the lane for the last 2–3 s before their arrival tick; the core does not change. A guest who is refused at the door turns and walks away; whoever is overdue waits behind the one before, not on top of them. With the terrace built the way comes in through a gate in its outer rail, and table 7, its chair and its guest, which stand in front of the way to the door on screen, thin out only while somebody passes behind them. Table 7's chair is on its right, so that who sits there is not in the doorway.

**Memory.** `budget.py` reports 93.72 of 96 MB, but 7.55 MB of that is the unpainted room picture that stays loaded beside the repainted one. Free it after painting: 9.8 MB for this release. Reserve 4 MB for the new kitchen art. The outside is one picture of 1400×800 world units at 1–1.25 px per unit (4.5–7 MB, about 150–250 KB to download) and one 512×512 sheet of moving parts (1 MB). Start at 1 px per unit; sharpen it only if the final budget allows. When a style is changed, drop the old surface before the source is loaded again. If it is still too much: guest looks in memory from 8 to 7, then 6.

## 6. Changes to the documents

Applied on 27.12.2026, except Built_Contracts: each slice rewrites the contracts it changes. Until then the code still works the old way.

| Place | Old | New |
|---|---|---|
| GDD §2 Lev, Mira | "fridge, cutting board, stove, counter, sink and the kitchen side of the pass"; "ware return" | adds dry shelf, drainer, tea corner, shelf and the kitchen side of the dirty rack; Mira has its hall side. The split itself does not change |
| GDD §4 Starting map | "Each station's sign names its action, and an idle tap explains the place" | no signs; the name shows for 2 s on arrival; an idle tap still explains |
| GDD §4 Tap targets | "large enough tap target" | tight to the model, sizes of section 5, list «Місця й дії» |
| GDD §5 operations | "Clear a table … Daughter, ware → sink"; chop 3/8, stir and assemble 3/7 | "ware → rack, carried by hand"; 3/6; new rows: take 1 s per source, stack 1 s |
| GDD §5 Parallelism | "Open question: one place to set a dish aside" | the shelf is part of the kitchen from day 1; delete `?shelf=1` |
| GDD §5 Dish chain | "reserved ingredients → preparation → …" | take → prepare → heat → take off → plate → pass; the recipe table gets the chains of section 3; toast has butter, 24 ₴ |
| GDD §5 heat table | tea "8" | unchanged; tea is made in a kettle, one per burner |
| GDD §6 Ware | "the ware goes to the sink and does not become clean automatically" | the guest carries it to the rack; Lev takes, washes and stacks it |
| GDD §6 Queue, paying | line of 5; no rule for the till | same line, filled in order; three places at the till, others wait seated |
| GDD §7 emergency menu | tea, water, bread, cheese | plus butter |
| GDD §12 L1, Touch | "44×44 CSS px where possible" | 44×44 for controls and list; 36/30 px squares for places in the room, about 28 in the overview |
| GDD §11 | the district is news and weather | plus the visible lane; no effect on the game |
| Playtest1 (a) 6 and (a) 7 | "Rejected: carrying each product"; signs with a second line | replaced by Playtest 2 |
| TR §3.3 Actors | "no collision physics, and actors may visibly pass through each other" | one person per standing cell; crossing only while walking, side by side; no collision physics |
| TR §3.3 Hit areas | "larger than small sprites; … active character …" | silhouettes from art data; the active hero is not a target |
| TR §3.4 Dishware | clean, in use, dirty | clean, promised (counted), in use, table, hands, rack, tub, drainer, dishwasher; the sum is 8 at every tick |
| TR §4.2 | — | raise `SCHEMA_VERSION` with each changed state; no migration |
| TR §5.2 Touch | "zoom the camera or open the area" | numbers of section 5 and the list |
| TR §8 Q06, Q07, Q10 | — | add: full chain, one person per cell, 8 pieces at every tick, last cup |
| RL line 13 | "No game rule, balance number or saved field changes. `SCHEMA_VERSION` stays." | does not hold for T54–T62 |
| RL Order | art … final pass, "no later stage while an earlier stage is open" | T54–T62, T63, rest of T48, T50. T51–T53 wait for the owner. |
| RL (a) Sprites | "Tap areas use 96×76 … plus 6 units" | silhouettes, 8 CSS px margin |
| RL (d) names | names "in the overview", «Назви станцій завжди» | arrival names only |
| RL (c) Playing | "on the side of the core cell, which stays" | the core seat is the cell with the drawn chair; the chair's side is stored, the 0.78-cell offset stays |
| RL (d) Accessibility | "Touch areas 44×44" | controls and list rows at least 44×44 CSS px; places in the room and overview taps follow section 5 |
| RL 5, RL 6 | "real hit areas of 44 px" | numbers of section 5 |
| RL budgets | — | the outside picture and its sheet, release of the room source |
| Built_Contracts | T07, T11–T14, T16, T23, T25, T26, T41, T44, T45 | each changed contract is rewritten in the slice that changes it, not in advance |

### Hand-off at 23:00–23:30 (one commit by the session that runs the loop)

1. `loop/run.sh --stop`; the runner has ended, the tree is clean. Write down N, the finished main turns from `loop/run.sh --split` (Claude + Codex − extra), as a number in all files below.
2. Copy this file to `docs/Playtest2.md`. TR §9: one row each for T54–T62. Record the completed part of T48 as a milestone. T54 depends on that milestone, then each ticket through T62 depends on the preceding ticket. The remaining T48 work depends on T62. Mark T49 as merged into T59. T50 depends on completion of T48 and T59, T51 on T50, T52 on T51, and T53 on all preceding work.
3. `loop/PROGRESS.md`, in this order, because the runner takes the first open slice in the file and the planner the first open ticket: T54–T62, then T48 (rest), T50, T51, T52, T53. Paste the slices of **T54 only**; planners take the others from `docs/Playtest2.md` §7. Remove the `?shelf=1` question from "Needs owner" and the old turn numbers. Owner decisions: add "2026-12-27, playtest 2: real steps from product to plate, ware is carried, one person per place, tap areas like the models, names for 2 s only, a living street outside; about 100 more turns".
4. `loop/PLAN.md`, "This release", first paragraph, replace by: "**Living bistro release.** It started at N finished main turns. T54–T62 take 100 turns, to N+100. T48, T50–T53 follow, to N+140; keep T53 open until then, and turn N+140 belongs to a planner, who runs the final verification and ticks T53 only if RL 1–9 pass. Slice the next 4–8 slices of `docs/Playtest2.md` §7 in their order; no `(free)` slice from another ticket." Keep the paragraph about the T51 review.
5. `loop/CONTROLLER.md`, the release paragraph: replace 262 and 362 by N and N+140, and add: "Run 100 main turns first. At N+100 report to the owner and wait for a yes before the other 40."
6. RL line 13, Order, and (d) names as in the table above, so that no agent refuses the work.

## 7. Ticket plan

Order: play first, then the room's art, then the street, then what was already planned. Movement and rules come before art because every picture depends on where things stand.

| Ticket | Turns | Ends when |
|---|---:|---|
| T54 Rules, grey layout, standing | 9 | nobody shares a cell in any room; phone framing proved before any render |
| T55 Ware is carried | 8 | 8 pieces counted at every tick, through closing and reload |
| T56 Tea, eggs and toast, step by step | 9 | all three played from source to pass, also the bad cases |
| T57 All other recipes, prep, books, lab | 8 | every recipe runs at both speeds |
| T58 Staff, breakdowns, closing, balance | 11 | solo and staffed bot shifts end with nothing stranded |
| T59 Touch, words and the calm shift screen (with T49) | 14 | whole day by taps, whole day by keyboard |
| T60 Kitchen art, food stages, hands, moving objects | 13 | every stage and every place seen once in the final art |
| T61 The lane outside | 11 | both expansions, weather, memory, pause |
| T62 Whole shifts and tuning | 4 | 8, 12 and 20 guests played |
| Planners and corrections | 13 | about one planner in 9 turns |
| **Together** | **100** | to N+100 |
| T48 rest 3, T50 12, T51 5, T52 9, T53 6, planners 5 | 40 | to N+140 |

The owner added T63 (six turns, GDD §4) after T62 and extended the loop to main turn 462 on 29.12. Stop after T50. The original counts above predate these decisions.

T48's three turns: guest sheets not finished tonight, then the whole cast looked at again in the final room with the art review beside it, then its fixes. What is not needed goes to corrections.

**A rule for every slice below:** the slice that changes a behaviour also updates the fixtures, bots, contracts and browser specs that depend on it (`tests/unit/simulation.ts`, `waiting.ts`, `recipes.test.ts`, `tests/e2e/service.spec.ts` and others cook and wash the old way). `npm run check` and the touched browser specs are green at its end; planners run the whole browser suite. The present signs and HUD stay until T59 replaces them.

If the owner wants one run of 100 for everything, see question 1.

### Slices to paste

- [ ] T54 Rules, grey layout, standing (`docs/Playtest2.md` §2, §5), 9 turns
  - [ ] [hard] Write the rules. Apply the table of `docs/Playtest2.md` §6 to GDD, TR §3–§5 and §8, RL and Playtest1, leaving Built_Contracts to the slices that change the code. Then time the new chains on paper against patience and heat windows for 8, 12 and 20 guests and write the TUNE numbers into §3. Done when: no document still asks for signs, 96×76 boxes, food from an empty burner or ware that jumps to the sink, and `npm run check` passes.
  - [ ] [worker] New kitchen places. `layout.ts` gets the dry shelf, drainer, tea corner, shelf and the rack at (5,4), second approaches at the pass and table 2, and Mira's start and entrance cells; `dish-return` goes. The counter shrinks to 1×1. The rack has separate kitchen and hall approaches with their own owners, like the pass; `HATCH_CELL`, routing, `validateLayout`, camera, session and snapshot change together, while returning a dish still works the old way until T55. Olia starts at (3,5). Draw missing models from existing ones or plain blocks until T60. Every station texts, content validation and both projects follow. Raise `SCHEMA_VERSION`. Done when: `validate:content` proves every approach reachable in all four room combinations and a screenshot at 844×390 and 667×320 shows the unbroken left wall.
  - [ ] [hard] Prove touch and framing before any render. In a harness scene with this layout, polygons from the present alphas and no signs, let `camera.ts` frame silhouettes instead of 96×76 boxes. Measure the largest square each place really wins, with HUD, guests and heroes, in all four room combinations. Done when: a browser test checks 36 px at 844×390 and 30 at 667×320 in zone views, also with Lev standing at each place, and lists the places under 28 px in the overview (T59 lets a tap there open the zone). If a zone view fails, move that place now and record it in Playtest2.
  - [ ] [hard] One person per standing cell. A saved reservation made when somebody sets out, for heroes, staff and guests; next listed cell or retry; routes round standing people, rechecked when a reservation changes; whoever is idle steps aside for the longest waiting. Walking people never block. Done when: a unit test with two heroes, four staff and a full hall runs 20 seeded shifts without two standing people in one cell, and two workers who need each other's places both get them.
  - [ ] [worker] Chairs are furniture. Seat cells become the chair cells with an explicit side, blocked for everybody else; the guest makes the last step onto the chair and the first one off it. Done when: the test of all eight tables finds the drawn chair inside its seat cell and a free floor cell beside it, no route crosses a chair, and the seated pictures at both phone sizes have not changed.
  - [ ] [worker] The till. Three places (9,6), (9,7), (8,7) in order, one payer at the front, others wait on their chairs with the coin; a place is reserved before standing up. The first payer leaves by (9,5) with all three places taken. Late payment, patience, closing and the electronic queue keep their rules. Done when: unit tests cover five payers at once, closing with a full till and a reload in between, and a browser test sees three separate figures and the till model free.
  - [ ] [worker] The door. The line fills strictly in order, a blocked guest waits outside, nobody stops in (10,3), Mira greets from (9,3), leaving guests do not walk through her. Couples keep one place and do not cover their neighbour. Done when: arrivals of six guests in six ticks, with two leaving, pass the standing test in all four rooms.
  - [ ] [worker] Passing side by side. The scene moves two people who cross a quarter of a cell apart, eased in and out, feet on the floor, mirrored hands kept. Only drawing, from positions the core already has. Done when: a browser test of two people on one line in both directions finds their body boxes apart, and a strip at game size was looked at with a couple.
  - [ ] [worker] A crowd to look at. Seeded scenes with a full line, full till, four staff and both heroes in the four rooms at all four RL sizes; fix what looks wrong. Done when: the scenes are part of `seeded-rooms.spec.ts` and the commit names the defects found.
- [ ] T55 Ware is carried (`docs/Playtest2.md` §4), 8 turns
  - [ ] [hard] Count every piece. One check adds up clean and dirty counts, `tableWares`, guests' ware, plated food and the dishwasher, and runs in every simulation. Then the first new place: the rack, with who puts there, who takes, snapshot validation and tests. Hands get a ware load (up to three pieces) beside `carrying`, never both. `SCHEMA_VERSION` rises. The later slices add tub and drainer the same way. Done when: seeded shifts count 6 plates and 2 cups at every tick, after every command and after save and restore.
  - [ ] [worker] Mira and the rack. A table tap clears and carries to the rack without a second tap; another dirty table before that adds a stop, up to three; other jobs wait for free hands. Kitchen side and hall side are used at the same time. Done when: unit tests cover one, three and four tables, a busy approach and closing on the way.
  - [ ] [worker] Guests return their dish to the rack on the way to the till, holding both reservations. A guest with a dish leaves the chair only when both are free. The first grandma's cup teaches it. In `guests.ts`, `movement.ts` and `snapshot.ts` keep the rack stop on reroutes and reload; release it on deposit. Done when: two returners and Mira contend for (6,4) through a reload and each deposits once. Extend `tests/e2e/ware-round.spec.ts` in the display slice.
  - [ ] [worker] Lev takes, washes and stacks. One tap on the rack sends Lev to collect up to three pieces, cups first when none is clean, carry them to the sink, wash them one by one onto the drainer and stack them. A tap on the sink resumes interrupted washing or stacking; with nothing to resume it says «Візьми посуд зі стійки». Strokes and F09 work as before. Done when: tests cover an interruption after each piece and the last cup.
  - [ ] [worker] The dishwasher under the drainer: load up to 6 (8 with `double-rack`) from the tub, 12 s, hold the clean load, unload and stack; breakdown and a batch over closing. An interrupted sink job is finished before a new pickup. Done when: `wares.test.ts` covers each case and no piece is lost.
  - [ ] [worker] Show it. Slots on the rack, tub in the hands, pieces on the drainer and stacks on the counter, from the art of `ware.webp`; the two ware signs go. Keep the rack clear of Mira and the pass. Done when: `tests/e2e/ware-round.spec.ts` follows the first grandma's cup in her hand, on the rack and only then in Lev's, and one plate from table to stack by its sprites. A grey picture at 667×320 tells clean from dirty.
  - [ ] [worker] Helper Taras and Olia use the same places and hands; Taras crosses between the zones, nobody else. Done when: the staff unit tests and one staffed browser shift pass with the count of 8.
  - [ ] [worker] Closing and morning: what is on tables, rack, drainer and in the machine stays there overnight, the night screen says how many pieces are dirty, the morning starts with them. Done when: a two-day test passes for a full rack and a running dishwasher.
- [ ] T56 Tea, eggs and toast, step by step (`docs/Playtest2.md` §3), 9 turns
  - [ ] [hard] Pickup beside the old way. The core command: first unstarted order for the tapped source, its reason if blocked, never skipping it; at the first touch the recipe leaves the stock and its ware is promised; cancelled before that it costs nothing. In the room: «Продукти» as one target with two models, both visited when needed, the order shown before he walks and changed by «Першим». The old starts still work. Done when: tests cover two waiting orders, a change on the way, the last egg taken by the cook, a guest leaving at each moment.
  - [ ] [worker] The shelf for everybody: any unplated load, half-made work moved off the counter, «Відкласти й зняти» at a ready pan with the walk to the shelf and back; `?shelf=1` and its test mode go. Done when: tests cover a full shelf, a pan that burns on the way and closing.
  - [ ] [worker] Tea corner and toast. Kettle filled there, busy until it is poured and back in its place, one per burner, «Чайник зайнятий»; butter in the toast recipe, basket, substitutes and `EMERGENCY_INGREDIENTS`. Done when: two teas on two burners, a third refused and a kettle on the shelf pass, and a penniless morning can sell six toasts.
  - [ ] [hard] The switch. `take` becomes the first step of every recipe, for Lev, cook, prep, containers, lab dishes, hints and bots in one slice; code that reads `steps[0] === 'chop'` or a prepared step index changes with it; empty burner, board and counter answer «Спершу візьми продукти». Heat stays one step with two actions, put on and take off. Raise `SCHEMA_VERSION`. Done when: every recipe and variant runs from source to guest in one unit test and `npm run check` is green.
  - [ ] [worker] The last cup. No clean ware, no pickup, with a reason and a hint to the sink; prepared portions promise at the containers. Done when: a test tries every way to hold a filled kettle without a cup, with the cook working too, and finds none.
  - [ ] [worker] One food, one picture: tray, cut, in the pan with its stage, on the shelf, plated, always at one place (with C4 and A3 of the review), a tray in the hands. Done when: a browser test follows eggs and tea by sprites through every step and finds exactly one at each tick it samples.
  - [ ] [worker] Bin and burnt food: burnt food stays in the pan until a tap, thrown food goes to the bin, a thrown plate stays dirty in the hands. One write-off. Done when: the ledger tests pass for raw, half-made, burnt and plated.
  - [ ] [worker] Next place: with a load in hands the possible places get a soft outline; the first ticket names the step («Візьми яйця · стіл 2») or the reason. Done when: a test compares the outline with `kitchenMove` for every state of the three dishes.
  - [ ] [worker] First day again: lessons, hints and comic captions teach tea corner, «Продукти», rack and stacking in the order the story needs them. Done when: a new `tests/e2e/first-day.spec.ts` plays day 1 by taps only, without harness commands.
  - [ ] [worker] Play day 1 with the three dishes at both phone sizes. Record every tap and wait in the handoff and name the three worst delays or wrong taps.
  - [ ] [worker] Fix those three problems and replay day 1. Done when: a bot that waits for a person's reaction time serves 8 guests and the handoff records the results at both sizes.

### Later tickets: scope for the planners

They slice 4–8 at a time from this list, in this order.

- [ ] T57 All other recipes, 8 turns
  - [ ] [worker] Salad, tomato pasta and soup in the room: what is carried, cut, in the pot, on the deep plate; words and hints for each step.
  - [ ] [worker] The same for hot sandwich and pancakes. For the sandwich, cut the tomato at the board, then lay it on the bread at the counter. For pancakes, whisk at the counter straight after pickup.
  - [ ] [worker] The same for caprese, bruschetta (its bread is topped before the pan), mushroom pasta and pizza.
  - [ ] [worker] Substitutes come from the shelf where they lie; costs, FIFO and expiry stay.
  - [ ] [worker] Prepared portions: containers on the shelf, preparing includes taking products, up to six; the prep chooser.
  - [ ] [worker] Lab variants and the family book follow the base chain; critic and regular still find their dish.
  - [ ] [worker] Night menu, basket and report count the new toast; recipe cards list the steps.
  - [ ] [worker] Days 2–7 with each day's new dish by bots alone and by hand; fix what blocks.
- [ ] T58 Staff, breakdowns, closing, balance, 11 turns
  - [ ] [hard] Cook Ostap: takes, cooks and plates physically, leaves Lev's order and place alone, own burner. When both burners hold pans Lev forgot he waits with food in his hands until Lev clears one: decide whether he lifts them or the player is told.
  - [ ] [worker] Olia prepares and washes; priorities of the player still hold.
  - [ ] [worker] Sofiia and Taras in the hall with carrying and reservations.
  - [ ] [worker] Queues of two jobs (F09, D11) with loads in hands; stamina and breaks.
  - [ ] [worker] Breakdowns with a load on the burner, at the sink, in the machine; repairs and fittings.
  - [ ] [worker] Closing and early close: every load, plate, guest at the till; day report reasons.
  - [ ] [hard] Bots play the new chains with human delays; `simulation.ts`, `waiting.ts` and all long runs.
  - [ ] [worker] Balance for days 1–7: served share, waits and money near the old results; change work times before prices.
  - [ ] [worker] Balance for late days with staff, larger hall and terrace; upkeep and wages. Payback swings by weeks with any stock or price change: judge it over several seeds.
  - [ ] [worker] Skills and fittings that speed a step: their numbers and texts after the new times.
  - [ ] [worker] Stress: 20 guests, four staff, save and restore at random ticks, nothing stuck for more than 3 s without a reason. The random commands include `PREP`, `QUEUE_TASK` and `SHELVE_AND_TAKE` on a save with containers, F09 and both burners; that is how the review of T56 found a save that did not load.
- [ ] T59 Touch, words and the calm shift screen, 14 turns, takes in T49
  - [ ] [hard] Camera framing by silhouettes; `hitBox` goes; in the overview a place under 28 px opens its zone. (The hit rule of §5 and the frames have followed the silhouettes since T56; they are traced from the pictures' alpha, so `art/pack.py` polygons are needed only if that proves slow.)
  - [ ] [worker] Check real taps on the active hero, guests and floor. Test an overlap at both zooms and verify both product models and both sink models lead to their shared action, as in the touch sweep.
  - [ ] [worker] Arrival names for 2 s. Remove `addSigns`, `signSpots` and leader lines. Keep table numbers clear of «Огляд» and staff clear of labels. At 844×390 in the four seeded crowds, check table 5, Mira at the rack and the line. Place departure notices clear of faces and patience bars, including «Черга повна» in the mixed overview. At 844×390 a guest's order picture and patience bar cover Mira's face and tub at the pass and at (7,4).
  - [ ] [worker] A4: outline only on the chosen place and the possible next places, no yellow rectangles; now shelf and counter, and pass and rack, are framed as one overlapping pair. Check the mixed hall at 844×390 where the frames of tables 4–6 overlap and the board is inside the stove frame.
  - [ ] [hard] The shift screen of RL (d): corners, tickets, portraits, one urgent signal.
  - [ ] [worker] Tickets with dish picture, table, patience, next step; details on tap.
  - [ ] [worker] Pause menu takes what leaves the screen; compact mode at 667×320 and with large text.
  - [ ] [worker] «Місця й дії»: list with action and reason, by touch, keyboard and screen reader.
  - [ ] [worker] Hints and blocked taps: one line, one at a time, pointing at the model. At 667×320 a card beside a ticket shows two lines and scrolls. While Mira is active, the card for «Продукти» points at a place half off the screen: point at Lev's portrait first. «Викинути» is offered during a pickup, where it is always refused.
  - [ ] [worker] Table numbers and the shown state pictures. Keep the pan, pass and order tags readable when both burners and all three pass slots are full. Check the seeded kitchen and terrace at 844×390 with the story open. During pickup the fridge tag hides Lev’s tray and the tea tag covers the corner. Keep both clear of the load and progress bar. With both burners busy, the heat badges cover «Дошка», and at the pass the selected dish covers Mira’s head.
  - [ ] [worker] The other hero's needs on the portrait after the new steps; with ware in her hands Mira's must not say «Готова».
  - [ ] [worker] A day by taps alone and a day by keyboard, both sizes, both text sizes.
  - [ ] [worker] RL 5 and RL 6 with the new numbers, safe edges included.
  - [ ] [worker] Old browser tests that tap boxes or read signs: move them to places and state.
- [ ] T60 Kitchen art, food stages, hands, moving objects, 13 turns
  - [ ] [hard] Free the room's source after painting; `budget.py` counts it, the new sheets and the street.
  - [ ] [hard] Dry shelf, drainer, tea corner and shelf in the style of the fridge and stove; judged at game size.
  - [ ] [worker] Sink, dishwasher and rack (A15), one worktop line along the wall. The bought dishwasher stands in front of the drainer now, not under it, and shows nothing of its batch: make empty, running and clean but unstacked look different.
  - [ ] [worker] Pans, pots and kettles at the burner, on it and in hands. Separate the two kettles at the tea corner and keep the clean stacks clear of them at 844×390.
  - [ ] [hard] Food stages for tea, eggs, toast: tray, prepared, in the pan, ready, burnt, plated.
  - [ ] [worker] The same for the four dishes of days 2–5. Check the hot sandwich at the counter, where the clean stack hides the bread, and the soup bowl beside the plates.
  - [ ] [worker] The same for the five book dishes; variants share them. Make the pizza lid legible at 844×390.
  - [ ] [worker] Hero and cook clips: take, carry a tray, pour, carry a tub, stack; shared frames where possible.
  - [ ] [worker] Staff and guests with ware in hands.
  - [ ] [worker] Smaller food on the pass (A10), slots, whole shadows, fuller floor (A7). In the ten-type hall at 844×390 check the couple on both sides: show the bench behind them and keep the dish, both faces and adjacent guests clear.
  - [ ] [worker] Flame, steam, sizzle, water, fridge door, at most 4 frames each (the entrance door is in T61).
  - [ ] [worker] Contact sheets in colour and grey, winning tap squares again with final art.
  - [ ] [worker] The whole cast in 30 days of clips, stress scene, 20 scene changes and frame times (RL 4).
- [ ] T61 The lane outside, 11 turns
  - [ ] [hard] One composition in Blender for the starting room, lane, garden, roofs and stream; compared with `style-target.jpg`; the best of three.
  - [ ] [worker] The picture in the scene: own file, loads after the room, plain ground colour until then, never blocks the start, offline too.
  - [ ] [worker] Outer walls, plinth and ground under the building; entrance tall enough for guests (A6), name fixed above it (A12).
  - [ ] [worker] Versions for larger hall and terrace as patches over the same picture.
  - [ ] [hard] Quiet movement: tree tops, smoke, water, laundry, cloud shadow.
  - [ ] [worker] Rare visitors: cat, sparrows, cyclist, neighbour, shutter; one at a time, from the scene's own random numbers.
  - [ ] [worker] Morning, noon, evening light; rain and frost.
  - [ ] [worker] Guests come up and go down the lane, also those refused at the door.
  - [ ] [worker] Pause, reduced motion, low graphics setting, nothing under taps or signals.
  - [ ] [worker] Peak memory with the largest room, a style change and offline reload; art and start limits.
  - [ ] [worker] Look at all rooms, weathers and sizes for ten minutes each; remove what annoys.
- [ ] T62 Whole shifts and tuning, 4 turns
  - [ ] [hard] Play days 1–3 at 844×390 as a person would; count taps, waits and wrong taps.
  - [ ] [worker] The same for a 12-guest day alone and a 20-guest day with staff.
  - [ ] [worker] Tune take, hand work, patience and arrival times from these notes; run the long bots.
  - [ ] [hard] Three questions answered with pictures: where does the tea come from; is the board hit at the first try beside the pan; is everybody and every plate somewhere believable after a minute away.

- [ ] T63 Free camera, 6 turns (GDD §4, TR §3.3)
  - Keep the room in view while panning. Zoom around the fingers or mouse, preserve the tap rules and return to the zone on a portrait or reset. Test real touch sequences on both engines.

- [ ] T48 Remaining room corrections (RL (c), 4)
  - [ ] [worker] Fit the name and full menu around the doorway in src/scene/BistroScene.ts. In decor.spec.ts the 24-letter sign covers the first prices and a full board hides the door and table 7. Keep every price and strikeout visible, including the auto-stop display. Done when decor.spec.ts checks separation in both halls at 667×320 and 844×390, with and without the terrace, and the full board stays on the building.
  - [ ] [worker] Keep the till guest, table 2 and Mira readable together in src/scene/BistroScene.ts. In figures.spec.ts the payer stands over the number and the dish and patience tags hide Mira. Check the real approach and departure as well as the seeded queue. Done when figures and room-signals prove the marks clear faces and numbers in the two halls, without changing seats or routes, and the 844×390 pictures show who pays.

- [ ] T50 Remaining screens (RL (d), 6)
  - [ ] [worker] Finish the night and daytime rail, hints and cards in src/ui/{NightScreen,StockTab,ShopTab,BuildTab,StaffTab,ShiftTab}.tsx and their styles. Show the stock hint on the closed card, then the action. Keep keyboard focus after buying, selling, changing a price or following a skill. Done when skills, shop, bistro-view and late-game prove the guided route and all ten sections at both text sizes, including the folded bulletin and the fullscreen note.
  - [ ] [worker] Finish the heroes, guest book and family lab in src/ui/{SkillTab,BookTab,LabTab}.tsx and their styles. Keep long names, requirements and details legible at minimum zoom with large text. Preserve the read-only daytime routes. Done when skills, marks, lab and late-game cover search, learning, refund, both paths to a joint skill, guest facts and naming a dish at 667×320 and 844×390.
  - [ ] [worker] Give src/ui/{DayReport,HistoryReport,RunResult}.tsx and their styles the paper report in RL (d). Start with result, guests, rating and one piece of advice. Put the tables under «Докладніше» and retain every figure, the critic, history, week and links to night actions. Done when day, history, skills, shop and late-game exercise the summary, details, reload and advice at both text sizes.
  - [ ] [worker] Apply the shared parts to the title, copies and save errors in src/ui/{StartButtons,SaveError,UpdateNote}.tsx and their styles. Keep the date, recovery choices, confirmation and offline progress reachable with safe edges. Done when copy, save-errors and offline cover the real flows and the title fits at both text sizes.
  - [ ] [worker] Bring pause, graphics settings, comics, explanation cards and rotation into the same design in src/ui/{PauseOverlay,Comic,RotateHint,FullscreenNote}.tsx and their styles. Keep the picture and words together, return focus after replay and preserve the pause through rotation. Done when pause, comic, explanation, fullscreen and viewport cover both text sizes, including the smallest landscape and a portrait round trip.
  - [ ] [worker] Complete RL 6 across the finished screens. Extend tests/e2e/late-game.spec.ts and the existing screen journeys to check contrast, labels, Ukrainian text, tap areas, clipping, keyboard order and focus return at all four sizes and both text scales. Include opened cards, errors, hints and safe edges. Fix failures in src/ui and src/styles. Done when the checks pass in Chromium and WebKit and the 844×390 pictures show the main actions and every section.

## 8. Risks

- **Too many taps.** Each order costs one tap more, washing one tap per three pieces. Measured in T58 and T62.
- **667×320.** Lev at the counter (1,4) covers the drainer on screen. T60 must check the new outlines with Lev there again.
- **Texture memory.** About 4 MB for all new kitchen pictures. T60 starts with the budget.
- **Tests.** Most unit bots and many browser specs cook or tap the old way. Each slice updates the ones it breaks; this cost is why the plan is 100 turns and not 40.
- The tap squares were measured on today's model outlines with stand-ins for the new places, without heroes in front.

## 9. Questions for the owner, with defaults

1. **Length.** Default: this plan runs 100 turns now, then about 40 more for screens, sound and the final pass (N+140). Cheaper version (Sol's first proposal): everything in one run of 100, with 40 turns for this design; then recipes after day 5, staff and the street get less care.
2. **Products.** One tap collects the whole recipe (default), or a tap for every product?
3. **Stacking washed ware.** Part of the washing job, seen but without an extra tap (default), or its own tap?
4. **Tea on a burner.** Yes, a kettle on the stove (default). An electric kettle that keeps the burner free could be a later purchase.
5. **Names of places.** Only 2 s on arrival, no setting to keep them (default).
6. **Street.** Old-town lane with garden and stream (default). Another place you would rather look at?

## 10. The discussion

- **Round 1.** Sol designed alone from the owner's comments. Same as Opus: one pickup, shared rack, real queue at the till, silhouettes, 2 s names, permanent shelf. Different: sink and plating on the partition, tables moved, full traffic control, a rack for four pieces, drying time, a close-up mode for taps, a sparse yard with a sparrow, seasons, 40 turns.
- **Round 2.** Opus answered with facts from the code. Sol accepted the left-wall kitchen, the tea corner, butter in toast, tables that stay, no traffic control, 8 slots, no drying, no close-up, the living lane and 100 turns. Opus accepted from Sol: promise the cup before taking, second approaches at the pass, strict filling of the line, stepping aside, butter in the emergency stock, automatic carrying by Mira, moving half-made work, water costs unchanged, memory peak at a style change. Sol: `VERDICT: APPROVE`.
- **Round 3.** Sol reviewed this file and the question about the running loop: `VERDICT: APPROVE` with corrections, all applied: stop the runner now instead of after the next commit, runner order in PROGRESS, no automatic start of the last 40 turns, counter 1×1, rack with two owners, Olia's start cell, tap areas measured with people and HUD, the overview opens a zone, the order of the T56 slices, dishwasher load, a test rule for every slice. One detail was settled differently: Sol took soup water at the tea corner as a third stop; it now stands on the dry shelf, so soup is one short pickup.
- **Round 4.** Sol read the final text again: five corrections (tap on the rack or the sink, ticket dependencies, two more RL edits, one missing T56 slice, pancakes), all applied word for word.
