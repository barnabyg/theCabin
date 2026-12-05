# From leaf fall to thaw

## Playable check

From the repository root with Node.js 24.13 or later, run

```powershell
npm.cmd run play
```

Open [First winter](http://127.0.0.1:43187/) in a separate browser profile to protect your usual save. Turn with Q/E and zoom with the wheel. Compare the oak at P6 in October and late November. The crown should thin and darken while the neighbouring pines stay green. On 1 December the oak should be bare and the stream frozen. Check that a resource pile can still be selected by mouse and keyboard.

For a short winter check, resume a campaign in a finished cabin on 19 December with a lit hearth, four fuel, three meals and three drinks. Rest **one night at a time**. On 20 and 21 December the fast channel should widen, exposing dark water between irregular shelves of ice. Look for exposed shingles, damp ground around buildings and snow lingering beyond the paths. Save on 21 December and reload. The same patches should remain. Rest again to see the final thaw. Reduced motion keeps the water still throughout.

## Matched views

| Date                       | What to inspect                                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 11 October and 24 November | [Full oak](1-300-oak.jpg) and [thinning crown](45-300-oak.jpg)                                                    |
| 1 December                 | [Winter clearing](52-300-clearing.jpg) and [ice at dusk](52-15-river.jpg)                                         |
| 20 December                | [Snow on the roof](71-300-roof.jpg) and [opening channel](71-300-river.jpg)                                       |
| 21 December                | [Wider channel](72-300-river.jpg) and the clearing [before](72-300-clearing.jpg) and [after reload](reloaded.jpg) |
| 22 December                | [Thaw morning](73-300-clearing.jpg)                                                                               |

The campaign ends on thaw morning. The two mornings after the cold spell show the transition without extending play or changing the save format. Ice is visual. It creates no crossing and leaves existing water actions available. Foot traffic still wears the ground during play and resets on reload as before.

The game generates the artwork directly in world coordinates, with Y up and one tile about 2 m. Seeded oak sprays and distant trees shed in a repeatable order. The ground uses the existing wear, canopy and bank masks. The model and river shaders share fixed noise from `src/scene3d-snow.ts`. The water shader uses speed and depth to open the channel. The ripple texture stores plate boundaries in its spare alpha channel. Rock wakes stay off while ice remains to prevent foam crossing a shelf. No new external assets or export step are needed.

## Reproduce the comparison

After installing dependencies with the launch command, stop the game. On Windows with Microsoft Edge installed, run this from the repository root. The test prepares disposable campaigns, so you can inspect the final days without playing a whole winter. Use one worker to avoid competing for GPU time.

```powershell
$env:CABIN_SEASON_REVIEW = 'edge'
try { npm.cmd test -- season-art.spec.ts --workers=1 --output .playwright/season }
finally { Remove-Item Env:CABIN_SEASON_REVIEW }
```

The test writes 48 matched daylight and dusk views plus one reload comparison under `.playwright/season`. Set the variable to `1` for Playwright Chromium. The log identifies the renderer, which may use software.

## Measurements

Windows, Edge, NVIDIA RTX 4090 via Direct3D 11, 1440 × 980. Each daylight sweep rotates the camera for 180 animation-frame intervals after 30 warm-up frames. Reduced motion keeps ambient movement still. Navigation duration measures the page reload and may include cached resources. Broader hardware comparisons remain in #178.

Navigation took 517–586 ms. All six sweeps averaged 120 fps rounded, with an 8.3 ms median and an 8.5 ms 95th percentile. The 21 December comparison retained the roof patches, river edge and canopy after reload. Captures show the seasonal change in isolation, so the settler and menus may differ in later builds.
