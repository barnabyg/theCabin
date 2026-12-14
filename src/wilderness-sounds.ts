import { defineLayer } from "./sound";
import { every, nowAndThen } from "./sound-clock";

// The continuous wilderness layers, made in code from noise and oscillators so the game ships
// no extra audio files. Each layer plays into the level node the sound module gives it; the
// soundscape decides which play and how loud.

// Long noise loops, so the ear can't catch the repeat. Brown noise for rumbles, white for hiss.
const loops = new Map<string, AudioBuffer>();
function noise(audio: AudioContext, colour: "white" | "brown") {
  const key = `${colour}${audio.sampleRate}`;
  let buffer = loops.get(key);
  if (buffer) return buffer;
  buffer = audio.createBuffer(1, audio.sampleRate * 7, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = colour === "white" ? white : last * 3.5;
  }
  loops.set(key, buffer);
  return buffer;
}

/** A looping noise source through a filter, at `gain`, from a random point in the loop. */
function bed(
  audio: AudioContext,
  out: AudioNode,
  colour: "white" | "brown",
  type: BiquadFilterType,
  hz: number,
  q: number,
  gain: number,
) {
  const source = audio.createBufferSource();
  source.buffer = noise(audio, colour);
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hz;
  filter.Q.value = q;
  const level = audio.createGain();
  level.gain.value = gain;
  source.connect(filter).connect(level).connect(out);
  source.start(audio.currentTime, Math.random() * 7);
  return { source, filter, level };
}

/** A slow wobble on an audio parameter, so a bed breathes instead of droning. */
function drift(audio: AudioContext, param: AudioParam, hz: number, depth: number) {
  const lfo = audio.createOscillator();
  lfo.frequency.value = hz;
  const amount = audio.createGain();
  amount.gain.value = depth;
  lfo.connect(amount).connect(param);
  lfo.start();
  return lfo;
}

const stopAll =
  (sources: AudioScheduledSourceNode[], also: (() => void)[] = []) =>
  () => {
    for (const cancel of also) cancel();
    for (const source of sources) source.stop();
  };

// Wind through leaves: a low rush with a soft high rustle that comes and goes.
defineLayer("wind-leaves", (audio, out) => {
  const rush = bed(audio, out, "brown", "lowpass", 420, 0.5, 0.5);
  const rustle = bed(audio, out, "white", "bandpass", 3200, 0.8, 0.05);
  const sway = drift(audio, rush.filter.frequency, 0.07, 140);
  const shiver = drift(audio, rustle.level.gain, 0.23, 0.035);
  return stopAll([rush.source, rustle.source, sway, shiver]);
});

// Wind through bare branches: a thinner rush with a faint whistle, and now and then a creak.
defineLayer("wind-bare", (audio, out) => {
  const rush = bed(audio, out, "brown", "lowpass", 360, 0.5, 0.55);
  const whistle = bed(audio, out, "white", "bandpass", 900, 9, 0.04);
  const sway = drift(audio, rush.filter.frequency, 0.05, 120);
  const bend = drift(audio, whistle.filter.frequency, 0.11, 180);
  const creaks = nowAndThen(6000, 16000, () => creak(audio, out));
  return stopAll([rush.source, whistle.source, sway, bend], [creaks]);
});
function creak(audio: AudioContext, out: AudioNode) {
  try {
    const at = audio.currentTime + 0.02;
    const length = 0.5 + Math.random() * 0.5;
    const tone = audio.createOscillator();
    tone.type = "sawtooth";
    const base = 110 + Math.random() * 60;
    tone.frequency.setValueAtTime(base, at);
    tone.frequency.linearRampToValueAtTime(base * (0.85 + Math.random() * 0.3), at + length);
    const body = audio.createBiquadFilter();
    body.type = "bandpass";
    body.frequency.value = base * 4;
    body.Q.value = 6;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.05, at + length * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    tone.connect(body).connect(gain).connect(out);
    tone.start(at);
    tone.stop(at + length + 0.05);
  } catch {
    // A creak that fails is simply not heard.
  }
}

// The river: a broad wash with a lower burble that wanders.
defineLayer("river", (audio, out) => {
  const wash = bed(audio, out, "white", "bandpass", 700, 0.6, 0.12);
  const burble = bed(audio, out, "brown", "bandpass", 260, 1.4, 0.6);
  const wander = drift(audio, burble.filter.frequency, 0.3, 60);
  return stopAll([wash.source, burble.source, wander]);
});

// A crackle loop: sparse snaps of varied loudness over seven seconds.
let crackles: AudioBuffer | undefined;
function crackle(audio: AudioContext) {
  if (crackles?.sampleRate === audio.sampleRate) return crackles;
  crackles = audio.createBuffer(1, audio.sampleRate * 7, audio.sampleRate);
  const data = crackles.getChannelData(0);
  for (let pop = 0; pop < 90; pop++) {
    const start = Math.floor(Math.random() * (data.length - 2000));
    const length = 80 + Math.floor(Math.random() * 600);
    const peak = 0.2 + Math.random() ** 3 * 0.8;
    for (let i = 0; i < length; i++)
      data[start + i] += (Math.random() * 2 - 1) * peak * Math.exp((-6 * i) / length);
  }
  return crackles;
}
/** A fire: a low breathing roar under crackles. */
function fire(roarHz: number, crackleGain: number) {
  return (audio: AudioContext, out: AudioNode) => {
    const roar = bed(audio, out, "brown", "lowpass", roarHz, 0.7, 0.35);
    const breath = drift(audio, roar.level.gain, 0.4, 0.1);
    const snaps = audio.createBufferSource();
    snaps.buffer = crackle(audio);
    snaps.loop = true;
    snaps.playbackRate.value = 0.9 + Math.random() * 0.2;
    const bright = audio.createBiquadFilter();
    bright.type = "highpass";
    bright.frequency.value = 1200;
    const level = audio.createGain();
    level.gain.value = crackleGain;
    snaps.connect(bright).connect(level).connect(out);
    snaps.start(audio.currentTime, Math.random() * 7);
    return stopAll([roar.source, breath, snaps]);
  };
}
// The open campfire crackles brighter; the hearth is deeper, inside its stone firebox.
defineLayer("fire-camp", fire(300, 0.5));
defineLayer("fire-hearth", fire(220, 0.35));
// A fire burning low: a faint, dark murmur of embers with only the odd thin snap left.
defineLayer("fire-low", fire(150, 0.12));

// The wind rising on a night when the fire burns low: a fuller rush that surges and falls
// back, under the steady wind of the season.
defineLayer("wind-rising", (audio, out) => {
  const rush = bed(audio, out, "brown", "lowpass", 560, 0.6, 0.55);
  const sweep = drift(audio, rush.filter.frequency, 0.09, 240);
  const surge = drift(audio, rush.level.gain, 0.05, 0.25);
  return stopAll([rush.source, sweep, surge]);
});

// --- Weather ---------------------------------------------------------------------------------

/** A short filtered noise burst at `at`: one drop, crack or snap. */
function tick(
  audio: AudioContext,
  out: AudioNode,
  at: number,
  type: BiquadFilterType,
  hz: number,
  q: number,
  peak: number,
  length: number,
) {
  const source = audio.createBufferSource();
  source.buffer = noise(audio, "white");
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hz;
  filter.Q.value = q;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(peak, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, Math.random() * 6);
  source.stop(at + length + 0.02);
}

/** Rain as a steady hiss with sparse heavier drops pattering through it. */
function rain(hissHz: number, hiss: number, dropHz: number, drops: number, drop: number) {
  return (audio: AudioContext, out: AudioNode) => {
    const wash = bed(audio, out, "white", "bandpass", hissHz, 0.7, hiss);
    const swell = drift(audio, wash.level.gain, 0.09, hiss * 0.3);
    const patter = every(120, () => {
      try {
        const now = audio.currentTime + 0.02;
        for (let i = 0; i < drops; i++)
          if (Math.random() < 0.6)
            tick(
              audio,
              out,
              now + Math.random() * 0.12,
              "bandpass",
              dropHz * (0.7 + Math.random() * 0.6),
              3,
              drop * (0.3 + Math.random() * 0.7),
              0.03 + Math.random() * 0.05,
            );
      } catch {
        // A lost drop is never missed.
      }
    });
    return stopAll([wash.source, swell], [patter]);
  };
}
// Rain on the woods: a soft broad hiss through the leaves and on the ground.
defineLayer("rain", rain(2400, 0.16, 3000, 2, 0.05));
// Rain on taut canvas: a closer, papery patter with a lower drum to each drop.
defineLayer("rain-canvas", rain(1800, 0.1, 900, 4, 0.12));
// Rain on the shingle roof overhead: a dull drumming wash, heard from inside.
defineLayer("rain-roof", rain(600, 0.22, 400, 4, 0.1), { indoors: true });

// Distant thunder: now and then a long low roll that swells and dies away.
defineLayer("thunder", (audio, out) => {
  const rolls = nowAndThen(14000, 40000, () => {
    try {
      const at = audio.currentTime + 0.05;
      const length = 4 + Math.random() * 4;
      const source = audio.createBufferSource();
      source.buffer = noise(audio, "brown");
      const filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(140 + Math.random() * 80, at);
      filter.frequency.exponentialRampToValueAtTime(60, at + length);
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.5 + Math.random() * 0.4, at + 0.6 + Math.random());
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      source.connect(filter).connect(gain).connect(out);
      source.start(at, Math.random() * 6);
      source.stop(at + length + 0.1);
    } catch {
      // Thunder that fails stays far off.
    }
  });
  return () => rolls();
});

// The cold spell's wind: a hollow howl that rises and falls over the bare-branch rush.
defineLayer("wind-howl", (audio, out) => {
  const moan = bed(audio, out, "white", "bandpass", 520, 14, 0.09);
  const rise = drift(audio, moan.filter.frequency, 0.06, 220);
  const surge = drift(audio, moan.level.gain, 0.13, 0.06);
  return stopAll([moan.source, rise, surge]);
});

// Trees freezing: a sharp crack, near or far, at long irregular intervals.
defineLayer("frost-cracks", (audio, out) => {
  const cracks = nowAndThen(5000, 18000, () => {
    try {
      const at = audio.currentTime + 0.02;
      const near = Math.random();
      tick(audio, out, at, "highpass", 1400 - near * 600, 0.7, 0.15 + near * 0.35, 0.09);
      tick(audio, out, at + 0.01, "lowpass", 260, 1, 0.08 + near * 0.2, 0.35);
    } catch {
      // A crack that fails is simply not heard.
    }
  });
  return () => cracks();
});
