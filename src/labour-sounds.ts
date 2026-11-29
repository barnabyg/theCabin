import { soundMuted } from "./season-sounds";
import type { LabourKind } from "./world";

// Short synthesised sounds, so the game ships no extra audio files.
let context: AudioContext | undefined;
let noise: AudioBuffer | undefined;

function white(audio: AudioContext) {
  if (noise) return noise;
  noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

// A filtered noise burst with a fast attack and an exponential decay.
function burst(
  audio: AudioContext,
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
  source.connect(shape).connect(gain).connect(audio.destination);
  source.start(at, Math.random() * 0.5, length + 0.05);
}

// A pitched knock that drops in frequency, for wood landing on wood or ground.
function knock(
  audio: AudioContext,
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
  tone.connect(gain).connect(audio.destination);
  tone.start(at);
  tone.stop(at + length + 0.02);
}

const voices: Partial<Record<LabourKind, (audio: AudioContext, t: number) => void>> = {
  fell(audio, t) {
    for (const [i, at] of [0, 0.22, 0.44].entries()) {
      burst(audio, t + at, 0.09, "bandpass", 1300 - i * 120, 0.5);
      knock(audio, t + at, 220, 110, 0.12, 0.35);
    }
    // The trunk lands as the tipping animation ends.
    burst(audio, t + 0.62, 0.45, "lowpass", 380, 0.6);
    knock(audio, t + 0.62, 90, 45, 0.4, 0.5);
  },
  split(audio, t) {
    burst(audio, t, 0.06, "highpass", 2200, 0.6);
    knock(audio, t, 520, 260, 0.1, 0.3);
    knock(audio, t + 0.12, 380, 300, 0.06, 0.15);
  },
  "set-down"(audio, t) {
    knock(audio, t, 140, 60, 0.18, 0.5);
    burst(audio, t, 0.12, "lowpass", 500, 0.25);
  },
  "light-hearth"(audio, t) {
    // Kindling catches, then a soft whoosh of flame.
    for (let i = 0; i < 7; i++)
      burst(audio, t + i * 0.06 + Math.random() * 0.04, 0.025, "highpass", 3000, 0.25);
    burst(audio, t + 0.2, 0.7, "bandpass", 600, 0.3);
  },
};

export function playLabourSound(kind: LabourKind | undefined) {
  const voice = kind && voices[kind];
  if (!voice || soundMuted() || navigator.userActivation?.hasBeenActive === false) return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    voice(context, context.currentTime + 0.01);
  } catch {
    // Sound is decoration. The game plays on without it.
  }
}
