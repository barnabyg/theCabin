# Sound review

Tests only prove which named sound the game requested. A person has to judge how it sounds. Follow the [art direction](../art-direction.md): sound should be naturalistic, of the period and never musical. Later sound tickets add their sounds to this checklist.

From the repository root with Node 24.13 or newer, launch the game with one command.

```powershell
npm.cmd run play
```

Open the printed local address in a fresh browser profile, with headphones at a comfortable fixed level. Play for 10 minutes without changing the level.

## Checklist

**Start and control**

- [ ] Nothing sounds until the first click or key press.
- [ ] **Sound on** mutes every sound at once and stays off after a reload.
- [ ] **Volume** sliders change the master, wilderness and labour levels audibly and keep them after a reload. Muting still silences everything at full volume.
- [ ] While chopping, the wind and river dip slightly and return smoothly after the work sound ends, without pumping.
- [ ] With a season cue waiting, clicking **Sound on** first to mute plays nothing; unmuting then plays the cue.
- [ ] Switching to another tab silences the game. Returning resumes it.

**Labour** (walk to I9, fell the tree, limb and buck, split, clear the stump for an hour; work the rock at J10; pick up and set down logs, stone and firewood, and deliver logs and stone to a cabin blueprint; in a finished cabin, add firewood and light the hearth)

- [ ] Felling: three axe bites, then the trunk landing as the tree finishes falling.
- [ ] Limbing and bucking: two short axe cuts, then a branch snapping with a twiggy crackle. It must be easy to tell apart from splitting.
- [ ] Splitting: a sharp maul crack with a short wooden ring.
- [ ] Clearing a stump: a spade biting soil, roots tearing, then a dull crack as it gives.
- [ ] Working rock: steel ringing on stone, then a patter of falling chips. The ring must not sound like a bell or a note.
- [ ] Setting down logs: a low boom. Stone: a hard clack. Firewood: a light clatter. Each is recognisable with eyes closed.
- [ ] Delivering to a building site sounds like setting down the material delivered.
- [ ] Setting down other things, such as water or food: a dull wooden thump.
- [ ] Lighting the hearth: kindling crackle, then a soft whoosh.
- [ ] Each sound comes from the side of the screen where the work happens and is quieter when the camera is far away. Pan the camera to check.
- [ ] Repeating the same job a dozen times never sounds identical, yet stays recognisably the same tool.

**Building and long work** (quick rules: deliver a cabin's materials and finish each stage; under `?rules=realistic`, work a stage an hour at a time and until dusk)

- [ ] Footings and sills: stone set on stone, then the thump of a sill log.
- [ ] Wall posts: an adze cutting a notch, then a log dropping in with a creak.
- [ ] Roof: a froe splitting a shingle, then mallet taps.
- [ ] Daub and door: wet slaps of clay, then a creaking wooden hinge.
- [ ] Hearth and chimney: stones clacking, then a trowel scraping.
- [ ] Each outbuilding plays a building sound and settles when finished.
- [ ] Finishing a stage ends with a low settling thump and creak, never a jingle. Finishing the cabin is the biggest, longest settling sound in the game.
- [ ] A few minutes of work strike once; an hour strikes several times; a long spell until dusk stops at five strikes and never drones.
- [ ] A job that completes its task ends with a clear finishing sound. Working another hour without finishing has none.
- [ ] The settler's grunt or exhale is heard now and then during heavy work (about one strike in seven), never on every job, and never sounds like speech.

**Footsteps** (walk across the clearing empty-handed, then carrying a log; repeat in autumn and winter)

- [ ] Autumn steps rustle in leaf litter and winter steps crunch in snow.
- [ ] Carrying a load slows the steps and gives each a heavier footfall.
- [ ] Footsteps sit below every other labour sound and come from the settler.
- [ ] Over a long walk, or many short ones back and forth, footsteps stay in the background and never become tiring or obviously repeated.

**Wilderness** (from 11 October; pitch the tent at L11, build and light the campfire; later rest into winter)

- [ ] Before the first click or key press the clearing is silent. After it, wind and the river fade in over a second or two.
- [ ] With eyes closed, the wind and the river are each recognisable and never sound like the same noise: the wind comes and goes, the river babbles steadily.
- [ ] The wind gusts as the trees and grass bend on screen, and has real lulls between gusts, several seconds with only a faint breath of air or near silence.
- [ ] Autumn gusts rush through leaves; winter gusts are deeper and hollower through bare branches, with an occasional creak.
- [ ] Gusts come from different sides and vary a little in pitch and strength. Over 10 minutes, no gust repeats noticeably.
- [ ] Panning the camera down to the river makes it clearly louder; looking north across the clearing it fades almost to nothing. Under winter ice it is quieter still. The river never reveals its loop point.
- [ ] A lit campfire or hearth crackles, loudest beside it and fading as the settler walks away. When it burns out, the crackle fades over a few seconds rather than cutting off.
- [ ] Resting into a new day or season crossfades the layers over a few seconds, with no click or gap.
- [ ] The wilderness sits under labour sounds and cues: present, never covering a chop or a cue.

**Wildlife** (listen for 10 minutes in the autumn day, then rest into the evening, the night and winter; free play hears a summer day)

- [ ] Calls come sparsely, roughly once or twice a minute at uneven gaps, never in a rhythm and never two species talking over each other for long.
- [ ] Each call comes from somewhere off in the woods, panned and distant, never beside the settler. Spring peepers come from the river.
- [ ] Autumn day: woodpecker drumming and calls, passenger pigeon flocks roaring over, geese flying south. Autumn dusk and night: a barred owl.
- [ ] Winter day is near silent. Winter night, from the last hour of daylight: barred owls and distant wolves, lonely rather than frequent.
- [ ] Summer (free play): cardinals and jays by day, cicadas and katydids in the evening, a whip-poor-will and katydids from the last hour of daylight. Spring: the dawn chorus in the early morning, geese flying north, peepers by the river from evening.
- [ ] Every species fits the Illinois Country around 1750. No western, European or tropical calls; no recording carries traffic, voices or machinery.
- [ ] The synthesised calls (cicadas, katydids, owl, drumming, pigeons) sit naturally beside the recordings and never sound electronic or musical.

**Camp, garden, water and errands** (pitch the tent at L11, build and feed the campfire, strike the tent; prepare a garden, sow, water and harvest; fill a pail and the watering can at L12; forage at L11 in autumn, collect a fur at N12, walk to town from U11)

- [ ] Pitching: canvas snapping taut, then a mallet driving stakes.
- [ ] Striking: canvas sliding and folding, then a soft bundle landing.
- [ ] Building the campfire: stones clacking into a ring, then kindling stacked.
- [ ] Feeding a fire: a piece of wood laid on with a hollow knock and a stir of embers.
- [ ] Preparing the garden: a hoe biting and scraping soil, three strokes.
- [ ] Sowing: seed pattering on soil, then earth pressed over it.
- [ ] Harvesting: leaves rustling and stems snapping.
- [ ] Filling a pail or watering can: a splash, then the vessel gurgling as it fills.
- [ ] Watering a crop: a thin trickle onto leaves and soil.
- [ ] Foraging: brush pushed aside, then food dropped into a basket.
- [ ] Collecting a fur: an iron trap's chain rattling and its jaws clanking.
- [ ] Arriving at the merchant: a distant church bell over the murmur of voices. It sounds far off, not like a chime or a game reward.

**Weather and shelter** (rest to the rain on 15 November in the pitched tent at L11, then again in a finished cabin; rest into winter; rest to the cold spell on 19 December)

- [ ] Rain in the tent patters close on the canvas; in the cabin it drums dully on the roof overhead; walking out into it gives a soft hiss through the woods. Each is recognisable with eyes closed.
- [ ] Thunder rolls low and far off at long, irregular intervals, never as a sudden crack.
- [ ] Inside the cabin the wind, river and wildlife become a low murmur, and the hearth and rain on the roof stay clear. Stepping out brings the outdoors back over a second or two.
- [ ] Snow on the ground softens and quietens the wilderness: noticeably hushed next to an autumn day.
- [ ] The cold spell howls through the trees and now and then a frozen trunk cracks, some near and some far. Neither is startling.
- [ ] Rain, thunder, the howl and frost cracks all sit under labour sounds: chopping and splitting in the rain or the cold spell stay clearly audible, and no weather sound is louder than an axe bite.

**Season and weather cues** (rest a week at a time from 11 October)

- [ ] Rain, winter, the cold spell and the thaw each play their cue once, after the first interaction.
- [ ] Autumn plays its cue when the campaign opens and again when the rain clears: a cold gust sweeping dry leaves across the clearing, as recognisable as the other cues and never musical.

**Warnings** (from 11 October, rest or work towards dusk; then, in a finished cabin with one piece of firewood in a lit hearth, wait into the last hour of daylight)

- [ ] As the clock warns of the last hour of daylight, a single wolf howls far off, once that evening (also when work or rest carries the evening past dusk, and on the first click after loading a game in its last hour). It reads as a warning that night is near, without startling or sounding like an alarm.
- [ ] With a fire down to its last piece as night falls, its crackle thins to a faint ember murmur and the wind rises in slow surges. It sounds uneasy, not alarming, and returns to normal once the fire is fed.
- [ ] Neither warning is louder than an axe bite, and both read clearly with the wilderness bed playing.

**Balance and fatigue**

- [ ] No labour sound is startling next to the season cues. Note any that are too loud or too quiet.
- [ ] After 10 minutes, no sound has become irritating or obviously looped.
- [ ] Over 10 minutes of the wilderness bed alone, the wind, river and fire never reveal a repeating loop, a steady drone or hiss, and stay at a level you could leave on all evening.
- [ ] Nothing sounds electronic, musical or out of place for the Illinois Country around 1750.

Record the revision, browser and any findings below each review.
