import { defineSound, type Hit, playSound } from "./sound";
import type { Labour, LabourKind } from "./world";

// Short synthesised labour sounds, so the game ships no extra audio files. Each registers a
// stable name in the labour group; `labourSound` maps a labour event to its name.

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

/** Draws noise and knocks into one output, with this hit's pitch applied. */
export function tools(audio: AudioContext, out: AudioNode, { pitch }: Hit) {
  return {
    burst: (at: number, length: number, filter: BiquadFilterType, hz: number, peak: number) =>
      burst(audio, out, at, length, filter, hz * pitch, peak),
    knock: (at: number, from: number, to: number, length: number, peak: number) =>
      knock(audio, out, at, from * pitch, to * pitch, length, peak),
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

const byKind: Partial<Record<LabourKind, string>> = {
  fell: "axe-fell",
  split: "maul-split",
  "set-down": "set-down",
  "light-hearth": "hearth-catch",
};
/** The named sound a labour event makes, if any. */
export const labourSound = (labour: Labour) => labour.kind && byKind[labour.kind];

/** Play a labour event's sound from the centre of its tile. */
export function playLabourSound(labour: Labour) {
  const name = labourSound(labour);
  if (name) playSound(name, { at: { x: labour.tile.x + 0.5, z: labour.tile.y + 0.5 } });
}
