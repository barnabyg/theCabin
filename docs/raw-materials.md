# Timber, fuel and stone review

From the repository root with Node 24.13 or later, run

```powershell
npm.cmd run play
```

Open [First winter](http://127.0.0.1:43187/) in a fresh browser profile.

1. Walk to I9, fell the tree, then limb and buck it. Rotate and zoom in. The two round stems have dark bark fissures and lighter ringed ends. Pick up one and walk a step. The stem trails behind the settler. Set it down and check that the new pile is selectable.
2. Split a log. The three short pieces have quarter-circle ends and pale split faces. Pick up two, walk and set them down. The load and the pile should change together. A covered woodpile also holds splits.
3. Gather river stone at Q12. Pick it up and put it down. Look for angular faces crossed by a pale seam. Save and reload. The stone should retain its shape and count.
4. In a fresh [quick game](http://127.0.0.1:43187/?rules=quick), reserve the open cabin site and follow the guide through footings. Watch logs and stone move from the source to the carrier to the site. Building consumes the delivered stock. Check tile selection by pointer and keyboard throughout.

## Source and scale

The original deterministic geometry lives in [scene3d-models.ts](../src/scene3d-models.ts)
and [log-layout.ts](../src/log-layout.ts). No external artwork or separate export is
needed. The game generates coloured faces in tiles, Y up, positive Z south.
Ground piles use the plot centre and floor as their reference. A carried stem
pivots about its near end. Close stems use flush rings and tapered bark fissures.
Distant loose timber keeps the same stack with simpler ends. The optional
[textured preview](textured-models.md) retains its imported loose logs.

Ground displays cap at six logs, six splits and four stones. Covered storage
shows up to twelve splits. Field Notes gives exact totals. Stock geometry is
illustrative at plot scale. Carrying still shows the first material in a mixed
load, with up to two pieces of stone or fuel.

## Captures and timing

These are ordinary game renders with stock placed on P9, Q9 and R9 by a test save.
The pale split faces and ringed ends distinguish fuel from logs in daylight.
Snow hides much of the stone colour at dusk, so the silhouette and Field Notes
are especially useful then. Fine detail remains faceted at close range.

![Autumn daylight, front](raw-materials/autumn-0-3.jpg)
![Winter dusk, rotated](raw-materials/winter-1.2-3.jpg)

On Windows, Core i7-12700K, headless Chromium SwiftShader, 1440 × 980,
with another test worker active, navigation load events took 1.63 s in both
scenes. Across 40 animation-frame intervals while rotating, autumn median and
95th percentile were 50 and 50.1 ms. Winter measured 33.3 and 50 ms.
These software results fall short of the 60 fps target. Supported GPU performance
and owner visual acceptance remain unverified.

With dependencies and Playwright Chromium installed, regenerate all eight
normal and close views under `.playwright/stock` and print timings with

```powershell
$env:CABIN_STOCK_REVIEW = '1'
try { npm.cmd test -- raw-materials.spec.ts --workers=1 }
finally { Remove-Item Env:CABIN_STOCK_REVIEW }
```
