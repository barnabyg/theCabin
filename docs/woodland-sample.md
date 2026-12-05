# Woodland sample

From the repository root with Node 24.13 or later, run

```powershell
npm.cmd run play
```

Open [the art preview](http://127.0.0.1:43187/?prototype=art). Inspect the trees west and north of the cabin. Rotate around a trunk to see exposed roots, vertical bark, forked limbs and individual lobed leaves. Select a tree by clicking its trunk. Pan south to the river and look for grass and low plants giving way to granite outcrops, shingle and submerged stones. Reload to check that the arrangement repeats. Compare with the original rendering at the same camera position.

## Source and reproduction

The [four-surface atlas](../src/art/woodland.jpg) was generated for The Cabin with OpenAI image generation from a text description, without third-party reference images. It contains vertical bark and mossy litter above gravel and granite. The original project artwork is included for redistribution with the game. There are no external model or texture credits.

The editable [oak generator](../src/scene3d-oak.ts) sweeps bark along tapered limbs, draws leaf sprays and places them on short forks. The [woodland generator](../src/scene3d-woodland.ts) crops the atlas, builds the plants and rocks and samples the riverbed. The [ground shader](../src/scene3d-ground.ts) blends litter, worn earth and gravel before applying weather and contact shading. These sources and the committed atlas are the inputs. Run the launch command above to regenerate the scene with fixed seeds. No external modelling software or texture download is required.

Coordinates use tiles, Y up and positive Z south. Oak origins sit at plot centres. The specimen trees replace standing trees in the sample area and retain their plot selection and felling state. Ground plants and outcrops are scenery. They confer no extra resources or collision rules.

This is a leafy daylight sample. Seasonal canopy changes, replacement felling effects, distant forests, moving foliage and the water renderer remain outside this demonstration. Ordinary campaigns use the same moss and gravel surfaces. If the atlas request fails, procedural ground stays playable and Retry artwork restores the maps.

## Playable ground

From the repository root run `npm.cmd run play` and open
[the campaign](http://127.0.0.1:43187/). Zoom into the ground between I9 and
the river. Turn the camera and check that moss, litter and gravel continue
across tile edges. Walk repeatedly between two plots to expose soil, then
reserve an open cabin footprint. Small stones and grass should give way to
the site without blocking selection. Reload the same save to compare the
seeded scatter. Foot traffic remains session-local as before.

The ground shader uses continuous world coordinates. The existing wear and
contact map now also records canopy cover, so removing a tree changes the
litter blend. A seeded scatter of low field stones shares grass exclusion
rules and disappears under deep snow. These decorative stones provide no
resources. The original comparison view retains the procedural ground.

## Harvesting a tree

From the repository root run `npm.cmd run play`. Open
[quick rules](http://127.0.0.1:43187/?rules=quick), walk to P6 and fell its oak.
Save and reload, then limb and buck it. Save and reload again before clearing
the stump. Step aside to inspect the cut face. The forked stem should give way
to two logs and a rooted stump. Clearing removes the stump and leaves the logs.
Compare the pine at I9 and inspect P6 in a winter game. Oaks lose their leaves
while pines retain needles. The game has no tree regrowth rule.

The [timber generator](../src/scene3d-timber.ts) derives species and size from
plot coordinates, including when restoring an older save midway through work.
It reuses the woodland bark atlas and draws growth rings procedurally. Cut faces
follow the last ring of the tapered branch mesh. Production oaks are smaller
than the preview specimens to keep adjacent plots visible. The non-playable
background forest uses shared, simplified meshes and seasonal foliage.
The illustrated species do not change resource yields or work times.

With Playwright Chromium installed, reproduce the saved-stage and winter views
under `.playwright/` from the repository root.

```powershell
$env:CABIN_LANDSCAPE_REVIEW = '1'
try { npm.cmd test -- woodland.spec.ts --workers=1 }
finally { Remove-Item Env:CABIN_LANDSCAPE_REVIEW }
```

## River and landscape review

From the repository root run `npm.cmd run play` and open
[the campaign](http://127.0.0.1:43187/). Walk to L12, try stepping south and
fill the drinking pail. The bank remains the walking limit and the full pail
holds four drinks. Rotate across both banks and zoom down to the water.
Gravel should continue across the grass edge without gaps, with stones visible
through the shallows and darker pools towards the current. High adds woodland
reflections and fine wavelets. Medium retains the broader flow and sky.
Enable reduced motion while watching the water. Ripples should stop until
motion is allowed again. Winter ice should stay still.

The bed and land share the same bank samples and gravel scale. The deep line
moves across the channel. Reflections approximate the surroundings and do
not mirror individual moving objects. Scenery stones cannot be collected.

With Playwright Chromium installed, regenerate twelve views and two timing
samples from the repository root. Images go to `.playwright/land-*.jpg`.

```powershell
$env:CABIN_LANDSCAPE_REVIEW = '1'
try { npm.cmd test -- map-river.spec.ts --workers=1 -g 'review terrain' --reporter=list }
finally { Remove-Item Env:CABIN_LANDSCAPE_REVIEW }
```

Review of the clearing, close ground, opposing bank views and channel showed
continuous shorelines in daylight and at dusk. Gravel repetition is visible
along long stretches, especially on the straight playable edge. The selected
plot remains legible. The distant south meadow is deliberately sparse.

Software Chromium clearing orbit, four warmups then 17 redraws including
pixel readback, rounded to 0.1 ms. Lighting differs between captures, so these
are scene samples. Hardware frame-rate targets still need a device check.

| View          |   Median |      p95 | Draw calls | Triangles |
| ------------- | -------: | -------: | ---------: | --------: |
| High daylight | 110.8 ms | 116.9 ms |        464 |   294,248 |
| Medium dusk   |  60.0 ms |  62.3 ms |        241 |   158,347 |

## Woodland movement

With the game running as above, open http://127.0.0.1:43187/ and walk to I9 in a fresh campaign. With system animations enabled, look for a gentle eastward breeze in the canopy and grass. Fell the tree. Chips should scatter at the cut and nearby plants should bend as the crown lands. Limb and buck the fallen tree. Check for a stump and two logs, then reload and check that both persist. Repeat with reduced motion enabled. The harvest should appear immediately and vegetation should stay still.

The vertex shader in src/scene3d-wind.ts shares a travelling gust across vegetation and tracks the latest impact. It uses the existing ambient redraw interval and adds no textures or geometry. The motion affects rendering only. Picking and shadows use resting geometry.

To reproduce the four 1440 × 980 Chromium review frames under test-results, run from the repository root after installation

```powershell
$env:CABIN_WIND_REVIEW = '1'
npm.cmd test -- tests/map-effects.spec.ts -g 'woodland motion review'
```

The capture checks browser errors and records standing, falling, felled and bucked states. It covers the starting daylight view. Dusk, alternate bearings and hardware frame costs still need visual and performance review.
