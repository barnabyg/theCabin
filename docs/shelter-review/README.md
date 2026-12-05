# Shelters and outbuildings

[Finished clearing](day-0.jpg) · [Work in progress](partial.jpg)

## Playable check

From the repository root with Node.js 24.13 or later, run

```powershell
npm.cmd run play
```

Open [First winter](http://127.0.0.1:43187/) in a fresh browser profile to keep your usual save separate. Use the ordinary rules for resumable work. Rotate with Q and E and zoom with the wheel. Try selecting a roof with the mouse, then revisit the plot using the keyboard.

1. Pitch the tent at L11. Look along the ridge for the tied entrance, canvas seams and guy ropes. Build the campfire, save and reload. Strike the tent and check that its canvas and pegs disappear together. [Winter entrance](winter-tent.jpg)
2. Reserve a pantry at K11, a covered woodpile at M11 and a well at N11. Check the corner stakes before delivery. Deliver six logs, three logs and four stones respectively. Start each build, save partway through and reload. The saved labour should restore the visible stage. Quick rules go straight from delivered materials to completion.
3. Finish the pantry and store food and drinking water independently. Sacks and a hooped cask appear beside the door on separate ledges. The cask indicates presence. Up to three sacks are shown. Read the campaign reserves for exact totals. [Raised pantry](day-pantry-0.jpg)
4. Store and withdraw split fuel. The rack fills from below under its sloping roof, showing up to twelve pieces. Check the count after returning and reloading. [Rack at dusk](dusk-rack-0.jpg)
5. Approach the well from the side, fill the watering can and return after reloading. The well has a dry-stone curb, crank, wound rope and suspended pail. The hoist is stationary. [Well](day-well-1.05.jpg)

The cabin has its [own review](../cabin-review/README.md). Gardens are crop beds. The tent is the only portable shelter. Its existing campfire is a separate fixture.

## Sources and review

The original procedural geometry in `src/scene3d-shelters.ts` and `src/scene3d-models.ts` follows the game's recipes. No external artwork or separate export is required. The game builds the meshes directly, using the centre of a one-tile plot at ground level, Y up and positive Z south. The pantry, well and rack stand slightly north of centre to leave the south approach open. Construction milestones interpret the saved fraction of work and add no save fields. The timber and fabric surfaces use coloured geometry. They do not simulate individual fibres or cloth motion.

To regenerate the matched front and side captures, install Microsoft Edge on Windows and run the following from the repository root after the launch command has installed dependencies. Stop the game first. Use one worker so simultaneous camera sweeps cannot skew timings. Set the variable to `1` instead for installed Playwright Chromium.

```powershell
$env:CABIN_SHELTER_REVIEW = 'edge'
try { npm.cmd test -- shelters.spec.ts --workers=1 --output .playwright/shelters }
finally { Remove-Item Env:CABIN_SHELTER_REVIEW }
```

The review writes JPEGs under `.playwright/shelters`. It measures 180 animation-frame intervals during camera rotation after 30 warm-up frames. Navigation duration measures page load and may include cached resources. The supplied screenshots include the integrated supply models. The [trapline pantry](trapline-pantry.jpg) shows the fur rail beside a stocked pantry at N12.

On Windows with Edge, NVIDIA GeForce RTX 4090 via Direct3D 11 and a 1920 × 1080 viewport, the daylight and dusk sweeps each averaged 120 fps rounded. Both measured 8.3 ms median and 8.5 ms at the 95th percentile. Navigation took 545 ms in daylight and 656 ms at dusk. These are browser timings on one machine. Wider hardware and resolution comparisons remain in issue #178.
