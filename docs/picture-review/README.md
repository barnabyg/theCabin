# Building cards and supply pictures

[Five cards](cards.png) · [390 px window](narrow.png) · [All seven materials](resources.png) · [Allowed east-facing cabin](allowed.jpg) · [Blocked site](blocked.jpg) · [Winter dusk](winter.jpg)

## Playable check

From the repository root with Node.js 24.13 or later and npm installed, run

```powershell
npm.cmd run play
```

Open [First winter](http://127.0.0.1:43187/) in a fresh browser profile to keep your usual save separate.

1. Open **Build menu**. Compare the cabin, prepared garden, well, pantry and covered woodpile with the five pictures. Check that the eaves, chimney and garden edges all fit. Narrow the window to 390 px. Tab through the cards and press Enter to select the well. The selection outline should move and each card should retain its name, recipe and pack counts.
2. Return to desktop width. Select Cabin, point at P10 and press R. The green preview should turn east and cover two by three plots. Move to I10. The preview should turn red, mark blocked tiles and explain the obstruction. Press Escape.
3. Select L11 and pick up food. The basket should follow the quantity from Field Notes to the pack. Put it down again and check both counts. The same pictures appear beside materials in recipes and in haul summaries. Text remains available to assistive technology.

## Sources and measurement

The game generates all pictures locally. No external images or export step are required. Building cards and placement previews share the finished geometry in `src/scene3d-ghost.ts`. The camera looks towards the front and side of the south-facing model. The card keeps that reference angle when the placement turns. The empty garden and empty rack show what is initially built.

`src/scene3d-pictures.ts` frames projected vertices in tile units with Y up, leaving 6% clearance on each side of the limiting dimension. Neutral lighting keeps pictures consistent across weather, seasons and graphics presets. The seven decorative material samples reuse the ground models, including the procedural hide. Each material has one cached illustration. Read the adjacent number for the actual quantity.

The autumn and winter dusk cards were identical after reloading. On Windows with Edge, RTX 4090 via D3D11, 1440 × 980, navigation took 1.64 s and opening the menu through the ready check took 142 ms. The rotating view averaged 120 fps with an 8.3 ms median and an 8.5 ms 95th percentile. Another run while other suites were active averaged 59 fps with a 41.6 ms 95th percentile. These measurements include the clearing. Broader hardware testing remains in #178.

To regenerate captures under `.playwright/pictures` with Microsoft Edge installed, run from the repository root. One worker isolates camera timings. The log identifies the renderer and reports navigation, menu interaction and 180 animation-frame intervals after 40 warm-up frames.

```powershell
$env:CABIN_PICTURE_REVIEW = 'edge'
try { npm.cmd test -- pictures.spec.ts --workers=1 }
finally { Remove-Item Env:CABIN_PICTURE_REVIEW }
```
