# Weather, tracks and hearths

From the repository root with Node 24.13 or newer, launch the game with one command.

```powershell
npm.cmd run play
```

Open the printed local address. In a fresh First winter game, walk from L11 to M11 and back several times. Zoom in behind the settler. Alternating heel and toe impressions should fade within 24 seconds. The broader disturbed strip should darken with traffic and disappear within three minutes of disuse. These are real seconds. Reloading clears the trail. The renderer retains at most 384 impressions in one instanced draw. It projects them onto the clearing floor, so raised floors hide them.

On campaign day 36, compare the rain and damp ground with the following clear morning. Rain stays still with reduced motion or software rendering. With motion enabled, watch the sky change as work uses the last daylight and rest returns the sun to the east. Reduced motion applies the final lighting immediately.

In a completed cabin, add firewood and light the hearth. Inside, look for warm light at the burning log. Outside, look for chimney smoke and a brighter doorway near dusk. Reduced motion suppresses smoke and flicker. An unlit hearth should contribute neither smoke nor light.

## Review captures

[Fresh prints](tracks-2.jpg) · [Clearing distance](tracks-8.jpg) · [Rain](rain.jpg) · [Interior](inside.jpg) · [Dusk](dusk.jpg)

These are Chromium game captures from the focused tests. To reproduce the staged scenes without playing through the campaign, run the following from the repository root with Playwright Chromium installed.

```powershell
$env:CABIN_TRACK_REVIEW = '1'
try { npm.cmd test -- homestead-effects map-effects map-seasons }
finally { Remove-Item Env:CABIN_TRACK_REVIEW }
```

Find the JPEGs under test-results. The impressions and rain are generated in the scene shaders from tile coordinates. No external art or export step is involved. The captures establish appearance on the test renderer. Supported-device frame rates, loading and memory still need the hardware review in #178.
