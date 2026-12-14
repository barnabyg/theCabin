# Artwork in First winter

Both rule sets and resumed campaigns use the same Three.js scene. Old comparison bookmarks now open the ordinary game, including its real Save and Restart controls. Use a separate browser profile for disposable play.

## Check a change

From the repository root with Node 24.13 or later run

```powershell
npm.cmd run play
```

Open [quick rules](http://127.0.0.1:43187/?rules=quick). Compare the cabin card with its placement preview. Rotate the footprint, reserve it, then fell and process the tree at I9. Carry a log to the site. Save and reload. The orientation, delivered pile and remaining stock should persist. Switch Graphics, rotate with Q/E and zoom. The same plots should remain selectable with mouse and keyboard.

Use the [Firefox comparison procedure](graphics-review.md) for the six construction stages through thaw. Compare with the [approved campaign views](graphics-review.jpg) and the [art direction](art-direction.md). Check labels, entrances, material counts and silhouettes before judging surface detail.

## Where to edit

Files below are in [src](../src/). Edit the deterministic generators. The browser builds the meshes and canvas textures at runtime. Use tiles, Y up and positive Z south. Keep the existing anchor, footprint and picking tile when changing a silhouette.

| Surface                                                   | Source and review                                                                                                                                                                                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cabin, cutaway, blueprint, construction piles             | scene3d-models and scene3d-world use the saved stage and facing. Check [both orientations](cabin-review/README.md).                                                                                                                        |
| Tent, campfire, well, pantry, covered woodpile and garden | scene3d-shelters and scene3d-garden supply [shelters](shelter-review/README.md), [crops and supplies](garden-review/README.md).                                                                                                            |
| Placement, building cards and pack pictures               | scene3d-ghost and scene3d-pictures reuse finished buildings and stock geometry. Preserve validity tints, obstruction marks and accessible labels.                                                                                          |
| Timber, split fuel, stone, food, water and hides          | scene3d-models, log-layout, scene3d-garden and scene3d-fur cover [loose and carried stock](raw-materials.md) and [rack, ground and carried fur](fur-review/README.md). Keep contact marks aligned.                                         |
| Settler, tools, loads and work                            | scene3d-rig, settler-walk and settler-labour animate the [settler](settler-review/README.md). Check hand contact and reduced motion.                                                                                                       |
| Woodland, banks, river and weather                        | scene3d-timber, oak, foliage, ground, terrain, river and water modules share the seasonal look. Check [leaf fall, ice and thaw](season-review/README.md).                                                                                  |
| Light and motion                                          | The light, environment, weather, wind, snow, tracks and effects modules handle shadows, reflections, precipitation, smoke, fire, movement and work feedback. Check [lighting](lighting-review.md) and [effects](effects-review/README.md). |

The sample cabin shell, rack, forced grove, bank scatter and imported loose log were separate demonstrations. Production models cover construction, cutaways, seasonal changes and carried stock. The [historical GLB example](https://github.com/barnabyg/theCabin/blob/8d19764/docs/textured-models.md) retains its generator and import instructions in Git history. For new authored geometry prefer self-contained GLB and commit editable sources, export steps and rights records.

## Rights and packaging

The procedural visuals are original project work. The only shipped image is the [woodland atlas](woodland-sample.md), generated with OpenAI from text without third-party reference images and included for redistribution with the game. Keep the four quadrants in order. The generated concept sheet is documentation only. No external model or texture credit is required. Three.js uses the MIT licence. Keep the generated dist/three-LICENSE.txt notice when redistributing the renderer. Record creator, permission, attribution and modifications before introducing external artwork.

For release verification use a fresh checkout. Run `npm.cmd ci`, `npm.cmd run build` and `npm.cmd pack --dry-run`. The source package includes the generators, woodland JPEG, six existing seasonal audio clips, the eight wildlife recordings and the thirteen wind and river recordings. The build emits hashed media under dist/art. Publish a clean build because an older output directory can contain stale files.

### Wildlife recordings

Eight wildlife calls in `src/art/wildlife-*.mp3` are public-domain or CC0 recordings from Wikimedia Commons, about 410 KB together. Each licence was checked on its file page in December 2026. Every clip was edited the same way: trimmed to the span shown, mixed to mono, high-passed at 150 Hz, loudness-normalised to −20 LUFS, faded in over 0.3 s and out over 0.6 s, and encoded as 48 kbit/s, 22.05 kHz MP3 without metadata. Cicadas, katydids, the barred owl, woodpecker drumming and passenger pigeons are synthesised in `src/wildlife-sounds.ts`. The sunset warning, `sunset-howl`, plays the first 5 s of `wildlife-wolves.mp3` with a 1 s fade-out at play time; the file itself is unchanged. The autumn season cue has no recording: it is synthesised in `src/season-sounds.ts`.

| File                             | Species and source                                                                                                                         | Creator                        | Licence                      | Span      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ---------------------------- | --------- |
| wildlife-robin.mp3               | American robin (dawn chorus), [American Robin.ogg](https://commons.wikimedia.org/wiki/File:American_Robin.ogg)                             | G. McGrane                     | Public domain (PD-self)      | 4–12 s    |
| wildlife-cardinal.mp3            | Northern cardinal, [Northern Cardinal.ogg](https://commons.wikimedia.org/wiki/File:Northern_Cardinal.ogg)                                  | G. McGrane                     | Public domain (PD-self)      | 34–42 s   |
| wildlife-blue-jay.mp3            | Blue jay, [Blue Jay.ogg](https://commons.wikimedia.org/wiki/File:Blue_Jay.ogg)                                                             | G. McGrane                     | Public domain (PD-self)      | 0.3–5.8 s |
| wildlife-pileated-woodpecker.mp3 | Pileated woodpecker call, [Pileated Woodpecker.ogg](https://commons.wikimedia.org/wiki/File:Pileated_Woodpecker.ogg)                       | G. McGrane                     | Public domain (PD-self)      | 4–12 s    |
| wildlife-whip-poor-will.mp3      | Eastern whip-poor-will, [Whip-poor-will.ogg](https://commons.wikimedia.org/wiki/File:Whip-poor-will.ogg)                                   | G. McGrane                     | Public domain (PD-self)      | 5–13 s    |
| wildlife-geese.mp3               | Canada geese, [Geese Honking (distant).ogg](https://commons.wikimedia.org/wiki/File:Geese_Honking_(distant).ogg)                           | U.S. Fish and Wildlife Service | Public domain (PD-USGov-FWS) | whole     |
| wildlife-wolves.mp3              | Gray wolves, [Wolf howls.ogg](https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg)                                                      | U.S. Fish and Wildlife Service | Public domain (PD-USGov-FWS) | 0–12 s    |
| wildlife-spring-peepers.mp3      | Spring peepers, [Spring Peeper (Pseudacris crucifer).ogg](https://commons.wikimedia.org/wiki/File:Spring_Peeper_(Pseudacris_crucifer).ogg) | Don Becker                     | CC0 1.0                      | 8–18 s    |

### Wind and river recordings

The wind and river beds in `src/art/wind-*.mp3` and `src/art/river.mp3` are cut from three CC0 or public-domain field recordings, about 500 KB together. Each licence was checked on its source page in December 2026. The Freesound originals need an account to download, so the clips are cut from Freesound's public 128 kbit/s MP3 previews of the same CC0 sounds. Every clip was edited the same way as the wildlife: trimmed to the span shown, mixed to mono, high-passed at 150 Hz, loudness-normalised to −20 LUFS and encoded as 48 kbit/s, 22.05 kHz MP3 without metadata. Gusts fade in over 0.4 s and out over 1 s. The base loops and the river have no fades: the last second (river: last 2 s) of each span is crossfaded with equal power into its start, so the clip loops without a seam. The bare-branch base is also low-passed at 2.5 kHz to remove faint birdsong. Each gust is a separate rise and fall in the recording, chosen where a spectral scan found no birdsong.

| File                         | Source                                                                                                                                  | Creator    | Licence                 | Span                                                                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ----------------------- | ------------------------------------------------------------------- |
| river.mp3                    | Small creek in Webster, New York, [Forest lawn creek.ogg](https://commons.wikimedia.org/wiki/File:Forest_lawn_creek.ogg)                | Dsw4       | Public domain (PD-self) | 69–91.9 s, looped                                                   |
| wind-leaves-base.mp3         | Wind in backyard trees in spring, Maine, [Wind in Trees](https://freesound.org/people/bone666138/sounds/520183/)                        | bone666138 | CC0 1.0                 | 200–207 s, looped                                                   |
| wind-leaves-gust-1.mp3 to -5 | Same recording                                                                                                                          | bone666138 | CC0 1.0                 | 116.75–122.25, 109.5–114.5, 306.75–311.75, 27.5–32.5, 332.5–337.5 s |
| wind-bare-base.mp3           | Winter wind in bare trees, Toronto, [Wind winter trees variable gusts 70km mono clean](https://freesound.org/people/TRP/sounds/574565/) | TRP        | CC0 1.0                 | 94.5–100.9 s, looped                                                |
| wind-bare-gust-1.mp3 to -5   | Same recording                                                                                                                          | TRP        | CC0 1.0                 | 4.5–9.5, 84.75–90.25, 115.5–120.5, 240.75–245.75, 197–202 s         |

## Quality and fallbacks

| Graphics | Detail range (tiles) | Ground resolution | Shadow map cap | Pixel ratio cap |
| -------- | -------------------: | ----------------: | -------------: | --------------: |
| Medium   |                   10 |               128 |   contact only |               1 |
| High     |                   17 |               256 |           2048 |             1.5 |
| Ultra    |                   26 |               512 |           4096 |               2 |

[Distance detail](distance-detail.md) also responds to zoom. Higher presets increase cover and rain density. The preference is stored separately from saves. Software rendering uses half resolution, simpler background trees and at most 1024 shadow texels per side. Devices without suitable floating-point targets keep sky reflections. If the atlas fails, procedural trees, ground and water remain playable. Restore connectivity and choose **Retry artwork**. Selection should persist.

## Migration evidence for #179

I repeated the 36 Firefox views from [#178](graphics-review.md) on the same PC and compared decoded pixels with the original full-resolution captures. Of the 36 PNGs, 24 matched byte for byte. Ten differed by at most one level per colour channel. In the two remaining Medium rain views, differences were confined to the **Show panels** button background. The scene matched in both. The existing comparison sheet therefore still represents the game.

A clean install from the staged source and a separate install from the unpacked npm archive using the repository lockfile produced byte-identical static files. Both included the Three.js notice. The archive contained the woodland JPEG and six MP3s, with no sample atlas or log model. Legacy gravel-bar saves continued building and clearing. Blocking the woodland request kept the map usable, and retry restored the artwork without losing selection.
