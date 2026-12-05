# Garden and supply review

From the repository root with Node 24.13 or later and npm installed, run

```powershell
npm.cmd run play
```

Open [quick rules](http://127.0.0.1:43187/?rules=quick) in a fresh browser profile to keep your campaign separate.

1. Walk to U11, go to town, buy a turnip seed and return. Prepare a garden on M11 and sow it. A tally stick marks the sown bed before leaves emerge.
2. Fill the watering can at L12. Carry it to M11 and water the bed. The soil darkens. Rest overnight, save and reload. The seedling and moist soil should persist. Turn the camera with Q/E and zoom with the wheel.
3. Keep the bed watered weekly until day 45 of growth. Lift the roots. The leaves and tally disappear and a basket sits on the ridges. Take food to a completed pantry, store it and reload. Check the reserve count and withdraw a portion. The carried basket should now contain less than a two-portion load.

For a faster review the browser test below stages growth, harvest and pantry storage in disposable saves. The seasonal gallery deliberately shows several ages together, including mature squash from older campaigns.

## What the models show

- A prepared or harvested bed has three bare ridges. Sowing adds a notched marker. Seedlings develop folded leaves and larger crowns with growing days. Freshly watered earth has small highlights. Moist earth stays dark until it dries. Snow covers soil and boards more heavily than leaves and produce.
- Turnips develop pale roots with purple shoulders and yield eight portions at 45 days. Squash develops broad leaves and ribbed fruit that turns orange at 100 days and yields twelve portions. The autumn merchant offers only turnip seed.
- Harvested and purchased food share one count. A wicker basket shows up to eight representative vegetables. The carried basket shows one or two. Exact quantities remain in the interface. The game keeps neither a harvested variety nor a separate spent-bed state.
- The hooped drinking pail shows up to four drinks. The spouted watering can shows up to two measures. The same vessels change fill level on the ground and in hand. Empty loads disappear. Pantry reserves use the building's storage state.
- The permanent pack holds the existing work tools and cooking pot. The standard pack gains brass buckles and flap stitching. Tools remain automatic. No equipment, crop rules or save fields were added.

The original procedural source is [scene3d-garden.ts](../../src/scene3d-garden.ts). It builds deterministic coloured faces directly at runtime, with no imported artwork or separate export. Positions are relative to the plot centre or the carried object's base. One tile is about 2 m, Y points up and positive Z points south.

## Review captures

[Autumn at clearing distance](autumn-1.2-12.jpg) · [Autumn close](autumn-0-4.jpg) · [Winter dusk from the side](winter-1.2-4.jpg)

In the front view the back row shows sown, watered and mature turnips. The front row shows squash, a harvested bed and loose supplies. The winter view keeps produce visible through snow.

Windows, Edge, RTX 4090 via D3D11, 1440 × 980. Each run rotates the camera for 180 animation-frame intervals after 30 warmup frames. Navigation duration measures the save reload and excludes later lazy work. These samples cover one machine.

| Scene           | Navigation | Mean fps | Median interval | 95th percentile |
| --------------- | ---------: | -------: | --------------: | --------------: |
| Autumn daylight |     557 ms |      114 |          8.3 ms |          8.6 ms |
| Winter dusk     |     651 ms |      120 |          8.3 ms |          8.4 ms |

After installing dependencies and the Playwright Chromium browser, regenerate both bearings at both distances under `.playwright/garden` with the following command sequence. The log identifies the renderer. Chromium may select software rendering.

```powershell
$env:CABIN_GARDEN_REVIEW = '1'
try { npm.cmd test -- garden-art.spec.ts --workers=1 }
finally { Remove-Item Env:CABIN_GARDEN_REVIEW }
```
