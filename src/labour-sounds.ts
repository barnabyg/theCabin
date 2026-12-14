import { defineSound, type Hit, playSound } from "./sound";
import type { BuildStage, Labour, LabourKind, Material } from "./world";

// Short synthesised labour sounds, so the game ships no extra audio files. Each registers a
// stable name in the labour group; `labourSounds` maps a labour event to its named strikes.

let noise: AudioBuffer | undefined;
function white(audio: AudioContext) {
  if (noise?.sampleRate === audio.sampleRate) return noise;
  noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

// A filtered noise burst with a fast attack and an exponential decay.
function burst(
  audio: AudioContext,
  out: AudioNode,
  at: number,
  length: number,
  filter: BiquadFilterType,
  frequency: number,
  peak: number,
) {
  const source = audio.createBufferSource();
  source.buffer = white(audio);
  const shape = audio.createBiquadFilter();
  shape.type = filter;
  shape.frequency.value = frequency;
  shape.Q.value = 1.2;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(shape).connect(gain).connect(out);
  source.start(at, Math.random() * 0.5, length + 0.05);
}

// A pitched knock that drops in frequency, for wood landing on wood or ground.
function knock(
  audio: AudioContext,
  out: AudioNode,
  at: number,
  from: number,
  to: number,
  length: number,
  peak: number,
) {
  const tone = audio.createOscillator();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(to, at + length);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  tone.connect(gain).connect(out);
  tone.start(at);
  tone.stop(at + length + 0.02);
}

// A struck metal partial: a sine at a fixed pitch that rings out.
function ring(
  audio: AudioContext,
  out: AudioNode,
  at: number,
  hz: number,
  length: number,
  peak: number,
) {
  const tone = audio.createOscillator();
  tone.frequency.value = hz;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  tone.connect(gain).connect(out);
  tone.start(at);
  tone.stop(at + length + 0.02);
}

// A slow wooden creak: a buzzing tone that wavers in pitch through a resonant filter.
function creak(
  audio: AudioContext,
  out: AudioNode,
  at: number,
  hz: number,
  length: number,
  peak: number,
) {
  const tone = audio.createOscillator();
  tone.type = "sawtooth";
  tone.frequency.setValueAtTime(hz, at);
  for (let i = 1; i <= 6; i++)
    tone.frequency.linearRampToValueAtTime(
      hz * (1 + (Math.random() - 0.4) * 0.3),
      at + (length * i) / 6,
    );
  const shape = audio.createBiquadFilter();
  shape.type = "bandpass";
  shape.frequency.value = hz * 4;
  shape.Q.value = 6;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + length * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  tone.connect(shape).connect(gain).connect(out);
  tone.start(at);
  tone.stop(at + length + 0.02);
}

// A struck bell: inharmonic sine partials that ring and fade, the upper ones sooner.
function bell(
  audio: AudioContext,
  out: AudioNode,
  at: number,
  hz: number,
  length: number,
  peak: number,
) {
  for (const [ratio, level] of [
    [0.5, 0.6],
    [1, 1],
    [1.19, 0.5],
    [1.5, 0.35],
    [2.0, 0.3],
    [2.74, 0.15],
  ]) {
    const tone = audio.createOscillator();
    tone.frequency.value = hz * ratio;
    const gain = audio.createGain();
    const end = at + length / ratio;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak * level, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    tone.connect(gain).connect(out);
    tone.start(at);
    tone.stop(end + 0.02);
  }
}

/** Draws noise, knocks, rings, creaks and bells into one output, with this hit's pitch applied. */
export function tools(audio: AudioContext, out: AudioNode, { pitch }: Hit) {
  return {
    burst: (at: number, length: number, filter: BiquadFilterType, hz: number, peak: number) =>
      burst(audio, out, at, length, filter, hz * pitch, peak),
    knock: (at: number, from: number, to: number, length: number, peak: number) =>
      knock(audio, out, at, from * pitch, to * pitch, length, peak),
    ring: (at: number, hz: number, length: number, peak: number) =>
      ring(audio, out, at, hz * pitch, length, peak),
    creak: (at: number, hz: number, length: number, peak: number) =>
      creak(audio, out, at, hz * pitch, length, peak),
    bell: (at: number, hz: number, length: number, peak: number) =>
      bell(audio, out, at, hz * pitch, length, peak),
  };
}

defineSound("axe-fell", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  for (const [i, at] of [0, 0.22, 0.44].entries()) {
    burst(t + at, 0.09, "bandpass", 1300 - i * 120, 0.5);
    knock(t + at, 220, 110, 0.12, 0.35);
  }
  // The trunk lands as the tipping animation ends.
  burst(t + 0.62, 0.45, "lowpass", 380, 0.6);
  knock(t + 0.62, 90, 45, 0.4, 0.5);
  return 1.1;
});
defineSound("maul-split", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  burst(t, 0.06, "highpass", 2200, 0.6);
  knock(t, 520, 260, 0.1, 0.3);
  knock(t + 0.12, 380, 300, 0.06, 0.15);
  return 0.2;
});
defineSound("axe-buck", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Two short axe cuts into a limb, then the branch snaps and its twigs crackle.
  for (const at of [0, 0.16]) {
    burst(t + at, 0.05, "bandpass", 1600, 0.45);
    knock(t + at, 300, 170, 0.07, 0.25);
  }
  burst(t + 0.34, 0.04, "highpass", 2600, 0.55);
  knock(t + 0.34, 700, 380, 0.05, 0.2);
  for (let i = 0; i < 4; i++)
    burst(t + 0.38 + i * 0.035 + Math.random() * 0.02, 0.02, "highpass", 3400, 0.18);
  return 0.55;
});
defineSound("spade-stump", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // The spade bites soil with a gritty scrape.
  burst(t, 0.16, "bandpass", 900, 0.4);
  knock(t, 160, 110, 0.06, 0.2);
  // Roots tear in fibrous rips, then the stump gives with a dull crack.
  for (let i = 0; i < 5; i++)
    burst(t + 0.22 + i * 0.05 + Math.random() * 0.03, 0.05, "bandpass", 1200 + i * 120, 0.22);
  burst(t + 0.55, 0.05, "highpass", 1800, 0.5);
  knock(t + 0.55, 240, 90, 0.2, 0.4);
  return 0.8;
});
defineSound("pickaxe-on-rock", "labour", (audio, t, out, hit) => {
  const { burst, ring } = tools(audio, out, hit);
  // Steel rings on stone, then broken chips patter down.
  burst(t, 0.02, "highpass", 3000, 0.5);
  ring(t, 2350, 0.35, 0.18);
  ring(t, 3720, 0.22, 0.1);
  ring(t, 5100, 0.12, 0.05);
  for (let i = 0; i < 6; i++)
    burst(t + 0.12 + i * 0.045 + Math.random() * 0.03, 0.015, "bandpass", 4200, 0.15);
  return 0.5;
});
defineSound("set-down-logs", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // A heavy log lands with a low boom.
  knock(t, 110, 42, 0.45, 0.6);
  burst(t, 0.3, "lowpass", 260, 0.35);
  return 0.5;
});
defineSound("set-down-stone", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Stone clacks on stone and settles.
  burst(t, 0.03, "bandpass", 2400, 0.5);
  knock(t, 1100, 850, 0.05, 0.2);
  burst(t + 0.09, 0.025, "bandpass", 2000, 0.25);
  knock(t + 0.09, 950, 760, 0.04, 0.1);
  return 0.2;
});
defineSound("set-down-firewood", "labour", (audio, t, out, hit) => {
  const { knock } = tools(audio, out, hit);
  // Split pieces clatter onto the pile.
  for (let i = 0; i < 6; i++)
    knock(t + i * 0.055 + Math.random() * 0.03, 480 + Math.random() * 260, 300, 0.06, 0.25);
  return 0.45;
});
defineSound("set-down", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  knock(t, 140, 60, 0.18, 0.5);
  burst(t, 0.12, "lowpass", 500, 0.25);
  return 0.2;
});
defineSound("hearth-catch", "labour", (audio, t, out, hit) => {
  const { burst } = tools(audio, out, hit);
  // Kindling catches, then a soft whoosh of flame.
  for (let i = 0; i < 7; i++)
    burst(t + i * 0.06 + Math.random() * 0.04, 0.025, "highpass", 3000, 0.25);
  burst(t + 0.2, 0.7, "bandpass", 600, 0.3);
  return 0.9;
});

// --- Building: one sound per cabin stage, then the structure settling -------------------
defineSound("build-footings", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Stone bedded on stone, then a sill log thumped down onto it.
  knock(t, 900, 700, 0.05, 0.3);
  burst(t, 0.05, "bandpass", 2600, 0.35);
  knock(t + 0.12, 820, 650, 0.04, 0.2);
  knock(t + 0.4, 120, 55, 0.3, 0.55);
  burst(t + 0.4, 0.2, "lowpass", 450, 0.3);
  return 0.75;
});
defineSound("build-notch", "labour", (audio, t, out, hit) => {
  const { burst, knock, creak } = tools(audio, out, hit);
  // An adze biting a notch, then the log dropping into it with a creak.
  burst(t, 0.07, "bandpass", 1700, 0.45);
  burst(t + 0.18, 0.07, "bandpass", 1550, 0.4);
  knock(t + 0.45, 150, 70, 0.25, 0.5);
  creak(t + 0.5, 140, 0.35, 0.12);
  return 0.9;
});
defineSound("build-shingle", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // A froe splits a shingle off the bolt, then the mallet taps it in twice.
  burst(t, 0.12, "highpass", 1800, 0.4);
  knock(t + 0.02, 600, 420, 0.08, 0.2);
  knock(t + 0.35, 420, 320, 0.06, 0.3);
  knock(t + 0.55, 430, 330, 0.06, 0.25);
  return 0.65;
});
defineSound("build-daub", "labour", (audio, t, out, hit) => {
  const { burst, creak } = tools(audio, out, hit);
  // Wet clay slapped into the gaps, then the plank door swinging on its wooden hinge.
  burst(t, 0.1, "lowpass", 700, 0.5);
  burst(t + 0.22, 0.09, "lowpass", 650, 0.45);
  creak(t + 0.5, 110, 0.6, 0.12);
  return 1.15;
});
defineSound("build-masonry", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Stones clack together, then the trowel scrapes mortar.
  knock(t, 1100, 900, 0.04, 0.3);
  knock(t + 0.09, 950, 800, 0.04, 0.25);
  burst(t + 0.35, 0.35, "bandpass", 3200, 0.15);
  return 0.75;
});
defineSound("stage-settle", "labour", (audio, t, out, hit) => {
  const { burst, knock, creak } = tools(audio, out, hit);
  // The frame takes its weight: a low thump, then timbers creak as they bed in.
  knock(t, 80, 38, 0.5, 0.6);
  burst(t, 0.3, "lowpass", 250, 0.35);
  creak(t + 0.3, 70, 0.8, 0.1);
  return 1.2;
});
defineSound("cabin-finished", "labour", (audio, t, out, hit) => {
  const { burst, knock, creak } = tools(audio, out, hit);
  // The whole cabin settles: two deep thumps, long creaks through the walls, dust trickling.
  knock(t, 70, 30, 0.8, 0.7);
  burst(t, 0.5, "lowpass", 220, 0.45);
  knock(t + 0.35, 60, 28, 0.9, 0.55);
  creak(t + 0.6, 65, 1.4, 0.12);
  creak(t + 1.1, 90, 1.1, 0.08);
  burst(t + 1.4, 1.2, "highpass", 2500, 0.03);
  return 2.8;
});
defineSound("work-done", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // A last heavy blow as the task gives.
  knock(t, 180, 60, 0.3, 0.5);
  burst(t, 0.15, "lowpass", 600, 0.35);
  return 0.4;
});
defineSound("settler-breath", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // A short grunt, then a breathy exhale.
  knock(t, 120, 95, 0.12, 0.12);
  burst(t + 0.05, 0.5, "bandpass", 900, 0.08);
  return 0.6;
});

// Camp: canvas, stakes, stones and wood.
defineSound("tent-pitch", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Canvas snaps taut, then a wooden mallet drives three stakes.
  burst(t, 0.08, "bandpass", 1800, 0.45);
  burst(t + 0.1, 0.12, "bandpass", 1400, 0.3);
  for (const [i, at] of [0.35, 0.6, 0.85].entries()) {
    knock(t + at, 310 - i * 15, 170, 0.09, 0.4);
    burst(t + at, 0.04, "lowpass", 700, 0.2);
  }
  return 1;
});
defineSound("tent-strike", "labour", (audio, t, out, hit) => {
  const { burst } = tools(audio, out, hit);
  // Canvas slides and folds over itself, then a soft bundle lands.
  burst(t, 0.35, "bandpass", 1100, 0.25);
  burst(t + 0.3, 0.3, "bandpass", 850, 0.2);
  burst(t + 0.65, 0.15, "lowpass", 400, 0.35);
  return 0.85;
});
defineSound("campfire-build", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Ring stones clack into place, then kindling is stacked on them.
  for (const [i, at] of [0, 0.18, 0.34].entries()) {
    knock(t + at, 900 - i * 60, 700, 0.04, 0.3);
    burst(t + at, 0.03, "highpass", 2600, 0.2);
  }
  for (let i = 0; i < 4; i++) knock(t + 0.55 + i * 0.09, 420 + i * 30, 300, 0.06, 0.18);
  return 1;
});
defineSound("fire-feed", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // A split piece is laid on the fire with a hollow knock and a stir of embers.
  knock(t, 360, 220, 0.1, 0.35);
  for (let i = 0; i < 4; i++)
    burst(t + 0.12 + i * 0.05 + Math.random() * 0.03, 0.02, "highpass", 3200, 0.15);
  return 0.4;
});

// Garden: a hoe through soil, seed falling, leaves and stems.
defineSound("hoe-prepare", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Three strokes: the blade bites, then drags a scrape of soil.
  for (const at of [0, 0.4, 0.8]) {
    knock(t + at, 240, 150, 0.05, 0.25);
    burst(t + at + 0.03, 0.22, "bandpass", 650, 0.3);
  }
  return 1.1;
});
defineSound("seed-sow", "labour", (audio, t, out, hit) => {
  const { burst } = tools(audio, out, hit);
  // Seed patters on soil, then a hand presses earth over it.
  for (let i = 0; i < 9; i++)
    burst(t + i * 0.035 + Math.random() * 0.025, 0.015, "highpass", 4200, 0.12);
  burst(t + 0.45, 0.15, "lowpass", 450, 0.25);
  return 0.65;
});
defineSound("crop-harvest", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Leaves rustle as the plant is pushed aside, then stems snap.
  burst(t, 0.3, "bandpass", 2600, 0.2);
  for (const at of [0.32, 0.5]) {
    burst(t + at, 0.025, "highpass", 3000, 0.4);
    knock(t + at, 700, 450, 0.04, 0.15);
  }
  burst(t + 0.6, 0.2, "bandpass", 2200, 0.15);
  return 0.85;
});

// Water: a vessel dipped in the stream, and a can tipped over a bed.
defineSound("stream-fill", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // The rim breaks the surface, then the vessel gurgles as air bubbles out.
  burst(t, 0.12, "lowpass", 900, 0.3);
  for (let i = 0; i < 6; i++) {
    const at = t + 0.12 + i * 0.09 + Math.random() * 0.04;
    knock(at, 380 + i * 45, 520 + i * 45, 0.05, 0.12);
  }
  burst(t + 0.15, 0.6, "bandpass", 1200, 0.12);
  return 0.8;
});
defineSound("crop-water", "labour", (audio, t, out, hit) => {
  const { burst } = tools(audio, out, hit);
  // A thin trickle onto leaves and soil that swells, then tails off.
  burst(t, 0.9, "bandpass", 2400, 0.18);
  burst(t + 0.15, 0.6, "bandpass", 1600, 0.12);
  for (let i = 0; i < 6; i++)
    burst(t + 0.1 + i * 0.12 + Math.random() * 0.05, 0.02, "highpass", 3600, 0.08);
  return 1;
});

// Errands: brush, an iron trap, and the river town.
defineSound("forage-brush", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Brush is pushed aside twice, then the gathered food drops into a basket.
  burst(t, 0.35, "bandpass", 1900, 0.22);
  burst(t + 0.4, 0.3, "bandpass", 1500, 0.2);
  for (let i = 0; i < 3; i++) knock(t + 0.8 + i * 0.07, 260, 180, 0.05, 0.15);
  return 1.05;
});
defineSound("trap-chain", "labour", (audio, t, out, hit) => {
  const { burst, knock } = tools(audio, out, hit);
  // Iron links rattle as the trap is lifted, then its jaws clank open.
  for (let i = 0; i < 6; i++) {
    const at = t + i * 0.055 + Math.random() * 0.02;
    knock(at, 2400 + Math.random() * 600, 2100, 0.03, 0.1);
    burst(at, 0.02, "highpass", 5000, 0.08);
  }
  knock(t + 0.45, 1300, 1150, 0.12, 0.22);
  burst(t + 0.45, 0.05, "bandpass", 3000, 0.2);
  return 0.65;
});
defineSound("town-bell", "labour", (audio, t, out, hit) => {
  const { burst, bell } = tools(audio, out, hit);
  // A distant church bell rings twice over a murmur of voices.
  for (const at of [0, 1.1]) bell(t + at, 440, 1.6, 0.12);
  burst(t + 0.2, 2.2, "bandpass", 450, 0.05);
  burst(t + 0.6, 1.6, "bandpass", 700, 0.04);
  return 2.8;
});

const byKind: Partial<Record<LabourKind, string>> = {
  fell: "axe-fell",
  buck: "axe-buck",
  split: "maul-split",
  dig: "spade-stump",
  mine: "pickaxe-on-rock",
  "set-down": "set-down",
  "light-hearth": "hearth-catch",
  "pitch-tent": "tent-pitch",
  "strike-tent": "tent-strike",
  "build-campfire": "campfire-build",
  "feed-fire": "fire-feed",
  "prepare-garden": "hoe-prepare",
  sow: "seed-sow",
  harvest: "crop-harvest",
  "fill-water": "stream-fill",
  water: "crop-water",
  forage: "forage-brush",
  trapline: "trap-chain",
  market: "town-bell",
};
/** Setting down or delivering sounds like the heaviest material put down. */
const setDownBy: Partial<Record<Material, string>> = {
  logs: "set-down-logs",
  stone: "set-down-stone",
  firewood: "set-down-firewood",
};
const byStage: Record<BuildStage, string> = {
  footings: "build-footings",
  walls: "build-notch",
  roof: "build-shingle",
  daub: "build-daub",
  hearth: "build-masonry",
  well: "build-masonry",
  woodpile: "build-shingle",
  pantry: "build-notch",
};
/** The named sound one strike of a labour event makes, if any. */
export const labourSound = (labour: Labour) =>
  labour.kind === "set-down"
    ? (labour.setDown?.[0] && setDownBy[labour.setDown[0]]) || "set-down"
    : labour.kind === "build" && labour.stage
      ? byStage[labour.stage]
      : labour.kind && byKind[labour.kind];

/**
 * Sounds that already hold a whole job's arc, such as felling's chops and crash, or mark a
 * single event, such as arriving in town or pitching the tent: play once.
 */
const once = new Set([
  "axe-fell",
  "set-down",
  "set-down-logs",
  "set-down-stone",
  "set-down-firewood",
  "hearth-catch",
  "tent-pitch",
  "tent-strike",
  "campfire-build",
  "fire-feed",
  "stream-fill",
  "trap-chain",
  "town-bell",
]);
/** Work heavy enough that the settler is sometimes heard catching breath. */
const heavy = new Set<LabourKind>(["fell", "buck", "split", "dig", "mine", "build"]);
/** The most strikes one job plays, however long it runs. */
export const strikeCap = 5;
/** Seconds between strikes. */
const cadence = 0.9;
/** The settler breathes hard once in this many heavy strikes. */
const breathEvery = 7;
let heavyStrikes = 0;

/** A named sound and when it starts after the job, in seconds. */
export interface LabourHit {
  name: string;
  after: number;
}
/**
 * The named sounds a labour event makes: its strike, repeated more for longer work up to
 * `strikeCap`, then a finishing sound when the job completed its task. Building plays its
 * stage's sound and settles when the stage is done; the cabin's last stage settles most.
 */
export function labourSounds(labour: Labour): LabourHit[] {
  const strike = labourSound(labour);
  if (!strike) return [];
  const strikes = once.has(strike)
    ? 1
    : Math.min(strikeCap, 1 + Math.floor(Math.max(0, labour.minutes) / 20));
  const hits: LabourHit[] = [];
  for (let i = 0; i < strikes; i++) {
    hits.push({ name: strike, after: i * cadence });
    if (labour.kind && heavy.has(labour.kind) && ++heavyStrikes % breathEvery === 0)
      hits.push({ name: "settler-breath", after: i * cadence + cadence / 2 });
  }
  if (labour.finished) {
    const finish =
      labour.kind !== "build"
        ? "work-done"
        : labour.stage === "hearth"
          ? "cabin-finished"
          : "stage-settle";
    hits.push({ name: finish, after: strikes * cadence });
  }
  return hits;
}

/** Play a labour event's sounds from the centre of its tile. */
export function playLabourSound(labour: Labour) {
  const at = { x: labour.tile.x + 0.5, z: labour.tile.y + 0.5 };
  for (const { name, after } of labourSounds(labour)) playSound(name, { at, after });
}
