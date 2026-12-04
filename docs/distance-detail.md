# Distance detail review

From the repository root with Node 24.13 or later, run

```powershell
npm.cmd run play
```

Open [the clearing](http://127.0.0.1:43187/?prototype=art), select Medium and
switch between Logs, Woodland and Overview. Zoom slowly through the transition,
reverse by a small amount and rotate. The piles should keep their layout, the
oaks their crown and the rocks their positions. Select the log stack at O11 in
both views. Switch to High and Ultra. Fine detail should persist farther out,
and directional shadows should follow the visible shapes.

The outer thresholds are 10, 17 and 26 tiles respectively. Moving back inside
90% restores detail. Optical zoom scales both distances. These are discrete
changes, so individual needles or facets can change at the boundary. The
software renderer retains its cheap background forest. Hardware rendering
partitions background pines by distance. Both paths switch playable pines,
log piles, sample oak branches and bank stones. Cached alternatives trade
resident geometry for fewer submitted triangles and avoid rebuilding on zoom.

## Measurement

One Windows Chromium software WebGL comparison at 1440 × 980, Medium, against
the same view before distance switching. Each row uses 17 small orbit redraws
after four warmups. Timing includes animation scheduling and a blocking pixel
read. Counts are submitted triangles and resident Three.js geometries.

| Distance (tiles) | Triangles before → after | Geometries before → after | Median ms before → after | p95 ms before → after |
| ---------------: | -----------------------: | ------------------------: | -----------------------: | --------------------: |
|                4 |          656707 → 658823 |                 235 → 247 |            120.4 → 119.9 |         127.3 → 125.3 |
|               12 |          738811 → 486063 |                 237 → 249 |              98.9 → 87.4 |          105.0 → 89.3 |
|               24 |          761919 → 476651 |                 244 → 259 |              91.6 → 80.3 |           96.6 → 82.9 |
|               40 |          764575 → 479307 |                 246 → 261 |              96.0 → 87.1 |          102.7 → 91.2 |

At 40 tiles the renderer submitted 37% fewer triangles. Close views retain
more detailed playable pines on software WebGL. This software run falls short
of 30 fps and cannot establish supported GPU performance. Repeat on the target
machine with Playwright Chromium installed. The test writes four captures
under `.playwright/` and prints the measurements.

```powershell
$env:CABIN_DETAIL_REVIEW = '1'
try { npm.cmd test -- distance-detail.spec.ts -g measure --workers=1 }
finally { Remove-Item Env:CABIN_DETAIL_REVIEW }
```
