# Textured log demonstration

Run from the repository root with Node 24.13 or later.

```powershell
npm.cmd run play
```

Open [the art preview](http://127.0.0.1:43187/?prototype=art). Inspect a loose log or stack on the map. The preview uses actual log stock, including the isolated logs scattered in the outer woodland. Rotate and zoom to compare the furrowed bark with the lighter end grain. Click a log to select its plot. Reload and repeat. Block the log GLB request in browser developer tools and reload to check that the original procedural logs remain usable. The ordinary game does not request this asset.

The preview replaces loose log piles only. Cabin delivery piles, the carried log and brief construction effects still use the existing models. As before, a pile shows at most six pieces and the interface gives the exact count.

## Source and export

The editable source is [the log generator](../scripts/make-log.mjs). The geometry and all three embedded maps are original to The Cabin and generated from mathematical functions. No third-party imagery, model or attribution is required for this asset. The generator uses the project's locked Three.js dependency and Node's built-in compression library. With dependencies installed, regenerate and rebuild from the repository root.

```powershell
node scripts/make-log.mjs
npm.cmd run build
```

Edit the trunk profile, bark, cut ends and surface maps in the generator and commit the regenerated [GLB](../src/art/log.glb) alongside it. The GLB also imports directly into Blender for inspection. A billet runs along local Z, is 0.32 tiles long and approximately 0.12 tiles across, with its origin centred on the ground. The atlas uses sRGB base colour, tangent-space normals and linear roughness in the green channel. The material is nonmetallic.

## Adding static models

Export a self-contained glTF 2.0 binary with embedded textures and no external decoder requirements. Use one unit per tile, Y up and Z south in the exported file. Import the GLB as a URL so the build emits a content-hashed asset. Keep a procedural fallback in the scene until the model loads. The page model helper owns the template until final page exit, including late arrivals and browser back/forward cache restores. Clone static placements, attach tile metadata to pickable meshes where needed, and invalidate the scene after asynchronous changes. Remove placements without disposing their shared geometry or maps. For manually managed templates, call the model disposal helper once all placements are retired.

## Loading and recovery

From the repository root, run `npm.cmd run play` and open
[the detailed clearing](http://127.0.0.1:43187/?prototype=art). In browser developer
tools block requests matching `*log-*.glb`, then reload. The header reports the
fallback and the original logs remain selectable. Unblock the request and choose
**Retry artwork**. The detailed logs should appear without losing the current
view. The same control retries failed woodland and homestead images. While the
homestead atlas is unavailable the cabin and rack share a plain timber surface.
Ordinary campaigns use the woodland atlas and skip the homestead atlas and log GLB.

## Transfer and memory review

The generator now chooses a lossless PNG predictor per row. The log GLB shrank
from 2,300,136 to 2,085,516 bytes (9.3%). Placements clone a single template and
share its geometry, materials and textures. Successful assets stay installed on
retry. Serve content-hashed art with a long cache lifetime.

One local Windows Chromium software-rendered run at 1440 × 980, Medium, measured
3,500,905 transferred bytes across the three assets cold and zero on a cached
second visit. The loading notice cleared after 3.26 s and 3.29 s respectively.
Loopback timing includes browser startup work on the scene and test polling.
This sample demonstrates transfer savings, with no measurable latency benefit.
Across four cycles of Overview, Cabin, Woodland and Logs, renderer counts stayed
at 235 geometries and 21 textures. After forced collection the JavaScript heap
went from 8.65 to 8.76 MB. These counts do not measure total GPU memory.

To repeat from the repository root with dependencies and Playwright Chromium
installed, run the following. The review serves the built files with cacheable
art on a temporary loopback port and writes four views under `.playwright/`.

```powershell
npm.cmd run build
$env:CABIN_LOAD_REVIEW = '1'
try { npm.cmd test -- art-loading.spec.ts -g measure --workers=1 }
finally { Remove-Item Env:CABIN_LOAD_REVIEW }
```
