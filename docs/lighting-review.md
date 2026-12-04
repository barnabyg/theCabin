# Lighting review

From the repository root with Node.js 24.13 or later, run

```powershell
npm.cmd run play
```

Open [full lighting](http://127.0.0.1:43187/?lighting=full) and
[contact shadows only](http://127.0.0.1:43187/?lighting=contact) in turn.
For an existing query string, append `&lighting=full` or `&lighting=contact`.
Both request multisampling and the same display resolution (up to twice CSS
resolution). Only the directional shadow pass differs. Both retain the device's
usual terrain and forest detail. Without an override, software WebGL uses half
resolution and contact shadows to keep play responsive.

Inspect a log pile beside a cabin, then turn the camera. The narrow darkening
under each bottom log and the footings should stay attached. In full lighting,
walls and trees also shade nearby surfaces. The direction follows the clock.
Rain softens those shadows. At dusk they fade while cool fill keeps the doorway
and log courses readable. Multisampling smooths edges, including cutout leaves.

## Repeatable comparison

With project dependencies and Playwright Chromium installed, run this in a fresh
PowerShell session from the repository root. One worker keeps simultaneous
renders from competing for the same graphics device.

```powershell
$env:CABIN_LIGHT_REVIEW = '1'
npm.cmd test -- light-review --workers=1
```

The review starts its own server and uses disposable browser saves. It writes
four PNGs under `test-results` and prints timings. The same camera looks at the
unfinished P9 cabin and its delivered log at noon and 15 minutes before sunset.
Compare each pair before another test run replaces the output.

On Windows with Chromium SwiftShader, a 1440 × 913 drawing buffer and
multisampling, the initial implementation measured these median redraw times.

| View      | Contact only |     Full | Added time |
| --------- | -----------: | -------: | ---------: |
| Noon      |      79.0 ms | 111.9 ms |    32.9 ms |
| Late dusk |      82.6 ms | 115.4 ms |    32.8 ms |

Each median covers 11 redraws after three warmups and includes waiting for
the animation frame and a synchronising pixel read. These software timings
depend on host load. Measure again on target hardware before setting budgets.
At noon the full view showed the wall shadow crossing the floorboards. At
late dusk the two views converged and the log ends remained distinguishable.

## Atmosphere and reflections

From the repository root with Node.js 24.13 or later, run

```powershell
npm.cmd run play
```

Open [Sunrise](http://127.0.0.1:43187/?prototype=art&time=sunrise&shot=Overview).
Use the ordinary preview URL here because the lighting comparison override
holds enhanced settings fixed. Hide the panels and compare **Sunrise**, **Noon**
and **Dusk** on Medium and High. Each time link resets the disposable preview
and retains the chosen viewpoint. Check the river label in Overview, the shaded
doorway in Cabin and reflections at a low angle in Bank. Zoom out until the
distant forest fades. The working plots and labels should remain clear.

At sunrise the low eastern light warms wood and haze. Noon has a higher,
more neutral sun. At dusk the western light falls away, cool fill and slightly
higher filmic exposure retain the roof and doorway silhouette. The fog range
follows zoom beyond 14 tiles. Map labels remain in the HTML overlay.

High and Ultra sample the ground contact mask around each point to reduce
indirect light near obstructions. A generated 256 × 128 woodland panorama
provides rough surface illumination and a darker reflected horizon on water.
It approximates the surrounding woods and cannot mirror individual buildings
or moving characters. Three.js filters it once and the scene rotates it with
the sun. Medium keeps single-sample contact shading, hemisphere fill and sky
reflections. Devices without floating-point render targets also skip the panorama.

The Windows Chromium software review at 1440 × 980 covered all 18 combinations
of those times, presets and views. The doorway stayed distinguishable in the
darkest view, the bank reflected less bright sky at grazing angles on High,
and the river and town labels retained their dark backing. Exposure was 1.10,
1.02 and 1.21 respectively. Hardware GPU frame rates remain unverified.

With Playwright Chromium installed, reproduce the captures under `.playwright/`
from the repository root.

```powershell
$env:CABIN_ATMOSPHERE_REVIEW = '1'
try { npm.cmd test -- atmosphere.spec.ts -g capture --workers=1 }
finally { Remove-Item Env:CABIN_ATMOSPHERE_REVIEW }
```
