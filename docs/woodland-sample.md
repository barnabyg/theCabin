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

This is a leafy daylight sample. Seasonal canopy changes, replacement felling effects, distant forests, moving foliage and the water renderer remain outside this demonstration. The ordinary game skips the atlas. If its request fails the preview keeps the original woodland.
