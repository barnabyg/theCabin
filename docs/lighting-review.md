# Lighting review

From the repository root with Node.js 24.13 or later, run

```powershell
npm.cmd run play
```

Open [First winter](http://127.0.0.1:43187/) and compare Medium and High at the same camera position. Medium keeps contact shading. High adds directional shadows and changes other detail settings too. Inspect the cabin doorway at midday and near dusk. For matched captures from the same saved construction stage, run

```powershell
$env:CABIN_LIGHT_REVIEW = '1'
try { npm.cmd test -- light-review --workers=1 }
finally { Remove-Item Env:CABIN_LIGHT_REVIEW }
```

The review starts its own server and uses disposable browser saves. It writes
four PNGs under `test-results` and prints timings. The same camera looks at the
unfinished P9 cabin and its delivered log at noon and 15 minutes before sunset.
Compare each pair before another test run replaces the output.

The [historical shadow comparison](https://github.com/barnabyg/theCabin/blob/8d19764/docs/lighting-review.md) isolated the cost of directional shadows before the comparison overrides were removed.

## Atmosphere and reflections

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

See the [Firefox review](graphics-review.md) for measurements.
