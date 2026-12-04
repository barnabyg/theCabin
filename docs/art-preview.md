# Play the graphics prototype

From the repository root with Node.js 24.13 or later, run

```powershell
npm.cmd run play
```

Open [the playable clearing](http://127.0.0.1:43187/?prototype=art&lighting=full). Leave the terminal open while playing. Ctrl+C stops the server. On a slow software renderer try [automatic lighting](http://127.0.0.1:43187/?prototype=art).

Both review modes start a disposable First winter. Neither reads, writes nor discards your ordinary campaign. Reloading, comparing models or switching daylight starts the scene again. Return to the bare game address to resume your usual campaign.

## Review at issue #158

1. Start in **Clearing**. Choose **View original** and **View prototype** to compare the same preset with the same camera and lighting system. This compares models in the current renderer. Use **Sunrise**, **Noon** and **Dusk** to check shade and visibility. See the [atmosphere review](lighting-review.md#atmosphere-and-reflections) for matched views and fallback checks. Hide the side panels for more room.
2. Choose **Cabin**, **Settler**, **Logs** and **Fur**. Inspect grain, roof courses, clothing, scale and the draped hide. Wheel over a surface to magnify it. Turn with Q/E and tilt with R/F. Selecting another preset recentres the view. Home returns to the wide game camera.
3. Inspect **Woodland** and **Bank** from both sides. Check that trees, ground cover and the water's edge meet naturally. **Overview** shows the sample in its wider surroundings. Toggle **Map labels** for navigation.
4. From the starting plot walk one tile south to N12 and collect the fur. The rack should empty and the pack should contain one fur. Walk north again, then enter the cabin at N10 to see the existing cutaway. Leave to restore the detailed exterior.
5. Record which views meet the [art direction](art-direction.md), what needs revision and your hardware, browser, resolution and responsiveness. Production conversion awaits explicit owner approval.

Only the sample area demonstrates the proposed artwork. The wider landscape, construction stages, cutaway, inventory, carried items and many effects still use existing art. The preview demonstrates movement with the existing animation system. Production character rigging, seasons and performance tuning have separate tickets.

## Sources and repeatable comparisons

The [woodland sample](woodland-sample.md) documents the trees, undergrowth and shore. The clothed settler uses original, editable procedural geometry and generated fabric textures in the moving game rig. No external character assets are required.

The cabin and rack use editable deterministic Three.js geometry. Their shared JPEG is an original OpenAI image generation from a text description of four materials, with no supplied third-party images. Clockwise from top left they are oak, split shingles, russet hair and fieldstone. UVs select the appropriate quadrant. The same image provides fine bump variation. The hide combines a folded surface with individual strands. The [log model](textured-models.md) has a reproducible GLB export. Rebuild with `npm.cmd run build` after editing sources.

For matched browser captures, install the locked dependencies and Playwright Chromium. In a fresh PowerShell session at the repository root run

```powershell
$env:CABIN_ART_REVIEW = '1'
npm.cmd test -- preview-evidence --workers=1
```

The review writes JPEGs under `.playwright` and prints the browser, renderer, drawing buffer dimensions, navigation time, approximate JavaScript heap and median and 95th percentile frame intervals during a short camera turn. Run alone to reduce contention. Navigation timing excludes some asynchronous asset work. Heap excludes GPU allocations. Software WebGL figures cannot establish hardware targets. See also the [lighting comparison](lighting-review.md).

## Initial measurements

One local run on a Core i7-12700K used Chromium 159, SwiftShader software WebGL, full lighting and a 1440 × 913 drawing buffer. Each row samples 30 camera turns after two warm-up frames.

| Scene           | Navigation | Median frame | 95th percentile |
| --------------- | ---------: | -----------: | --------------: |
| Original, day   |     1.35 s |       107 ms |          131 ms |
| Original, dusk  |     1.60 s |       111 ms |          139 ms |
| Prototype, day  |     2.25 s |       616 ms |          640 ms |
| Prototype, dusk |     2.22 s |       620 ms |          637 ms |

The browser reported the same rounded 23.1 MB heap for all four views, too coarse to establish a memory budget. Reusing directional shadows during camera movement reduced the prototype daylight median from 684 ms to 616 ms in these runs. Full lighting remains slow in software. Check on a hardware GPU before agreeing performance budgets or approving further conversion.
