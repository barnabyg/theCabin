import { tools } from "./labour-sounds";
import type { SceneLook } from "./scene3d-look";
import { defineSound, playSound } from "./sound";
import type { Labour } from "./world";

// Quiet footsteps for each walk, made in code like the other labour sounds. The ground follows
// the season the scene shows, and a load slows the steps and gives each a heavier footfall.

type Ground = "grass" | "leaves" | "mud" | "snow";
const grounds: Record<SceneLook["season"], Ground> = {
  None: "grass",
  Spring: "grass",
  Summer: "grass",
  Autumn: "leaves",
  Winter: "snow",
  Thaw: "mud",
};

type Tools = ReturnType<typeof tools>;
/** One footfall on each ground, kept low in the mix. */
const tread: Record<Ground, (draw: Tools, at: number) => void> = {
  grass: ({ burst }, at) => {
    burst(at, 0.08, "lowpass", 700, 0.08);
    burst(at + 0.02, 0.06, "highpass", 2600, 0.03);
  },
  leaves: ({ burst }, at) => {
    burst(at, 0.1, "bandpass", 1500, 0.06);
    for (let i = 0; i < 4; i++)
      burst(at + i * 0.025 + Math.random() * 0.015, 0.02, "highpass", 3800, 0.05);
  },
  mud: ({ burst, knock }, at) => {
    knock(at, 130, 70, 0.12, 0.07);
    burst(at + 0.03, 0.16, "lowpass", 420, 0.08);
  },
  snow: ({ burst }, at) => {
    for (let i = 0; i < 5; i++)
      burst(at + i * 0.022 + Math.random() * 0.01, 0.04, "bandpass", 1900, 0.04);
  },
};

for (const ground of Object.keys(tread) as Ground[])
  for (const loaded of [false, true])
    defineSound(footstepSound(ground, loaded), "labour", (audio, t, out, hit) => {
      const draw = tools(audio, out, { ...hit, pitch: hit.pitch * (loaded ? 0.85 : 1) });
      // A short run of steps; a load makes them slower and adds the weight of each footfall.
      const steps = loaded ? 3 : 4;
      const gap = loaded ? 0.72 : 0.48;
      for (let i = 0; i < steps; i++) {
        const at = t + i * gap + Math.random() * 0.04;
        tread[ground](draw, at);
        if (loaded) draw.knock(at, 95, 50, 0.14, 0.09);
      }
      return steps * gap;
    });

function footstepSound(ground: Ground, loaded: boolean) {
  return `footsteps-${ground}${loaded ? "-loaded" : ""}`;
}

let ground: Ground = "grass";
/** The scene's season sets the ground underfoot. */
export function setFootingSeason(season: SceneLook["season"]) {
  ground = grounds[season];
}

/** Play a walk's footsteps at the settler, heavier while carrying a load. */
export function playFootsteps(walk: Labour, loaded: boolean) {
  playSound(footstepSound(ground, loaded), {
    at: { x: walk.tile.x + 0.5, z: walk.tile.y + 0.5 },
  });
}
