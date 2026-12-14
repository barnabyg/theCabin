# The Cabin

See the [artwork guide](docs/artwork.md) for model sources, rights, quality settings and visual checks. Older comparison links now open your ordinary campaign.

A single-player homesteading game set near a fictional river town in the Illinois Country around 1750. The homestead is a 3D scene with a free camera, which opens looking north over the clearing with the river at your back.

Choose **Find town road** above the map to see U11 on the eastern edge of the clearing. In Field Notes, choose **Walk here** to reach the road, then **Walk to town** to visit the merchant. The road takes 30 minutes each way, or 60 with a load. Choose **Walk home** at the merchant to return to U11.

## Controls

To inspect an object, wheel in over its surface. The lens magnifies the last part of the zoom so the camera stays back from the object. The + and − controls zoom around the centre of the uncovered map. Drag to pan across a close-up, or press **Home** to glide back to the opening view.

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

Pointing at a tile outlines it and shows the walk time beside the pointer. Right-click a tile to walk there. If the tile offers exactly one job you can do now, such as felling a tree, working rock or picking up a stone pile, the settler does it on arrival. On a bare stream bank, the first right-click only walks there. Choose **Fill watering can at stream** for crops or, in First winter, **Fill drinking pail** for rations. Setting down the load and the camp jobs (pitching or striking the tent and building its campfire) do not count. Right-click a felled tree to limb and buck it. A log pile waits for a choice because it can be picked up or split. Splitting firewood always requires choosing **Split 1 log** or **Split 2 logs**. To supply the cabin after limbing and bucking, choose **Pick up logs**, right-click the reserved footprint, then choose **Deliver materials**. The coordinate buttons stay available to the keyboard and screen readers, and the scene rings the focused tile. The roof and walls open into a cutaway while the settler is inside a cabin. The clock in the top bar shows the date, the time of day, such as 2:40 pm, and the daylight left before sunset. A small sun beside it travels from sunrise to sunset. Dawn and dusk follow the date at the clearing's latitude, about 38.6° N: a June day has about 14 h 40 min of light and a December day about 9 h 20 min. Each committed action moves the clock on by its minutes. In the last two hours before sunset the scene's light turns amber, from an hour and a half before it dims towards night, and the clock warns when under an hour of daylight remains.

## Play

The settler always wears an axe, pickaxe, spade and cooking pot in a canvas pack. Work and cooking actions use the tools automatically. They take up no material slots. When hauling materials, choose **Set down log**, **Set down stone** or the action named for your load to leave it all on the current tile. Unloading takes one minute.

Install Node.js 24.13 or later with npm. On Windows, double-click `run.bat` to start the game in your default browser. Keep the launcher window open while playing. Close it to stop the game.

You can also start the game from the repository root in PowerShell:

```powershell
npm.cmd run play
```

Open the local address printed by the launcher in a desktop browser. The game opens directly in **First winter**, or resumes your saved winter campaign in the same browser. A new campaign begins on 11 October 1750 with the **Build menu** available on the map. Both launchers reuse installed dependencies. They run `npm ci` on first use or when the installed packages are missing or differ from the lockfile. To repair damaged package files manually, run `npm.cmd ci`. Use Ctrl+C to stop.

The game uses port 43187 and Playwright uses 43188. Set `CABIN_PORT` or `CABIN_TEST_PORT` before launching to choose a different port. Browser saves belong to the address where you played. To resume a save from the previous default, set `$env:CABIN_PORT = "5173"` and launch the game in the same browser profile.

The clearing fills the window below a slim top bar that shows the game title, your objective and the daylight clock. Field Notes, the cabin guide, the build menu and the winter panel float over the east edge of the map, and **Hide panels** folds them away. The camera centres its picture on the uncovered part of the map; pan to bring the eastern tiles out from under the panels. The settler's pack, the map key and the movement hints sit in the lower left corner, and status messages appear briefly at the top of the map. The window needs no scrolling at 1280 × 720 or larger. Windows narrower than 820 px stack the panels below the map.

### The scene

For matched views with and without cast shadows, see the [lighting review](docs/lighting-review.md).

The clearing is drawn with WebGL, so the game needs a browser with WebGL 2. The forest around the clearing grows to full height, about 15–20 m, from younger trees at its edge, while the clearing's own pines stay small enough to work among. The river south of the clearing flows: ripples drift downstream, the surface reflects the sky and catches the sun, the pebble bed shows through the shallows, and the water darkens through the evening, runs grey in autumn rain and the cold spell, and ices over in winter. In the Build menu the chosen building follows the pointer as a translucent model, green where it fits and red over a blocked site, with the reason beside the pointer; **R** or the Rotate button turns a cabin instead of tilting the camera. Blueprints, tiles still to clear, delivered material piles and each unfinished site's progress label show in the scene, and a stage just built rises from its base. The site names, the river label and the column and row references stay on their spots as the camera moves. Zoomed in, the ground shows grass and packed earth at the scale of a tile of about 2 m, with paths wearing in where the settler walks, bare earth around a cabin and soft shadows under trees, rocks and buildings. Grass tufts and small stones give way to buildings and worn paths. The cabin is built of notched round logs with daubed joints, a shingled roof, a plank door and a paned window; rocks, stumps, log and stone piles, garden beds and outbuildings carry the same detail. The [settler](docs/settler-review/README.md) turns towards the destination, walks with jointed knees and boots, glances around at rest, swings an axe when felling or splitting, bends to lift or set down, holds a load in both arms, and drags a log behind them with its far end on the ground. With reduced motion enabled, the settler moves directly to the destination and holds a still pose. Machines without a GPU (software WebGL) get a lighter forest, ground and fewer tufts. The scene follows the calendar. Autumn brings turning leaves and rain. Snow covers the ground, roofs and pines in winter, with colder blue light during the cold spell and patchy wet snow at the thaw. At nightfall the scene darkens under a cold moon and stars.

Click the tree at I9, or Tab to the I9 button and press Enter, and choose **Walk here**, then **Fell tree**. Felling takes 35 minutes and leaves the felled tree lying beside its stump, where it blocks a building footprint. Choose **Limb and buck 2 logs · 90 min** to cut it into two logs. If only 40 minutes are available for work before you need to head back, **Limb and buck until dusk · 40 min** saves that work and leaves 50 minutes for the next day. When a finished cabin is your shelter, working until dusk leaves enough time to walk to any tile of its footprint at your current pace and choose Rest. Like a cabin stage, the work done stays with the felled tree through nightfall, rest and saving, and Field Notes show the hours worked. The stump and two logs remain. **Clear stump with spade** digs out the stump and cuts its roots in five hours of resumable work, so it can be spread over several days and survives saving. A cabin or outbuilding may stand beside a stump but not on it. Pick up a log, walk one tile east with the right arrow, and set down the load. You should see one log on J9 and one still on I9. A log is a 5–6 m stem section, so it fills the pack on its own and the settler drags it at three minutes a tile. Other loads move at two minutes a step. The drinking pail holds four drinks, the watering can holds two measures, and a food basket holds two portions. An empty step costs one minute. Point at any tile to outline it on the ground. A label beside the pointer gives the walk time at the current pace, such as "3 min walk" while dragging a log. Right-click J10 to walk to the raw rock and work it with the pickaxe in one go, then right-click J10 again to pick up the stone. The preview and right-click walks are off while a haul or clearing order runs, in the build menu and at night. Time advances only on committed actions.

At J10 and K8, walk to the raw rock and choose **Work rock with pickaxe**. J10 yields two pieces of building stone in six minutes. K8 yields four in twelve. Pick up the worked stone or use **Repeat haul** to deliver it. Clearing orders include this labour automatically. Existing saved stone is ready to use.

Beyond the clearing's own 21 trees, a woodlot of 16 younger trees stands along the forest edge: H6, K6, L6, N6–Q6 and S6 on the north edge, G7 and T7 in its corners, F8, F10 and F11 on the west edge and U7, U9 and U10 on the east edge. Every edge tile but the road at U11 starts wooded. Woodlot trees are felled, cleared and hauled like any other: right-click P6 to walk there and fell the tree, pick up a log and drag it home to P9 at three minutes a tile. A felled woodlot tree leaves a stump at the edge, and the tall forest behind it stays.

The whole map uses one grid. Columns run west to east from A to Z. Rows start at 1 in the north and increase southwards. The clearing runs from F6 to U12. Hover over a square to see its coordinate and ground supplies.

The settler can walk five tiles into the forest north, west and east of the clearing. Pan past the original tree line to find fallen logs and loose building stone on the forest floor. Select a pile to see how much is left, walk there, then choose **Pick up logs** or **Pick up stone**. Each load takes the usual time to bring home: three minutes per tile dragging one log or two minutes per tile carrying up to two stone. The well needs four stone. Older saves gain the surrounding woods when opened, and gathered piles stay depleted after saving.

On the stream bank, a gravel bar at Q12–T12 holds four loose stones a tile, sixteen in all, which with the six from the rock at J10 and K8 makes 22 stone within the original clearing. Choose **Gather river stone** to pick one fit to build with in 40 minutes. It lands on the tile for pickup, and each bar tile runs out after its fourth stone. Field Notes show the stone left on a bar tile, and the cabin guide sends you to the gravel bar once the rock is worked out. A bar tile with stone left blocks building, and the placement preview names it "Gravel bar"; once its stone is gathered and picked up it is open ground again. **Reserve and clear** over the bar gathers its stone like quarried rock and stores it with the rest. The tent cannot be pitched on a bar tile with stone left either. Saves keep felled woodlot trees and the gravel left. Saves made before the woodlot get the woodlot and gravel bar untouched wherever their ground is still open. Saves made before the bar blocked building may hold a cabin over it: one with work begun stands on the bar, and the stone under it is moved to a pile on the nearest open tile, while a blueprint not yet begun keeps its stone for **Clear site** to gather.

The [building cards and supply pictures](docs/picture-review/README.md) use the same models as the clearing. Supply pictures identify the material. The number beside each picture gives the quantity.

Open **Build menu** and move the pointer over the clearing. The pointer marks the middle of the cabin’s front row, where the door faces south, and the 3 × 2 outline stays on buildable land. The preview shows the finished building, tinted red where it cannot go, and a label beside the pointer names the first obstruction. Point at J10 to see it turn red over the tree and raw rock, then move to Q10 and click the green outline to reserve the site at P9. Press **R** or choose **Rotate** to turn the cabin to a 2 × 3 footprint with its door facing east. The pointer then marks the middle of the east side, and deliveries go to the cabin’s south-west corner instead of its north-west corner. Saves keep each cabin’s orientation. **Esc** cancels placement. You can also choose a named site and use **Reserve footprint**.

While the build menu is open, a bar of building cards runs along the bottom of the map. Each card shows a picture of the finished building, its recipe and what your pack holds against it, for example "logs 1/4 · stone 0/2". Only the pack counts, not stock on the ground. First winter offers the cabin, garden, well, pantry and covered woodpile. Choose a card, then click green ground to place the building. Selecting the same card again keeps it active. Press **Esc** or close the build menu to cancel. The build menu reopens on the building you chose last. A card that cannot start says why, for example the garden when less daylight remains than preparing the soil takes. The settler's pack card steps aside while the bar is open. A garden or outbuilding gets a one-tile preview. Clicking prepares the garden or reserves the outbuilding.

To automate clearing the wooded ground from daybreak, open **Build menu** and point the cabin door at J10, which puts the footprint at I9. The tree and raw rock block a plain reservation, so the menu offers **Reserve and clear** with the nearest open tile as storage, or your own storage area if you marked one with **Mark storage area**. Reserving costs no daylight. The blueprint shows hatched tiles still to clear, and the settler fells the tree, limbs and bucks it, spends five hours digging out its stump and drags the two logs to storage one at a time and carries the two stone in one load. Over the gravel bar it gathers the river stone one at a time and stores it the same way. Long work runs until dusk at most: the clearing then stops for the night, keeps the hours worked, and **Resume clearing** goes on the next day. When the next step, such as felling another tree, does not fit in the daylight left, the clearing pauses and says so. **Pause clearing** holds the current load and position. Choose **Resume clearing** to continue, or **Cancel clearing** to leave the materials where they are. The cabin card then offers **Clear site** to restart. When the site is clear the cabin card takes over: it walks you to the stored materials and back to the blueprint. You can also use **Repeat haul** from the storage tile. Moving the storage designation leaves previously stored materials on their original tile.

To prepare firewood, stand on gathered logs or carry them. Choose **Split 1 log** to spend 105 minutes sawing and splitting it into three pieces of firewood, enough for three ordinary winter nights. A double batch takes 210 minutes. Splitting is one job that must fit in the daylight left. The settler uses carried logs first and stacks the firewood on the ground. Select **Pick up firewood** to carry up to two pieces.

Split firewood on the marked **Storage area** and in finished **Covered woodpiles** keeps lit cabin hearths and tent campfires burning automatically, wherever they stand. Add one piece at the fire and light it to start. Each night uses loaded fuel first, then draws from the storage area, then from covered woodpiles. When the last loaded piece burns, the fire takes one more stored piece to stay lit. If several fires share a short supply, the shelter where you sleep gets first claim. Wood kept in a **Covered woodpile** can also be withdrawn by hand, for example to light a fire.

Work shows on the map. What an action makes and the daylight it costs rise briefly above the tile, for example "−35 min" after felling and "+2 logs" and "−90 min" after limbing and bucking. Moving or delivering a load shows only its time, and walking shows nothing. A felled pine tips over before it appears lying from its stump with a few branch stubs, and limbing, bucking and splitting throw wood chips. A lit hearth sends smoke from the chimney while you stand outside and, from dusk, lights the ground at the cabin door. Chopping, splitting, setting down a load and lighting the hearth each have a short sound that varies slightly from hit to hit and comes from where the work happens. Sound waits for your first click or key press and pauses while the tab is hidden; the [sound review](docs/sound-review/README.md) is the listening checklist. The **Sound on** toggle beside the daylight clock mutes every sound together, whatever the volumes. **Volume** beside it opens master, wilderness and labour sliders, which work with the arrow keys and are remembered between visits. The wilderness dips slightly while a labour sound plays, so the work stays clear. With reduced motion turned on in the operating system, the gains and costs appear without rising, and the tree fall, chips and smoke are skipped. The night glow stays.

Construction shows on the map too. Logs and stone delivered to a cabin but not yet built in lie in piles in front of its doorway wall, and they shrink as each stage uses its share. Unfinished outbuildings show their delivered materials on the site. A small label over each reserved site gives the next stage's materials delivered against needed, such as “Stage 2/5 · 1/2 logs”, or “clear the site” while the footprint is still blocked. Once the stage's materials are in and the site is clear, the label counts the stage's hours done against hours needed, such as “Stage 2/5 · 0:04/0:12 h”. The cabin card shows the same count beside the stage number. Each new stage grows up from its base over about half a second. With reduced motion turned on, the new stage appears at once.

After you choose **Reserve footprint**, the cabin card guides you to each source, back to the footprint and through the work itself. Its five stages model a French post-on-sill dwelling in the Illinois Country.

1. **Set footings and sills**. Level the plot, bed the stone supports and lay the base timbers and rough floor. Deliver one stone and one log.
2. **Raise wall posts**. Hew the timbers and seat them upright in the sills. Tie their tops together and leave the door and window openings. Deliver two more logs.
3. **Frame and shingle roof**. Fit the rafters and cover them with overlapping split shingles. Deliver the fourth log.
4. **Daub joints and fit door**. Pack clay and grass into the gaps, finish the floor and hang the door. The game includes gathering local infill in this action.
5. **Build hearth and chimney**. Deliver the second stone and finish the fireplace and flue. You can now fuel the hearth and shelter overnight.

Each stage is long work that keeps its progress. Once a stage has its materials and a clear site, choose **Work 1 h** to put an hour into it, or **Finish** when less than an hour remains. Near dusk, **Work until dusk** leaves time to walk back to shelter at your current carrying pace. In First winter, cabin work and timber work also reserve any time needed to prepare camp, plus one minute to choose **Rest until tomorrow**. Walk home and choose when to sleep. You can resume the work another day. Work never runs past dusk. The hours already worked stay with the cabin through nightfall, rest, and saving and resuming the game, and the stage completes when its hours are met. Field Notes for the cabin show the hours worked on an unfinished stage. Each load stands for a share of the real building materials. Under the quick recipe the five stages take 45 game minutes in all. Cahokia's courthouse began as a post-on-sill residence around 1740. The Martin-Boismenue House preserves the arrangement of upright timbers, sill and stone foundation. [Cahokia Courthouse](https://dnrhistoric.illinois.gov/experience/sites/site.cahokia-courthouse.html) · [Martin-Boismenue House](https://dnrhistoric.illinois.gov/experience/sites/southwest/martin-boismenue.html)

To ferry several loads at once, fell, limb and buck the tree at I9 and choose **Repeat haul**. **Pause haul** holds the settler and load in place, and **Resume haul** continues the route. When the haul finishes, the cabin card shows the next step.

### Work orders

Select an unfinished cabin on a cleared site and choose **Work on cabin until stage done** to put in each day's work on its next stage with one command. The settler walks to the cabin, fetches any of the stage's missing logs or stone that lie in the storage area, and works until only the walk back to shelter is left. In First winter the settler then sleeps in the pitched tent or a finished cabin, using normal rest, so rations, hearth and campfire fuel, rain and garden growth all apply, and walks back at dawn until the stage completes. **Work until done** does the same for clearing a stump. **Pause work** holds the order, **Resume work** carries on, and **Cancel work** on a paused order drops it, keeping the hours worked. A save made during an order resumes with it paused at the same point.

When an autumn camp is short of a meal, the order leaves time to return to camp, set down a load, walk to the nearest ready mushroom patch, forage for an hour and carry food back. If a drink is missing, it also allows a round trip to the nearest stream bank or finished well and two minutes to fill the pail. The budget includes time to prepare a cold camp and a final minute to choose **Rest until tomorrow**.

An order stops and pauses with its reason in the status message, then resumes with **Resume work** once you have dealt with it:

| Stop               | When                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| Missing material   | The stage lacks logs or stone, and the storage area has none                                            |
| No shelter         | Dusk is near and neither a tent is pitched nor a cabin finished, with 45 minutes left to pitch the tent |
| Hunger and thirst  | First winter from 1 December, when tonight would miss a stored meal or drink, an hour before dark       |
| Cold night ahead   | First winter from 1 December, when the shelter would not stay warm tonight, an hour before dark         |
| Rain or cold spell | First winter, at dawn on the day of the rain or the cold spell                                          |
| Last day           | 21 December, an hour before dark                                                                        |

To try it, pitch the tent at L11, leave a meal there, fill the drinking pail at the stream and prepare a lit campfire with one piece of firewood. Fell the tree at I9, then select I9 and choose **Limb and buck 2 logs · 90 min**, and afterwards **Work until done · Clear stump with spade**. The stump takes five hours, so if you start it in the afternoon the settler works until dusk, walks to the tent, sleeps and finishes the stump the next morning.

### The tent

The settler starts with a canvas ridge tent in the pack. The tent is gear, not a material: it rides with the pack without using any of its room, and the pack line beside the map shows only materials. Field Notes on the settler's tile show "Tent · Packed" until it goes up. Stand on open ground (no tree, stump, rock, gravel bar stone, loose stone or logs, site, blueprint or storage area) and choose **Pitch tent** (45 min). The tent stands on that tile and blocks building there. On the tent's tile, **Build campfire** (15 min, no materials) lays a ring of stones in front of it. **Add firewood** feeds it from the pack or the split firewood on the tent's tile, and **Light campfire** sets it burning; it burns one piece per ordinary night, as a hearth does, and glows after dusk. **Strike tent** (20 min) packs the tent again so it can be pitched elsewhere; the campfire is put out and its unburnt pieces are left on the ground. The game saves the pitched tent and its campfire.

A lit campfire keeps the tent warm in autumn. In winter, sleep in a finished cabin with a lit hearth. Two consecutive unheated winter nights force a retreat to town.

## First winter

The optional tutorial starts with five camp milestones. Pitch the tent, build its campfire, gather firewood, load and light the fire, then rest at the tent. One piece of firewood lasts an autumn night. Select the milestone above Field Notes to fold away its hint.

The tutorial tracks your winter planting target from day one. With an empty pantry, sow and water **3 turnip beds by 16 October**. Water weekly for 45 growing days. The 24 meals cover all 21 winter nights if you harvest and store them before December. Stored meals reduce the target.

After a warm night, the guide helps you buy seed, sow turnips and water them before the growing season runs out. Work on the cabin while the beds grow. The guide reminds you when a bed needs water or is ready to harvest. If it is too late to sow, you can still buy food in town.

Once the cabin is built, the guide counts meals and drinks in finished pantries and checks how many nights the hearth can stay lit. It includes the cold spell, rain losses and other fires drawing from marked storage. The final milestone appears inside a cabin prepared through the thaw. Advice updates as supplies change and when you resume a save. You can do the work in any order.

From the repository root, run `npm.cmd run play` with Node.js 24.13 or later, open http://127.0.0.1:43187.

**The calendar.** The campaign runs on real dates, from 11 October 1750 (day 1) to 21 December (day 72). It opens in autumn, and winter begins on 1 December (day 52). The autumn rain falls on 15 November (day 36), the cold spell comes on 19 December (day 70), and the thaw follows 21 December. Each day runs from that date's sunrise to sunset, from 11 h 8 min on 11 October to 9 h 18 min at the solstice. The calendar line shows the season, the day, and the days left until winter or the nights left until the thaw. The scene and the season sounds change on these dates. Winter lasts three weeks: its 21 nights need a real stockpile of food, water and firewood, but the winter does not turn into a long run of idle nights.

**The rules.** First winter builds every new building to the realistic recipe in [Realistic building rules](#realistic-building-rules): the cabin takes about 267 h of work, 40 logs and 20 stone, the pantry 22 h and 6 logs, and the covered woodpile 8 h 15 min and 3 logs. The settler lives in the tent while building. From the first night, sleep in the pitched tent or finished cabin beside a lit fire to wake at sunrise. Each lit fire burns one piece of firewood per autumn night, even when you sleep elsewhere. Sleeping outside, a cold shelter, a missed meal or a missed drink costs one hour of daylight the next morning, even when several things go wrong. From 1 December each night uses one stored meal, one stored drink and one piece of firewood in a lit cabin hearth, or two pieces on the cold spell. In winter the tent loses warmth even beside a lit campfire. One missed ration or unheated night leaves time to recover. A second miss of the same kind in a row forces the retreat.

**Autumn meals.** Two food portions are waiting on the starting tile at L11. Pitch the tent there and rest to eat one. To gather more, look for orange mushrooms on grassland or woodland. Each patch regrows three days after picking. Select a patch to check its remaining wait. Walk to a ready patch and choose **Forage for food**. After one hour, four portions are on the ground where you foraged. Pick some up to carry back to camp. Each autumn night uses one portion from the tent tile, the cabin floor or the ground where you sleep outdoors, then from the pack, then from a finished pantry. Pantry food eaten in autumn is no longer there for winter. In town only the pack is within reach. Foraging ends on 1 December.

**Evening warning.** In First winter, a manual job asks for confirmation if it would leave too little daylight to get back to shelter. The warning shows the minutes left after the job and the trip home with the resulting load. Choose **Cancel** or press **Esc** to keep the time and head back. Choose **Continue anyway** to do the job. Allow an extra hour to prepare a cold shelter. With the tent packed, allow 45 minutes to pitch it on open ground and at least 17 more to build, fuel and light the campfire. Repeat hauling and site clearing pause before a risky step. Resuming lets that order continue for the rest of the day.

**Resting.** **Rest until tomorrow** gives up the rest of the day. **Rest a week** sleeps up to seven nights. It stops at dawn on a day that needs the settler: the first day of winter, the rain or the cold spell, or a garden bed that is ready to lift or has dried out. Camp readiness shows the number of nights covered at the indicated shelter and the first supply to run short. It counts the fuel a lit fire can burn, including accessible marked storage. The forecast ends at the next season change. When away from camp, return to the indicated shelter before resting. Both a work order and a week's rest pause before an unprepared night and explain what to do. Manual rest still lets you choose to spend that night. Building runs across days with [work orders](#work-orders).

**Drinking water.** Choose **Fill drinking pail** at the stream bank or a completed well for four drinks. The pail, a watering can holding up to two measures, and a basket of up to two food portions each need free hands. Set a load down on any tile and pick it up there later. Each autumn night uses one drink from the sleeping place, the carried pail or a finished pantry, in that order. A missed drink costs an hour the next morning, even if the night was also cold. For winter, use **Store drinking water** at a completed pantry.

**The garden and the merchant.** Early autumn turnips take 45 growing days, and a bed gives eight portions. One watering keeps a bed moist for seven days. Overnight rain waters every planted bed. Crops grow that night and have six moist days left at dawn. A dry bed stops growing until it is watered, so each bed needs one watering a week. Gardens stop growing in winter, so sow by 16 October (day 6) to lift the crop before winter. Winter squash needs about 100 frost-free days, so the merchant sells no squash seed in autumn. The trapline at N12 holds one fur a day, and a fur sells for three coins. The merchant stocks four turnip seeds at three coins each and 24 food portions at two coins each, enough for the 21 winter nights. The road to town takes 30 minutes each way, or 60 minutes with a load.

**Sow autumn turnips.** On day 1, walk to N12 and collect a fur (15 min). The trapline then shows "Trapline checked today". Rest, collect a second fur, walk to U11 and take the road to town (60 min with the furs). Sell both furs for six coins. With the four opening coins, three turnip seeds leave one coin. Walk home, prepare gardens at L11, M11 and N11 and sow turnip in each. Fill the watering can at L12 and refill it for the third bed. Choose **Rest until tomorrow** seven times. On day 9 the beds have dried out at 7/45 growing days. Once you have a provisioned camp, **Rest a week** can advance these nights with one command. Save, close the browser and reopen it in the same profile. Opening the game brings back day 9, the beds and the one coin.

**Reach thaw on the harvest.** Water the three beds once a week. They ripen on day 47, 26 November. Lift each bed for eight portions and carry all 24 to a finished pantry. Through the autumn, build the cabin and the pantry with work orders. Store 21 drinks, split eight logs into 24 pieces of firewood, load 23 into the hearth and light it on 30 November. Leave a separate autumn meal and drink on the cabin floor for that evening, or that night eats into the pantry. From inside the cabin choose **Rest a week**. The rest stops at dawn on 1 December, rests to 8 and then 15 December, and stops at dawn on 19 December for the cold spell, which burns two pieces. The last rest ends at **Spring thaw** with three meals to spare.

**Reach thaw on trade.** Finish a pantry first. Each day for 13 days, collect the day's fur, carry it to town and sell it, buy as many portions as the purse and a two-portion pack allow, carry them home and store them, then sleep beside separate autumn food, such as foraged mushrooms, so the night does not eat into the pantry. The 13 furs and the opening four coins buy 21 portions, leaving one coin and three portions in the merchant's stock. Build the cabin, store 21 drinks and load 23 firewood as on the harvest route, then rest into winter in the cabin. You should reach **Spring thaw** without planting a crop.

**Buy food with a fur.** With a finished pantry, collect a fur at N12 and take the road at U11. Buy one turnip seed. Sell the fur to free your hands, buy two food portions and take the 60-minute walk home. Store the food in the pantry. The pantry should hold two portions and your purse should be empty.

**Keep winter fuel dry.** Reserve a **Covered woodpile** at M11 (3 logs, 8 h 15 min), build it and store split firewood there. On 15 November the rain spoils one piece in every uncovered stack on the ground, while the covered pile keeps every piece. Lit fires draw on the woodpile overnight, so after lighting the hearth it needs no carrying. The campaign panel compares all pantry stores with all covered woodpiles and lists firewood already in hearths separately.

**Run short in winter.** The day before winter, the panel warns about a missing first meal or drink. A night without a stored meal makes the settler hungry, and a night without a stored drink makes the settler thirsty. Store food and water in the pantry before the next night to recover. Leave the pantry without food, or without water, for two winter nights in a row to see the retreat from hunger or thirst. Leave the hearth empty for two nights in a row to see the retreat from the cold.

**Winter in the tent.** The tent cannot carry the settler through winter. From 1 December a night in the tent counts as unheated, even beside a lit campfire, which still burns its fuel. **Rest a week** refuses such a night and names the cold. Two such nights in a row force the cold retreat, as two nights in a cabin with a cold hearth do.

**Follow the seasons.** Keep food, drinking water and fuel ready at your shelter and rest a week at a time from 11 October. The meadow shows falling leaves through the autumn, darkens in the rain on 15 November, lies under snow from 1 December and turns blue in the cold spell on 19 December. Rest one night at a time after the cold spell. The fast channel opens first, worn soil emerges and snow retreats from the roof. By **Spring thaw**, patches of ice still cling to the banks. See the [matched seasonal views](docs/season-review/README.md). Each change has a short sound after your first interaction. Toggle **Sound on** beside the daylight clock to mute every sound, or open **Volume** to set the master, wilderness and labour levels. The forecast and the map still show each change.

**First winter balance.** Both routes have been played through to **Spring thaw** with the same prices, dates and weather. The figures cover construction and winter stores. Budget a separate meal, drink and piece of firewood for each autumn night. A night with any shortages costs a single hour of the next day.

| Need               | Harvest route                                                            | Trade route                                                |
| ------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| 21 winter meals    | 2 furs buy 3 turnip seeds; 3 beds give 24 portions                       | 13 furs and 4 coins buy 21 portions                        |
| Work for food      | About 6 h: 2 fur days, 1 town trip, 3 beds, 7 weekly waterings, storing  | About 31 h: 13 days of trapline and a 2 h loaded town trip |
| 21 drinks          | 11 trips to the stream at L12, under 1 h                                 | The same                                                   |
| 22 firewood        | 4 trees felled and bucked (8 h), 8 logs split (14 h)                     | The same                                                   |
| Pantry             | 22 h, 6 logs from 3 trees (7 h)                                          | The same                                                   |
| Cabin              | 267 h, 40 logs from 20 trees (42 h), hauling logs and stone (about 17 h) | The same                                                   |
| Total before 1 Dec | About 385 h                                                              | About 410 h                                                |

The 51 days from 11 October to 30 November hold about 521 h of daylight, about 10 h a day. Before allowing for autumn fires or late starts, that leaves about 135 h on the harvest route and 110 h on the trade route. The cabin is finished in time only with steady work, and a settler who idles for more than a week or two winters in the tent and meets the cold retreat. The trade route costs more hours on the road and less in the garden, and needs no sowing deadline. The harvest route must sow by 16 October and tend its beds weekly.

## Realistic building rules

A fresh First winter campaign builds to the realistic recipe. Add `?rules=realistic` to the address (for example http://127.0.0.1:43187/?rules=realistic) to build new cabins and outbuildings to the realistic recipe, or `?rules=quick` for the quick recipe, which the tests of quick buildings use. Saves keep the recipe each building was begun under. It follows the lone-settler research in `docs/research/lone-settler-labour.md`, with the researched hours scaled by 0.55 (`realisticScale` in `src/rules.ts`), so a cabin takes about 267 h of work. Materials are cumulative, as each stage's delivered totals.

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

Each stage and outbuilding is worked an hour at a time or until dusk, and the hours done stay with it through rest and saving. The build bar, build menu, Field Notes and site labels show the realistic needs and hours. A save records the rules, so a realistic game resumes realistic without the switch. Saves without them, and every cabin or outbuilding begun under the quick recipe, stay quick. The map's 37 trees give 74 logs, so the cabin's 40 logs leave enough for firewood and outbuildings.

With the first stage supplied, **Set footings and sills · Work 1 h** puts one hour toward the 22-hour stage. Footing stones appear first, followed by the sill logs and floorboards. The cabin guide shows how much work is left. At 22 hours the next step becomes **Raise wall posts**.

The later stages also show work in place. Wall logs rise in courses, rafters go up from back to front, and shingles spread from the eaves to the ridge. Daub fills the joints before the door and window go in. The final stage builds the stone hearth and chimney. Walk outside for the full roof and chimney, or step inside to see the hearth through the cutaway.

To try it, open a fresh First winter campaign, choose **Build menu** and check that the Cabin card reads "Recipe · 40 logs, 20 stone · 267 h". Reserve the cabin at P9 and deliver a log: its label should read "Stage 1/5 · 1/4 logs · 0/6 stone".

## Verify

From the repository root, run these commands in PowerShell:

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run verify
```

Biome checks formatting, lint and static diagnostics, TypeScript checks types, and Playwright drives the same controls available to the player. Tests reach tiles through the keyboard-accessible coordinate buttons and read the scene through a small `window.__cabin3d` hook rather than sampling pixels. Headless Chromium draws WebGL in software, where the scene normally retains contact shadows, drops multisampling and cast shadows, renders at half resolution with a lighter level of detail and redraws at most ten times a second while things move. Verification also audits the locked dependencies, scans the project for secrets, checks package contents, and builds the static game in `dist/`. CI installs the Chromium system dependencies on Linux.

Tests run with reduced motion, because software WebGL spends CPU on every animated frame; the few tests that check an animation turn motion back on. Software WebGL can use every core for one browser, so CI runs two tests at a time on each runner and splits the suite over four runners, while the other gates run in a job of their own. CI runs once for each pull request commit and once for each push to `main`.

### Graphics quality

See the [Firefox graphics review](docs/graphics-review.md) for matched views, performance measurements and reproduction steps.

From the repository root run `npm.cmd run play` and open http://127.0.0.1:43187/.
Select a plot, then switch **Graphics** from Medium to High to Ultra. The selected
plot and game should stay in place. Look for denser grass, finer soil and, during
rain, more streaks. Medium uses contact shadows. High and Ultra add directional
shadows (up to 2048 and 4096 pixels). Ground paintings cover about 1.5 tiles, so
the presets use 128, 256 and the native 512 pixels without enlarging the source.
Software rendering retains half resolution and caps directional shadows at 1024.
Reload to check the browser remembers your choice independently of saved games.
Without a valid preference, software and limited devices start on Medium, others
on High. The lighting comparison URLs keep fixed review settings.

See the [distance detail review](docs/distance-detail.md) for zoom thresholds, measurements and a selection check.
