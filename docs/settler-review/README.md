# Settler review

[Daylight portrait](portrait.jpg) · [Walking](walk.jpg) · [Carrying a hide](carry.jpg) · [Dusk](dusk.jpg) · [Clearing](clearing.jpg)

## Playable check

From the repository root with Node.js 24.13 or later and npm, run

```powershell
npm.cmd run play
```

Open [First winter](http://127.0.0.1:43187/) in a fresh browser profile. Leave system animation enabled. Zoom towards the settler at L11 with the wheel, turn with Q/E and tilt with R/F. The face, waistcoat, boot cuffs and pack should resolve at close range. At rest the head turns slightly and the chest moves.

Walk east one tile, then back. The settler should turn, alternate planted boots and settle with both soles down. Select another plot, then click the figure. Field Notes should return to the occupied plot. Walk to N12, collect the fur and walk north. The hide should follow the arms and the tool pack should stay on the back.

Enable reduced motion and repeat. The figure should face the destination and appear there immediately, without footsteps, idle movement or a work swing. The load and actions remain available.

## Source and motion

The playable figure and both comparison views share the original procedural model from the homestead sample. Edit the cross sections, facial features, seams, pack and deterministic fabric and leather textures in `src/settler.ts`. The game generates these directly with Three.js. No external assets or separate export are needed.

The root is on the floor and faces positive Z. Y points up. One authored centimetre is 0.00335 tiles. The hat reaches about 1.78 m above the soles. The head turns at the neck, arms pivot at the shoulders and the pack follows the torso. The same joint mounts accept simpler geometry beyond the active graphics preset’s detail range.

In `src/settler-walk.ts` each planted boot moves backwards relative to the body at travel speed during a steady stride. The other boot lifts and swings forward. Hip and knee angles follow the desired ankle position and the ankle keeps the sole level. The stride shortens at starts and stops. Long trips speed up to keep pace with orders. Feet follow the interpolated floor height between plots, so they do not conform to individual rocks or stair edges.

## Carrying and transfers

![Two bearings each for food, hide, log, mixed stone and split wood, and water](loads.jpg)

With the same launch command above, collect the hide at N12, then gather and pick up river stone at Q12. Check both pieces remain visible when walking and turning. Set down the load. The clock and pack should update immediately while the figure crouches and releases the goods once. With reduced motion the ground and hands should change immediately too.

The named left and right palm sockets in `src/scene3d-models.ts` sit inside the shoulder pivots, independent of artwork detail. Replacement arms should put the palm centre 57 cm below and 4 cm forward of the shoulder. The carried goods mount follows their midpoint and stays upright. The log uses that midpoint for its near end and keeps the trailing end on the floor. The transfer exchanges the displayed plot stock and load together halfway through the gesture. Piles retain their plot layout, so the transfer can span a gap between the hands and the pile. Fingers do not articulate separately.

To reproduce the paired views and camera sweep with Edge, run from the repository root after installing dependencies. A single worker keeps browser measurements separate.

```powershell
$env:CABIN_CARRY_REVIEW = '1'
try { npm.cmd test -- carry.spec.ts --workers=1 --output .playwright/carry }
finally { Remove-Item Env:CABIN_CARRY_REVIEW }
```

The review covers two bearings and two distances in daylight and winter dusk. The image above crops the daylight close views. At 1440 × 980 on Windows with Edge and an RTX 4090 using D3D11, rotating around the mixed load averaged 120 fps in both conditions over 120 intervals after warmup. Median and 95th percentile intervals were 8.3 and 8.5 ms in both runs. Navigation took 693 and 714 ms respectively with potential cache reuse.

## Repeatable review

With dependencies installed and Microsoft Edge available, run from the repository root. Use a single worker to avoid competing camera sweeps.

```powershell
$env:CABIN_SETTLER_REVIEW = '1'
try { npm.cmd test -- settler-motion.spec.ts --workers=1 --output .playwright/settler }
finally { Remove-Item Env:CABIN_SETTLER_REVIEW }
```

The review captures front and side views at two distances in daylight and dusk, portraits, a walking frame and a carried hide. It measures 180 camera rotation intervals after warmup. Navigation duration includes the save reload and may use cached resources. The automated checks also measure planted soles through a full stride at both detail levels, click the moving character’s plot after stopping and switch motion preferences during travel.

On Windows with Edge, an RTX 4090 using D3D11 and a 1440 × 980 viewport, daylight and dusk both averaged 120 fps. Both had an 8.3 ms median interval. Both had an 8.5 ms 95th percentile. Navigation took 641 and 633 ms respectively. A concurrent run averaged 104 and 88 fps. These browser measurements cover this machine only.
