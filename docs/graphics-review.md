# Firefox graphics review

Use the [art direction](art-direction.md) and the existing [season comparisons](season-review/README.md). The owner accepted the current visual direction. The performance reference is this Windows PC with an RTX 4090.

From the repository root with Node 24.13 or later, install dependencies with `npm.cmd ci` and the matching Firefox with `npx.cmd playwright install firefox`. Keep the browser visible. Run the following in order, with no other Playwright Firefox sessions during timing. A single worker avoids GPU contention and double counting browser memory.

```powershell
npm.cmd test -- woodlot.spec construction-progress.spec graphics.spec campaign-resume.spec rotation.spec --browser=firefox --headed
$env:CABIN_REVIEW='views'
npm.cmd test -- graphics-review -g 'matched views' --browser=firefox --headed --workers=1 --output=.playwright/views
$env:CABIN_REVIEW='motion'
npm.cmd test -- graphics-review -g motion --browser=firefox --headed --workers=1 --trace off --output=.playwright/motion
Remove-Item Env:CABIN_REVIEW
```

The gameplay checks cover old saves, keyboard and pointer input, gathering, delivery and building. Copy the views directory before repeating on another revision. Compare matching PNGs side by side at the same scale. Each preset captures stages 0–5 in order on days 1, 36, 45 (dusk), 52, 71 and 72. Check the footprint, piles, wall and roof silhouettes, tree cover, snow and shadows from both angles. These are human comparisons. A passing capture only confirms the scene loaded and images were written.

The motion run reloads a rainy finished homestead, warms up for two seconds and orbits for ten. Each JSON line reports the actual WebGL buffer separately from the browser viewport. Ready time runs from warm navigation to two animation callbacks after the canvas and preset checks. Private bytes sum the matching Firefox executable's processes after motion, including browser overhead. They exclude dedicated GPU memory. Frame intervals measure callback pacing, including camera updates. Inspect the median against 16.67 ms and the tail against 33.33 ms. A successful measurement alone does not establish acceptance.

## Playable check

From the repository root run

```powershell
npm.cmd run play
```

Open [First winter](http://127.0.0.1:43187/) in a separate Firefox profile. Reserve a cabin, gather and deliver logs, then save and reload. Switch presets, rotate with Q/E and zoom in. The same piles and stage should remain visible and the same tile should respond to mouse and keyboard selection.

## Review of 7d2daf2

The [36 Firefox captures](graphics-review.jpg) show Medium, High and Ultra from left to right. The footprint stays aligned as the floor, walls and roof appear. Dusk darkens the walls substantially, but the opening remains visible. Snow recedes between the last two dates. The wider Ultra views show additional distant trees. I found no missing construction stage or misplaced silhouette in these views.

The reference run used headed Playwright Firefox 159 on Windows with NVIDIA driver 32.0.16.2147. Firefox exposed a generic GTX 980 “or similar” string. NVIDIA's process list placed the matching Firefox processes on the RTX 4090. The measurements use the normal game layout, so the header takes some viewport height. Each row is one run. Background applications, browser scheduling and garbage collection can affect individual intervals.

| Preset | Buffer    | Ready (s) | Private MiB | FPS  | Median ms | P95 ms | Worst ms | Frames over 33.33 ms |
| ------ | --------- | --------- | ----------- | ---- | --------- | ------ | -------- | -------------------- |
| Medium | 1920×1014 | 1.76      | 2242        | 77.0 | 15.38     | 16.06  | 31.44    | 0                    |
| Medium | 2560×1374 | 2.25      | 2465        | 64.5 | 15.50     | 16.02  | 16.98    | 0                    |
| Medium | 3840×2094 | 1.75      | 2762        | 64.5 | 15.44     | 16.06  | 31.72    | 0                    |
| High   | 1920×1014 | 2.24      | 2347        | 64.4 | 15.50     | 16.06  | 31.28    | 0                    |
| High   | 2560×1374 | 2.28      | 2576        | 64.4 | 15.48     | 16.06  | 30.92    | 0                    |
| High   | 3840×2094 | 2.31      | 2904        | 64.4 | 15.48     | 16.08  | 31.32    | 0                    |
| Ultra  | 1920×1014 | 2.32      | 2649        | 64.3 | 15.52     | 16.06  | 30.96    | 0                    |
| Ultra  | 2560×1374 | 2.37      | 2832        | 64.6 | 15.44     | 16.06  | 16.68    | 0                    |
| Ultra  | 3840×2094 | 2.36      | 3147        | 64.5 | 15.50     | 16.04  | 16.60    | 0                    |

All nine untraced samples averaged above 60 fps and stayed within 33.33 ms. An earlier diagnostic with Playwright tracing enabled averaged 64 fps at Medium 1080p and included one 46.72 ms interval. The isolated run without recording did not reproduce that miss. This comparison cannot establish its cause or guarantee a floor during other workloads. No renderer change or owner exception was needed for the measured baseline.

All 22 focused Firefox gameplay checks passed, including continued building on a legacy gravel-bar save and clearing its blueprint.
