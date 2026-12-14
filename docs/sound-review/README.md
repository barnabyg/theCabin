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
- [ ] Switching to another tab silences the game. Returning resumes it.

**Labour** (walk to I9, fell the tree, limb and buck, split, pick up and set down logs; in a finished cabin, add firewood and light the hearth)

- [ ] Felling: three axe bites, then the trunk landing as the tree finishes falling.
- [ ] Limbing, bucking and splitting: a sharp crack with a short wooden ring.
- [ ] Setting down: a dull wooden thump.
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

**Season and weather cues** (rest a week at a time from 11 October)

- [ ] Rain, winter, the cold spell and the thaw each play their cue once, after the first interaction.

**Balance and fatigue**

- [ ] No labour sound is startling next to the season cues. Note any that are too loud or too quiet.
- [ ] After 10 minutes, no sound has become irritating or obviously looped.
- [ ] Nothing sounds electronic, musical or out of place for the Illinois Country around 1750.

Record the revision, browser and any findings below each review.
