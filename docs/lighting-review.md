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
