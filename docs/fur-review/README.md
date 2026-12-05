# Trapline and fur review

From the repository root with Node.js 24.13 or later, run

```powershell
npm.cmd run play
```

Open [First winter](http://127.0.0.1:43187/) in a fresh browser profile. Use the wheel to inspect the rail on the riverbank at N12 and Q/E to turn.

1. Carry both starting food portions to N12. The rail still holds a hide and the map reads **TRAPLINE · FUR READY**. Selecting N12 by keyboard announces availability. Collection is disabled while the pack is full.
2. Set down the food and collect the fur. The rail stays in place, empty. Look for the dark paws and pale tail draped over the settler’s arms. Walk to N11 and put the fur down. Save and reload. The ground hide should remain and the rail should still be empty.
3. Rest until tomorrow. The rail should hold a new hide while yesterday’s remains on N11. Pick up the old one, take it to U11, walk to town and sell it for three coins. The new hide remains available.
4. If a pantry occupies N12, check that both pantry withdrawal and collection remain available when the pack has room. The rail stands on the south-west edge. Field Notes gives the exact stock count even when several dropped hides share one illustration.

## Captures

[Autumn detail](autumn-0-0.9.jpg) · [Winter dusk from the side](winter-dusk-1.1-0.9.jpg) · [Clearing view](autumn-0-12.jpg) · [Carried](carried.jpg) · [Dropped](dropped.jpg)

## Artwork

[The generator](../../src/scene3d-fur.ts) builds original geometry at runtime. No external artwork, separate export or attribution is required. Dimensions are in tiles, Y points up and positive Z points south. The rail pivots at ground level between the posts. The ground pose centres on the hide, nose north. The carried pose uses the torso origin.

The same cross sections describe all three poses. Short underfur and longer guard hairs follow the muzzle, limbs and brush. At distance, the renderer reuses a simpler silhouette without individual hairs. The comparison prototype retains its historical rack. Collection and reset use the existing campaign state and save format.

## Reproduce

With dependencies installed, run the following from the repository root. Playwright writes captures under `test-results` and prints navigation and camera timings. The automated scenarios also cover a pantry at N12 and a merchant sale after reload.

```powershell
$env:CABIN_FUR_REVIEW = '1'
try { npm.cmd test -- fur.spec trapline-pantry --workers=1 }
finally { Remove-Item Env:CABIN_FUR_REVIEW }
```

## Measured review

On Windows with Edge, an NVIDIA RTX 4090 using D3D11 and a 1440 × 980 viewport, the autumn and winter dusk runs averaged 119 and 120 fps. Both had 8.3 ms median and 8.4 ms 95th-percentile animation-frame intervals. Navigation took 518 and 552 ms respectively. Each sample rotated the camera for 180 intervals after warming up. A busier run averaged 92 fps in both scenes. These figures cover this machine and include the rest of the clearing. The default Playwright browser may use software rendering.
