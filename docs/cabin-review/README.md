# Cabin construction review

From the repository root with Node 24.13 or later, run

```powershell
npm.cmd run play
```

Open the [ordinary cabin in the disposable clearing](http://127.0.0.1:43187/?prototype=original&shot=Cabin&time=noon).
Rotate with Q/E, zoom with the wheel and switch to dusk. Walk into N10 and back out.
The front wall should drop away inside and return with the strapped plank door outside.

For construction, use a fresh browser profile at [quick rules](http://127.0.0.1:43187/?rules=quick).
Preview at Q10, press R twice and reserve the south-facing site. Carry four logs from I9 and O7
and two stone from J10. Follow the build actions. Save after raising the walls and reload.
The jambs and remaining piles should persist. Rafters and shingles follow, then daub, door
hardware and the masonry stack. Repeat facing east to check doorway access.

## Matched captures

| Light | Front                                             | Side                                                  |
| ----- | ------------------------------------------------- | ----------------------------------------------------- |
| Noon  | [Clearing](noon-0-14.jpg) · [Close](noon-0-5.jpg) | [Clearing](noon-1.3-14.jpg) · [Close](noon-1.3-5.jpg) |
| Dusk  | [Clearing](dusk-0-14.jpg) · [Close](dusk-0-5.jpg) | [Clearing](dusk-1.3-14.jpg) · [Close](dusk-1.3-5.jpg) |

The chimney courses and projecting corners remain visible from the side. The door hardware
is easier to distinguish at noon. The roof and wall surfaces still look smoother than the reference.
These are ordinary procedural models. The separate prototype exterior remains available for comparison.

Headless Chromium, Windows, SwiftShader software WebGL, 1440 × 980 viewport.
Navigation took 1.68 s at noon and 1.77 s at dusk. Across 30 animation frame intervals
while rotating the close view, median / 95th percentile were 66.6 / 66.7 ms at noon
and 50 / 66.7 ms at dusk. These single runs do not establish hardware GPU performance.

## Source

The original procedural geometry in `src/scene3d-models.ts` builds directly at runtime.
No external assets or export step are required. The north-west plot corner anchors the
south-facing model in tiles, Y up and positive Z south. The east-facing transform rotates
all parts together. Both recipes use their saved stage and worked minutes.
