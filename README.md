# The Cabin

A single-player homesteading game set near a fictional river town in the Illinois Country around 1750. The homestead is a 3D scene with a free camera, which opens looking north over the clearing with the river at your back.

## Controls

| Input                                  | Action                                                           |
| -------------------------------------- | ---------------------------------------------------------------- |
| Arrow keys                             | Walk the settler one tile                                        |
| **W A S D**                            | Pan the camera                                                   |
| **Q**, **E**                           | Turn the camera                                                  |
| **R**, **F**                           | Tilt the camera (in the build menu, **R** turns a cabin instead) |
| Mouse wheel, + and − buttons or keys   | Zoom, the wheel toward the pointer                               |
| Left-drag                              | Pan                                                              |
| Right- or middle-drag                  | Turn and tilt                                                    |
| **Home**, **0** or the ⌖ button        | Reset the camera                                                 |
| Click                                  | Select the tile, or the tree or settler under the pointer        |
| Right-click                            | Walk there, and do the tile's job when it offers only one        |
| Tab to a coordinate button, then Enter | Select that tile from the keyboard                               |
| **Esc**                                | Leave the build menu                                             |

Pointing at a tile outlines it and shows the walk time beside the pointer. Right-click a tile to walk there. If the tile offers exactly one job you can do now, such as felling a tree, working rock or picking up a stone pile, the settler does it on arrival. Setting down the load and the camp jobs (pitching or striking the tent and building its campfire) do not count. A felled tree waits for a choice because it can be limbed and bucked an hour at a time or to the finish, and a log pile waits because it can be picked up or split. The coordinate buttons stay available to the keyboard and screen readers, and the scene rings the focused tile. The roof and walls open into a cutaway while the settler is inside a cabin. The clock in the top bar shows the scenario's date, the time of day, such as 2:40 pm, and the daylight left before sunset. A small sun beside it travels from sunrise to sunset. Dawn and dusk follow the date at the clearing's latitude, about 38.6° N: a June day has about 14 h 40 min of light and a December day about 9 h 20 min. Each committed action moves the clock on by its minutes, and each night watch by three hours. In the last two hours before sunset the scene's light turns amber, from an hour and a half before it dims towards night, and the clock warns when under an hour of daylight remains.

## Play

Install Node.js 24.13 or later with npm. On Windows, double-click `run.bat` to start the game in your default browser. Keep the launcher window open while playing. Close it to stop the game.

You can also start the game from the repository root in PowerShell:

```powershell
npm.cmd run play
```

Open the local address printed by the launcher in a desktop browser. The first screen shows **Making camp**, a homestead map and a 1 November day of about 10 h 20 min of daylight, from 6:50 am to sunset at 5:09 pm. Choose **First winter** in the scenario links to start the campaign. The command installs locked dependencies and starts the local game. Use Ctrl+C to stop.

The game uses port 43187 and Playwright uses 43188. Set `CABIN_PORT` or `CABIN_TEST_PORT` before launching to choose a different port. Browser saves belong to the address where you played. To resume a save from the previous default, set `$env:CABIN_PORT = "5173"` and launch the game in the same browser profile.

The clearing fills the window below a slim top bar that shows the scenario, its objective and the daylight clock. Field Notes, the cabin guide, the build menu and the scenario panel float over the east edge of the map, and **Hide panels** folds them away. The camera centres its picture on the uncovered part of the map; pan to bring the eastern tiles out from under the panels. The settler's pack, the map key and the movement hints sit in the lower left corner, and status messages appear briefly at the top of the map. The window needs no scrolling at 1280 × 720 or larger. Windows narrower than 820 px stack the panels below the map.

### The scene

The clearing is drawn with WebGL, so the game needs a browser with WebGL 2. The forest around the clearing grows to full height, about 15–20 m, from younger trees at its edge, while the clearing's own pines stay small enough to work among. The river south of the clearing flows: ripples drift downstream, the surface reflects the sky and catches the sun, the pebble bed shows through the shallows, and the water darkens through the evening, runs grey in autumn rain and the cold spell, and ices over in winter. In the Build menu the chosen building follows the pointer as a translucent model, green where it fits and red over a blocked site, with the reason beside the pointer; **R** or the Rotate button turns a cabin instead of tilting the camera. Blueprints, tiles still to clear, delivered material piles and each unfinished site's progress label show in the scene, and a stage just built rises from its base. The site names, the river label and the column and row references stay on their spots as the camera moves. Zoomed in, the ground shows grass and packed earth at the scale of a tile of about 2 m, with paths wearing in where the settler walks, bare earth around a cabin and soft shadows under trees, rocks and buildings. Grass tufts and small stones give way to buildings and worn paths. The cabin is built of notched round logs with daubed joints, a shingled roof, a plank door and a paned window; rocks, stumps, log and stone piles, garden beds and outbuildings carry the same detail. The settler strides when walking, swings an axe when felling or splitting, bends to lift or set down, holds a load in both arms, and drags a log behind them with its far end on the ground. Machines without a GPU (software WebGL) get a lighter forest, ground and fewer tufts. In the first winter campaign the scene follows the calendar: fresh green with flowers in spring, golden grass in summer, turning leaves and fallen leaves in autumn with rain on the rain day, snow on the ground, roofs and pines in winter with a colder blue light during the cold spell, and patchy wet snow at the thaw. At nightfall the scene darkens under a cold moon and stars.

To see the finished cabin immediately, choose **Market day**. Select K4 and choose **Walk here** to look inside. The roof lifts away and the walls drop, exposing the bench, stone hearth and walking space. Press the up arrow to step outside onto K3 and see the full roof again.

Click the tree at D4, or Tab to the D4 button and press Enter, and choose **Walk here**, then **Fell tree**. Felling takes 35 minutes and leaves the felled tree lying beside its stump, where it blocks a building footprint. Choose **Limb and buck · 2 logs · Finish** to spend 90 minutes cutting it into two logs, or **Work 1 h** to do it in parts. Like a cabin stage, the work done stays with the felled tree through nightfall, rest and saving, and Field Notes show the hours worked. The stump and two logs remain. **Clear stump with spade** digs out the stump and cuts its roots in five hours of resumable work, so it can be spread over several days and survives saving. A cabin or outbuilding may stand beside a stump but not on it. Pick up a log, walk one tile east with the right arrow, and set down the load. You should see one log on E4 and one still on D4. A log is a 5–6 m stem section, so it fills the pack on its own and the settler drags it at three minutes a tile. Other loads go two to a pack at two minutes a step, and an empty step costs one minute. Point at any tile to outline it on the ground. A label beside the pointer gives the walk time at the current pace, such as "3 min walk" while dragging a log. Right-click E5 to walk to the raw rock and work it with the pickaxe in one go, then right-click E5 again to pick up the stone. The preview and right-click walks are off while a haul or clearing order runs, in the build menu and at night. Time advances only on committed actions.

At E5 and F3, walk to the raw rock and choose **Work rock with pickaxe**. E5 yields two pieces of building stone in six minutes. F3 yields four in twelve. Pick up the worked stone or use **Repeat haul** to deliver it. Clearing orders include this labour automatically. Existing saved stone is ready to use.

Beyond the clearing's own 21 trees, a woodlot of 16 younger trees stands along the forest edge: C1, F1, G1, I1–L1 and N1 on the north edge, B2 and O2 in its corners, A3, A5 and A6 on the west edge and P2, P4 and P5 on the east edge. Every edge tile but the road at P6 starts wooded. Woodlot trees are felled, cleared and hauled like any other: right-click K1 to walk there and fell the tree, pick up a log and drag it home to K4 at three minutes a tile. A felled woodlot tree leaves a stump at the edge, and the tall forest behind it stays.

On the stream bank, a gravel bar at L7–O7 holds four loose stones a tile, sixteen in all, which with the six from the rock at E5 and F3 makes 22 stone. Choose **Gather river stone** to pick one fit to build with in 40 minutes. It lands on the tile for pickup, and each bar tile runs out after its fourth stone. Field Notes show the stone left on a bar tile, and the cabin guide sends you to the gravel bar once the rock is worked out. A bar tile with stone left blocks building, and the placement preview names it "Gravel bar"; once its stone is gathered and picked up it is open ground again. **Reserve and clear** over the bar gathers its stone like quarried rock and stores it with the rest. The tent cannot be pitched on a bar tile with stone left either. Saves keep felled woodlot trees and the gravel left. Saves made before the woodlot get the woodlot and gravel bar untouched wherever their ground is still open. Saves made before the bar blocked building may hold a cabin over it: one with work begun stands on the bar, and the stone under it is moved to a pile on the nearest open tile, while a blueprint not yet begun keeps its stone for **Clear site** to gather.

Making camp has no build menu. In First harvest or First winter, open **Build menu** and move the pointer over the clearing. The pointer marks the middle of the cabin’s front row, where the door faces south, and the 3 × 2 outline stays on buildable land. The preview shows the finished building, tinted red where it cannot go, and a label beside the pointer names the first obstruction. Point at E5 to see it turn red over the tree and raw rock, then move to L5 and click the green outline to reserve the site at K4. Press **R** or choose **Rotate** to turn the cabin to a 2 × 3 footprint with its door facing east. The pointer then marks the middle of the east side, and deliveries go to the cabin’s south-west corner instead of its north-west corner. Saves keep each cabin’s orientation. **Esc** cancels placement. You can also choose a named site and use **Reserve footprint**.

While the build menu is open, a bar of building cards runs along the bottom of the map. Each card shows a picture of the finished building, its recipe and what your pack holds against it, for example "logs 1/4 · stone 0/2". Only the pack counts, not stock on the ground. First harvest offers the cabin, garden, well and pantry, and First winter also adds the covered woodpile. Choose a card to place that building, and choose it again or press **Esc** to stop placing. The build menu reopens on the building you chose last. A card that cannot start says why, for example the garden when less daylight remains than preparing the soil takes. The settler's pack card steps aside while the bar is open. A garden or outbuilding gets a one-tile preview. Clicking prepares the garden or reserves the outbuilding.

To automate clearing the wooded ground from daybreak, open **Build menu** and point the cabin door at E5, which puts the footprint at D4. The tree and raw rock block a plain reservation, so the menu offers **Reserve and clear** with the nearest open tile as storage, or your own storage area if you marked one with **Mark storage area**. Reserving costs no daylight. The blueprint shows hatched tiles still to clear, and the settler fells the tree, limbs and bucks it, spends five hours digging out its stump and drags the two logs to storage one at a time and carries the two stone in one load. Over the gravel bar it gathers the river stone one at a time and stores it the same way. Long work runs until dusk at most: the clearing then stops for the night, keeps the hours worked, and **Resume clearing** goes on the next day. When the next step, such as felling another tree, does not fit in the daylight left, the clearing pauses and says so. **Pause clearing** holds the current load and position. Choose **Resume clearing** to continue, or **Cancel clearing** to leave the materials where they are. The cabin card then offers **Clear site** to restart. When the site is clear the cabin card takes over: it walks you to the stored materials and back to the blueprint. You can also use **Repeat haul** from the storage tile. Moving the storage designation leaves previously stored materials on their original tile.

To prepare firewood, stand on gathered logs or carry them. Choose **Split 1 log** to spend 105 minutes sawing and splitting it into three pieces of firewood, enough for three ordinary winter nights. A double batch takes 210 minutes. Splitting is one job that must fit in the daylight left. The settler uses carried logs first and stacks the firewood on the ground. Select **Pick up firewood** to carry up to two pieces.

Work shows on the map. What an action makes and the daylight it costs rise briefly above the tile, for example "−35 min" after felling and "+2 logs" and "−90 min" after limbing and bucking. Moving or delivering a load shows only its time, and walking shows nothing. A felled pine tips over before it appears lying from its stump with a few branch stubs, and limbing, bucking and splitting throw wood chips. A lit hearth sends smoke from the chimney while you stand outside and, from dusk, lights the ground at the cabin door. Chopping, splitting, setting down a load and lighting the hearth each have a short sound. The **Sound on** toggle beside the daylight clock, shown in every scenario, mutes these sounds and the season cues together. With reduced motion turned on in the operating system, the gains and costs appear without rising, and the tree fall, chips and smoke are skipped. The night glow stays.

Construction shows on the map too. Logs and stone delivered to a cabin but not yet built in lie in piles in front of its doorway wall, and they shrink as each stage uses its share. Unfinished outbuildings show their delivered materials on the site. A small label over each reserved site gives the next stage's materials delivered against needed, such as “Stage 2/5 · 1/2 logs”, or “clear the site” while the footprint is still blocked. Once the stage's materials are in and the site is clear, the label counts the stage's hours done against hours needed, such as “Stage 2/5 · 0:04/0:12 h”. The cabin card shows the same count beside the stage number. Each new stage grows up from its base over about half a second. With reduced motion turned on, the new stage appears at once.

After you choose **Reserve footprint**, the cabin card guides you to each source, back to the footprint and through the work itself. Its five stages model a French post-on-sill dwelling in the Illinois Country.

1. **Set footings and sills**. Level the plot, bed the stone supports and lay the base timbers and rough floor. Deliver one stone and one log.
2. **Raise wall posts**. Hew the timbers and seat them upright in the sills. Tie their tops together and leave the door and window openings. Deliver two more logs.
3. **Frame and shingle roof**. Fit the rafters and cover them with overlapping split shingles. Deliver the fourth log.
4. **Daub joints and fit door**. Pack clay and grass into the gaps, finish the floor and hang the door. The game includes gathering local infill in this action.
5. **Build hearth and chimney**. Deliver the second stone and finish the fireplace and flue. You can now fuel the hearth and shelter overnight.

Each stage is long work that keeps its progress. Once a stage has its materials and a clear site, choose **Work 1 h** to put an hour into it, or **Finish** when less than an hour remains. Near dusk, **Work until dusk** spends the daylight left and leaves the rest of the stage for another day. Work never runs past dusk. The hours already worked stay with the cabin through nightfall, rest, and saving and resuming First harvest, Market day and First winter, and the stage completes when its hours are met. Field Notes for the cabin show the hours worked on an unfinished stage. Each load stands for a share of the real building materials. Under the quick recipe the five stages take 45 game minutes in all. Cahokia's courthouse began as a post-on-sill residence around 1740. The Martin-Boismenue House preserves the arrangement of upright timbers, sill and stone foundation. [Cahokia Courthouse](https://dnrhistoric.illinois.gov/experience/sites/site.cahokia-courthouse.html) · [Martin-Boismenue House](https://dnrhistoric.illinois.gov/experience/sites/southwest/martin-boismenue.html)

To ferry several loads at once, fell, limb and buck the tree at D4 and choose **Repeat haul**. **Pause haul** holds the settler and load in place, and **Resume haul** continues the route. When the haul finishes, the cabin card shows the next step.

### Work orders

Select an unfinished cabin on a cleared site and choose **Work on cabin until stage done** to put in each day's work on its next stage with one command. The settler walks to the cabin, fetches any of the stage's missing logs or stone that lie in the storage area, and works until only the walk back to shelter is left. In First harvest and First winter the settler then sleeps in the pitched tent or a finished cabin, using the scenario's normal rest, so rations, hearth and campfire fuel, rain and garden growth all apply, and walks back at dawn until the stage completes. **Work until done** does the same for limbing and bucking a felled tree or clearing a stump. **Pause work** holds the order, **Resume work** carries on, and **Cancel work** on a paused order drops it, keeping the hours worked. A save made during an order resumes with it paused at the same point.

An order stops and pauses with its reason in the status message, then resumes with **Resume work** once you have dealt with it:

| Stop               | When                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| Missing material   | The stage lacks logs or stone, and the storage area has none                                            |
| No shelter         | Dusk is near and neither a tent is pitched nor a cabin finished, with 45 minutes left to pitch the tent |
| Hunger and thirst  | First winter from 1 December, when tonight would miss a stored meal or drink, an hour before dark       |
| Cold night ahead   | First winter from 1 December, when the shelter would not stay warm tonight, an hour before dark         |
| Rain or cold spell | First winter, at dawn on the day of the rain or the cold spell                                          |
| Last day           | The scenario's last day, an hour before dark                                                            |
| Evening            | Making camp and Market day, which have no night to rest through, an hour before dark                    |

To try it, start First harvest, pitch the tent at G6 and fell the tree at D4. Then select D4 and choose **Work until done · Limb and buck · 2 logs**, and afterwards **Work until done · Clear stump with spade**. The stump takes five hours, so if you start it in the afternoon the settler works until dusk, walks to the tent, sleeps and finishes the stump the next morning.

### The tent

The settler starts every scenario with a canvas ridge tent in the pack. The tent is gear, not a material: it rides with the pack without using any of its room, and the pack line beside the map shows only materials. Field Notes on the settler's tile show "Tent · Packed" until it goes up. Stand on open ground (no tree, stump, rock, gravel bar stone, loose stone or logs, site, blueprint or storage area) and choose **Pitch tent** (45 min). The tent stands on that tile and blocks building there. On the tent's tile, **Build campfire** (15 min, no materials) lays a ring of stones in front of it. **Add firewood** feeds it from the pack or the split firewood on the tent's tile, and **Light campfire** sets it burning; it burns a piece a watch, as a hearth does, and glows after dusk. **Strike tent** (20 min) packs the tent again so it can be pitched elsewhere; the campfire is put out and its unburnt pieces are left on the ground. Market day also starts with the tent packed. The pitched tent and its campfire are saved with First harvest, Market day and First winter; saves from before the tent start with it in the pack.

At night the settler shelters in a finished cabin or the pitched tent. Each shelter keeps warmth differently, so a finished cabin with a lit hearth stays the warmest:

| Night in           | Spring, summer | Autumn       | Winter       |
| ------------------ | -------------- | ------------ | ------------ |
| Cabin, lit hearth  | +1 a watch     | +1 a watch   | +1, heated   |
| Cabin, cold hearth | −2 a watch     | −2 a watch   | −2, unheated |
| Tent, lit campfire | +1 a watch     | Holds warmth | −1, unheated |
| Tent, no fire      | Holds warmth   | −2 a watch   | −2, unheated |
| No shelter         | −2 a watch     | −2 a watch   | −2, unheated |

## Making camp

The first scenario is a one-day tutorial on 1 November 1750. A lone settler cannot raise a cabin in a day, so the night is spent in the tent: pitch it, fell and buck a tree, split firewood, build a campfire and keep it fed until dawn. Making camp has no build menu. The **Before nightfall** panel keeps a checklist, such as "Tent · Pitched · Campfire · Built · Firewood at camp · 2/4", counting the split firewood in your pack, on the tent's tile and in the campfire against the four the night's watches burn. The old One cold night address, and `?scenario=camp` or `?scenario=night`, open Making camp, and every other scenario's first link leads back to it.

1. From the repository root run `npm.cmd run play`, open http://127.0.0.1:43187 and check that the top bar shows **Making camp**, 1 November 1750 and 10h 19m of daylight, with no **Build menu** button.
2. Choose **Pitch tent** where the settler starts at G6, then **Build campfire**. Walk to D4, choose **Fell tree** and **Limb and buck · 2 logs · Finish**. Pick up a log, drag it to G6 and choose **Split 1 log** for three firewood beside the tent. Do the same with the second log. The checklist should read "Firewood at camp · 4/4" and the panel "Enough fuel for all four watches".
3. **Add firewood** twice, **Light campfire** and **Wait for nightfall** at G6. The 1 November night is autumn: a lit campfire only holds your warmth at 3/3. Add a piece before each of the next two watches and keep watch four times to reach **Dawn at the camp**.
4. For the retreat ending, split only one log, add one piece, light the campfire and wait for nightfall without feeding it again. The piece burns out in the first watch, each cold watch then costs two warmth, and the third watch ends in **Retreat to town**: "The campfire died down." Waiting for nightfall away from the tent, or without a campfire, ends the same way. **Start again at daybreak** restores the clearing, the packed tent and the daylight.

Specs that need the old quick cabin on this clearing open `?build=cabin`, a test path that adds the cabin to Making camp's build menu; there a finished cabin with a lit hearth reaches **Dawn at the cabin**.

## First harvest

From the repository root run `npm.cmd run play` with Node.js 24.13 or later, then open http://127.0.0.1:43187 and choose **First harvest**. The spring scenario lasts six working days. Resting spends the remaining daylight. Its days run from 1 to 6 May, and each morning brings about 13 h 40 min of daylight for travel and labour. Saves from builds with fixed six-hour days resume at the same share of the day, so a save made at midday reopens around midday.

First harvest is won with a well, a pantry and a harvest stored in it before frost; the settler camps and needs no cabin. A fresh run builds to the realistic recipe (see [Realistic building rules](#realistic-building-rules)): the well takes 4 stone and 33 h of digging, the pantry 6 logs and 22 h. The scenario panel tracks "Well · Unfinished · Pantry · Unfinished · Stored · 0 portions". Saves from before the switch resume with their quick rules, and a quick cabin they hold stays as it was.

Reserve a **Well** at H6, work the rock at F3 and deliver its four stone two at a time. Choose **Build well · Work 1 h**, then **Rest until tomorrow**. Work the rock and pick up the stone at E5 and choose **Save spring day**. Close the browser, reopen the same address in the same browser profile, and choose **Resume First harvest**. You should be at E5 on day two with two stone, and H6 should show "Work · 1:00/33:00 h". Rest through day six to see the frost ending, which lists the missing harvest, pantry and well. **Start a fresh spring** discards the saved run.

For a first harvest of turnips, open **Build menu**, select **Garden**, then **Prepare garden** at G6. Sow turnip seed, draw water on the stream bank at G7, walk back to G6, water the crop and rest. Save on day two and close the browser. Reopen it in the same profile and resume First harvest. The calendar should still show day two and the bed should show one of two watered days. Water and rest again, then harvest on day three to leave two edible portions on the garden tile.

To replace the stream trip, reserve a **Well** on H6. Work the rock at F3 to produce four stone. Deliver two, save, and close and reopen the browser. The blueprint should show two delivered and two outstanding. Fetch the remaining pair, deliver them and dig the well with **Work until dusk** over two and a half days; then draw water and carry it one tile to the garden.

Squash gives six portions after four watered days. For a late-sowing comparison, rest until day four, prepare two beds, and sow turnip in one and squash in the other. Water each bed daily. Turnips can be gathered on day six. The squash still needs two growing days when only one remains.

**Win scenario.** From a fresh spring:

1. Day 1: prepare the garden at G6, sow turnip, draw water at G7 and water it. Reserve the well at H6, deliver the four stone from F3 and choose **Build well · Work until dusk**.
2. Day 2: water the turnips from the stream again, save, reopen, and dig the well until dusk.
3. Day 3: harvest the turnips at G6 and choose **Build well · Finish**. Reserve the pantry at F6. Fell, limb and buck C6 and D4 and drag their four logs to F6. Rest.
4. Day 4: fell, limb and buck C4, deliver its two logs and choose **Build pantry · Work until dusk**.
5. Day 5: **Build pantry · Finish**, pick up the food at G6, walk to F6 and choose **Store harvest**. **Harvest secured** should say "Your well and pantry are ready. You stored 2 portions before frost."

The route ends with about 2 h 40 min of day five and all of day six to spare, about 16 h of the six days' 82 h of daylight, enough to pitch the tent and walk at a steadier pace. In a separate run, keep the food in your pack and rest through day six to see the empty-pantry retreat.

A repeat haul pauses when you leave the spring tab. Return and choose **Resume haul** to continue from the same position and load.

## Market day

From the repository root run `npm.cmd run play` with Node.js 24.13 or later. Open http://127.0.0.1:43187 and choose **Market day**. Walk to P6, follow the road to town and try buying turnip seed. Your one coin is short of the three-coin price. Save in town, close and reopen the browser in the same profile, then choose **Resume Market day**. The merchant still has both seeds. Walk home to P6. Each road trip uses 30 minutes empty or 60 with a load. Market day falls on 1 June 1751 and opens at 1:15 pm with six hours of daylight left before the 7:15 pm sunset, so each road trip is a real share of the afternoon. Six hours is about the least the empty-purse route below needs. Market day saves from older builds keep the minutes of daylight they had left, counted back from sunset, but resume no earlier than 1:15 pm: a save made at the start of the old four-hour day resumes at 3:15 pm with four hours left, one from the sunrise start saved in the afternoon resumes at the hour it was saved, and one saved before 1:15 pm resumes at the 1:15 pm start.

**Win with surplus food.** Start a fresh market day, walk to the pantry at F6 and withdraw one of its four portions. Carry it to P6 and walk to town. Sell the portion for two coins, buy one turnip seed for three, and walk home. Sow at G6 and wait until sundown. **Sowing secured** appears with all three marked portions still in the pantry. Taking and selling two portions produces a reserve shortage instead. Waiting without sowing explains the missed deadline.

**Win with a fur.** Follow the stream bank to I7 and collect a fur from the trapline. Save and reopen with the fur in your pack. Sell it in town for three coins, buy seed, walk home and sow at G6. Wait until sundown to win with all four pantry portions untouched.

**Win from an empty purse.** Choose **Start with an empty purse**. Walk to the tree at P7 beside the road. Fell, limb and buck it, split one log and pick up two of its three pieces of firewood. Carry them to P6 and walk to town, take the two-firewood order for three coins and deliver it at once. Buy one turnip seed and walk home. Sow at G6 with about 14 minutes to spare and wait until sundown. The order pays once and the pantry still holds four portions. Felling, bucking and splitting take almost four hours, so a settler who first walks to town to take the order, or fells a tree further from the road, runs out of daylight.

## First winter

From the repository root, run `npm.cmd run play` with Node.js 24.13 or later, open http://127.0.0.1:43187 and choose **First winter**.

**The calendar.** The campaign runs on real dates, from 11 October 1750 (day 1) to 21 December (day 72). It opens in autumn, and winter begins on 1 December (day 52). The autumn rain falls on 15 November (day 36), the cold spell comes on 19 December (day 70), and the thaw follows 21 December. Each day runs from that date's sunrise to sunset, from 11 h 8 min on 11 October to 9 h 18 min at the solstice. The calendar line shows the season, the day, and the days left until winter or the nights left until the thaw. The scene and the season sounds change on these dates. Winter lasts three weeks: its 21 nights need a real stockpile of food, water and firewood, but the winter does not turn into a long run of idle nights.

**The rules.** First winter builds every new building to the realistic recipe in [Realistic building rules](#realistic-building-rules): the cabin takes about 267 h of work, 40 logs and 20 stone, the pantry 22 h and 6 logs, and the covered woodpile 8 h 15 min and 3 logs. The settler lives in the tent while building. Before winter, nights have no ration or warmth rules. From 1 December each night uses one stored meal, one stored drink and one piece of firewood in a lit cabin hearth, or two pieces on the cold spell. In winter the tent loses warmth even beside a lit campfire. One missed ration or unheated night leaves time to recover. A second miss of the same kind in a row forces the retreat.

**Resting.** **Rest until tomorrow** gives up the rest of the day. **Rest a week** sleeps up to seven nights. It stops at dawn on a day that needs the settler: the first day of winter, the rain or the cold spell, or a garden bed that is ready to lift or has dried out. In winter it will not sleep through a night that would miss a ration or leave the settler cold. The status message names the problem instead. Building runs across days with [work orders](#work-orders).

**The garden and the merchant.** Early autumn turnips take 45 growing days, and a bed gives eight portions. One watering keeps a bed moist for seven days. A dry bed stops growing until it is watered, so each bed needs one watering a week. Gardens stop growing in winter, so sow by 16 October (day 6) to lift the crop before winter. Winter squash needs about 100 frost-free days, so the merchant sells no squash seed in autumn. The trapline at I7 holds one fur a day, and a fur sells for three coins. The merchant stocks four turnip seeds at three coins each and 24 food portions at two coins each, enough for the 21 winter nights. The road to town takes 30 minutes each way, or 60 minutes with a load.

**Sow autumn turnips.** On day 1, walk to I7 and collect a fur (15 min). The trapline then shows "Trapline checked today". Rest, collect a second fur, walk to P6 and take the road to town (60 min with the furs). Sell both furs for ten coins and buy three turnip seeds, leaving one coin. Walk home, prepare gardens at G6, H6 and I6 and sow turnip in each. Draw water at G7 and water the three beds. Choose **Rest a week**: the rest stops on day 9, when the beds have dried out at 7/45 growing days. Save, close the browser and reopen it in the same profile. **Resume First winter** brings back day 9, the beds and the one coin.

**Reach thaw on the harvest.** Water the three beds once a week. They ripen on day 47, 26 November. Lift each bed for eight portions and carry all 24 to a finished pantry. Through the autumn, build the cabin and the pantry with work orders. Store 21 drinks, split eight logs into 24 pieces of firewood, load 22 into the hearth and light it on 30 November. From inside the cabin choose **Rest a week**. The rest stops at dawn on 1 December, rests to 8 and then 15 December, and stops at dawn on 19 December for the cold spell, which burns two pieces. The last rest ends at **Spring thaw** with three meals to spare.

**Reach thaw on trade.** Finish a pantry first. Each day for 13 days, collect the day's fur, carry it to town and sell it, buy as many portions as the purse and a two-portion pack allow, carry them home and store them. The 13 furs and the opening four coins buy 21 portions, leaving one coin and three portions in the merchant's stock. Build the cabin, store 21 drinks and load 22 firewood as on the harvest route, then rest into winter in the cabin. You should reach **Spring thaw** without planting a crop.

**Buy food with a fur.** With a finished pantry, collect a fur at I7 and take the road at P6. Buy one turnip seed, then try to buy food with the remaining coin. The merchant refuses, and the offer still shows 24 portions. Sell the fur, buy two portions and take the 60-minute walk home. Store the food in the pantry. The pantry should hold two portions and your purse should be empty.

**Keep winter fuel dry.** Reserve a **Covered woodpile** at H6 (3 logs, 8 h 15 min), build it and store split firewood there. On 15 November the rain spoils one piece in every uncovered stack on the ground, while the covered pile keeps every piece. Withdraw pieces from the woodpile to carry to the hearth. The campaign panel compares all pantry stores with all covered woodpiles and lists firewood already in hearths separately.

**Run short in winter.** The day before winter, the panel warns about a missing first meal or drink. A night without a stored meal makes the settler hungry, and a night without a stored drink makes the settler thirsty. Store food and water in the pantry before the next night to recover. Leave the pantry without food, or without water, for two winter nights in a row to see the retreat from hunger or thirst. Leave the hearth empty for two nights in a row to see the retreat from the cold.

**Winter in the tent.** The tent cannot carry the settler through winter. From 1 December a night in the tent counts as unheated, even beside a lit campfire, which still burns its fuel. **Rest a week** refuses such a night and names the cold. Two such nights in a row force the cold retreat, as two nights in a cabin with a cold hearth do.

**Follow the seasons.** Rest a week at a time from 11 October. The meadow shows falling leaves through the autumn, darkens in the rain on 15 November, lies under snow from 1 December and turns blue in the cold spell on 19 December. At **Spring thaw**, meltwater replaces the snow. Each change has a short sound after your first interaction. Toggle **Sound on** beside the daylight clock to mute the cues and labour sounds. The forecast and the map still show each change.

**Older saves.** First winter saves from the calendar that began on 1 September resume on the same date, 40 days earlier in the count: day 76, 15 November, becomes day 36. A save from before 11 October resumes on day 1 with its share of the day's daylight. Saves from the earlier ten-day calendar load onto the September calendar first. Its six days before winter spread over the autumn a fortnight apart: old day N becomes 1 September plus 15(N − 1) days, from 1 September to 15 November, so the old rain day stays the rain day, and the days before 11 October resume on day 1. Winter days keep the nights left before the thaw: the old first winter day becomes 18 December, and the old cold spell becomes 19 December. Daylight keeps its share of the day, and a growing crop keeps its share of the growth it needs on the current crop times. The merchant's food and seed stock gain what the new rules add. Older saves keep the quick recipe for every building, so an old quick cabin stays quick.

**First winter balance.** Both routes have been played through to **Spring thaw** with the same prices, dates and weather. The figures are the settler's working time before winter:

| Need               | Harvest route                                                            | Trade route                                                |
| ------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| 21 winter meals    | 2 furs buy 3 turnip seeds; 3 beds give 24 portions                       | 13 furs and 4 coins buy 21 portions                        |
| Work for food      | About 6 h: 2 fur days, 1 town trip, 3 beds, 7 weekly waterings, storing  | About 31 h: 13 days of trapline and a 2 h loaded town trip |
| 21 drinks          | 11 trips to the stream at G7, under 1 h                                  | The same                                                   |
| 22 firewood        | 4 trees felled and bucked (8 h), 8 logs split (14 h)                     | The same                                                   |
| Pantry             | 22 h, 6 logs from 3 trees (7 h)                                          | The same                                                   |
| Cabin              | 267 h, 40 logs from 20 trees (42 h), hauling logs and stone (about 17 h) | The same                                                   |
| Total before 1 Dec | About 385 h                                                              | About 410 h                                                |

The 51 days from 11 October to 30 November hold about 521 h of daylight, about 10 h a day. That is about a quarter more than either route needs: about 135 h to spare on the harvest route and 110 h on the trade route. The cabin is finished in time only with steady work, and a settler who idles for more than a week or two winters in the tent and meets the cold retreat. The trade route costs more hours on the road and less in the garden, and needs no sowing deadline. The harvest route must sow by 16 October and tend its beds weekly.

## Realistic building rules

A fresh First harvest and a fresh First winter build to the realistic recipe. Making camp builds nothing, and Market day starts with a finished cabin. Add `?rules=realistic` to the address (for example http://127.0.0.1:43187/?scenario=harvest&rules=realistic) to build new cabins and outbuildings to the realistic recipe, or `?rules=quick` for the quick recipe, which the tests of quick buildings use. Saves keep the recipe each building was begun under. It follows the lone-settler research in `docs/research/lone-settler-labour.md`, with the researched hours scaled by 0.55 (`realisticScale` in `src/rules.ts`), so a cabin takes about 267 h of work. Materials are cumulative, as each stage's delivered totals.

| Building                 | Work    | Materials (total) |
| ------------------------ | ------- | ----------------- |
| Set footings and sills   | 22:00 h | 4 logs, 6 stone   |
| Raise wall posts         | 49:30 h | 16 logs, 6 stone  |
| Frame and shingle roof   | 90:45 h | 30 logs, 6 stone  |
| Daub joints and fit door | 74:15 h | 40 logs, 6 stone  |
| Build hearth and chimney | 30:15 h | 40 logs, 20 stone |
| Well                     | 33:00 h | 4 stone           |
| Pantry                   | 22:00 h | 6 logs            |
| Covered woodpile         | 8:15 h  | 3 logs            |

Each stage and outbuilding is worked an hour at a time or until dusk, and the hours done stay with it through rest and saving. The build bar, build menu, Field Notes and site labels show the realistic needs and hours. A save records the rules, so a realistic game resumes realistic without the switch. Saves without them, and every cabin or outbuilding begun under the quick recipe, stay quick. The map's 37 trees give 74 logs, so the cabin's 40 logs leave enough for firewood and outbuildings. Later tickets move the scenarios onto the realistic rules and then retire the quick recipe.

To try it, open a fresh First harvest, choose **Build menu** and check that the Cabin card reads "Recipe · 40 logs, 20 stone · 267 h". Reserve the cabin at K4 and deliver a log: its label should read "Stage 1/5 · 1/4 logs · 0/6 stone".

## Verify

From the repository root, run these commands in PowerShell:

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run verify
```

Biome checks formatting, lint and static diagnostics, TypeScript checks types, and Playwright drives the same controls available to the player. Tests reach tiles through the keyboard-accessible coordinate buttons and read the scene through a small `window.__cabin3d` hook rather than sampling pixels. Headless Chromium draws WebGL in software, where the scene drops antialiasing and shadows, renders at half resolution with a lighter level of detail and redraws at most ten times a second while things move. Verification also audits the locked dependencies, scans the project for secrets, checks package contents, and builds the static game in `dist/`. CI installs the Chromium system dependencies on Linux.

Tests run with reduced motion, because software WebGL spends CPU on every animated frame; the few tests that check an animation turn motion back on. Software WebGL can use every core for one browser, so CI runs two tests at a time on each runner and splits the suite over four runners, while the other gates run in a job of their own. CI runs once for each pull request commit and once for each push to `main`.
