import blueJay from "./art/wildlife-blue-jay.mp3";
import cardinal from "./art/wildlife-cardinal.mp3";
import geese from "./art/wildlife-geese.mp3";
import pileated from "./art/wildlife-pileated-woodpecker.mp3";
import robin from "./art/wildlife-robin.mp3";
import peepers from "./art/wildlife-spring-peepers.mp3";
import whipPoorWill from "./art/wildlife-whip-poor-will.mp3";
import wolves from "./art/wildlife-wolves.mp3";
import { defineClip, defineSound } from "./sound";

// Wildlife calls in the wilderness group, by the names the soundscape's pools use. Birds,
// frogs, geese and wolves are short public-domain and CC0 recordings (see docs/artwork.md).
// Species without a usable free recording are made in code: cicadas, katydids, the barred
// owl, woodpecker drumming and the passenger pigeon, which no one alive has heard.

/** Recordings sit back in the bed; the scene also places each call at a distance. */
const recorded = 0.45;
defineClip("dawn-chorus", "wilderness", robin, recorded);
defineClip("cardinal", "wilderness", cardinal, recorded);
defineClip("blue-jay", "wilderness", blueJay, recorded);
defineClip("geese-north", "wilderness", geese, recorded);
defineClip("geese-south", "wilderness", geese, recorded);
defineClip("spring-peepers", "wilderness", peepers, recorded);
defineClip("pileated-woodpecker", "wilderness", pileated, recorded);
defineClip("whip-poor-will", "wilderness", whipPoorWill, recorded);
/** Distant wolves at night. */
defineClip("wolves", "wilderness", wolves, recorded);
/**
 * The sunset warning: the opening howl of the same recording, far off, as the last hour of
 * daylight begins. A cue rather than wildlife, so the cabin walls do not muffle it.
 */
defineClip("sunset-howl", "cues", wolves, 0.45, { slice: { from: 0, seconds: 5 } });

// One second of white noise, shared by the synthesised calls.
let hiss: AudioBuffer | undefined;
function noise(audio: AudioContext, at: number, length: number) {
  if (hiss?.sampleRate !== audio.sampleRate) {
    hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = audio.createBufferSource();
  source.buffer = hiss;
  source.loop = true;
  source.start(at, Math.random());
  source.stop(at + length);
  return source;
}
function band(audio: AudioContext, hz: number, q: number) {
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = hz;
  filter.Q.value = q;
  return filter;
}
/** A gain that rises from silence to `peak` and back over `attack`, `hold` and `release`. */
function swell(
  audio: AudioContext,
  at: number,
  peak: number,
  attack: number,
  hold: number,
  release: number,
) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.setValueAtTime(peak, at + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  return gain;
}
const jitter = (amount: number) => 1 + (Math.random() - 0.5) * amount;

// Cicadas at dusk: a high buzz pulsing fast, swelling and dying away.
defineSound("cicadas", "wilderness", (audio, at, out, hit) => {
  const length = 6 + Math.random() * 3;
  const buzz = noise(audio, at, length);
  const body = band(audio, 4300 * hit.pitch, 5);
  const pulse = audio.createGain();
  pulse.gain.value = 0.5;
  const tremolo = audio.createOscillator();
  tremolo.type = "square";
  tremolo.frequency.value = 90 * jitter(0.2);
  const depth = audio.createGain();
  depth.gain.value = 0.5;
  tremolo.connect(depth).connect(pulse.gain);
  tremolo.start(at);
  tremolo.stop(at + length);
  buzz
    .connect(body)
    .connect(pulse)
    .connect(swell(audio, at, 0.07 * hit.gain, length * 0.35, length * 0.3, length * 0.35))
    .connect(out);
  return length;
});

// Katydids: rasping "ka-ty-did" phrases, answered by a fainter one further off.
defineSound("katydids", "wilderness", (audio, at, out, hit) => {
  const phrases = 3 + Math.floor(Math.random() * 3);
  let t = at;
  for (let phrase = 0; phrase < phrases; phrase++) {
    const far = phrase % 2 === 1 ? 0.5 : 1;
    const rasps = 2 + Math.floor(Math.random() * 2);
    for (let rasp = 0; rasp < rasps; rasp++) {
      const start = t + rasp * 0.13;
      const scrape = noise(audio, start, 0.08);
      scrape
        .connect(band(audio, 5200 * hit.pitch * (far < 1 ? 0.93 : 1), 7))
        .connect(swell(audio, start, 0.08 * far * hit.gain, 0.01, 0.04, 0.03))
        .connect(out);
    }
    t += 0.55 + Math.random() * 0.3;
  }
  return t - at + 0.2;
});

// A barred owl: "who cooks for you, who cooks for you-all", soft hoots ending in a falling note.
const hoots = [0, 0.32, 0.56, 0.82, 1.55, 1.87, 2.11, 2.4];
defineSound("barred-owl", "wilderness", (audio, at, out, hit) => {
  const base = 330 * hit.pitch * jitter(0.1);
  hoots.forEach((offset, i) => {
    const last = i === hoots.length - 1;
    const start = at + offset;
    const length = last ? 0.75 : i === 3 || i === 7 ? 0.32 : 0.2;
    const voice = audio.createOscillator();
    voice.frequency.setValueAtTime(base * (i % 4 === 0 ? 0.92 : 1.05), start);
    voice.frequency.linearRampToValueAtTime(base * (last ? 0.72 : 0.97), start + length);
    const breath = noise(audio, start, length);
    const level = swell(audio, start, 0.12 * hit.gain, 0.05, length * 0.4, length * 0.6);
    const muffle = audio.createBiquadFilter();
    muffle.type = "lowpass";
    muffle.frequency.value = 900;
    const air = audio.createGain();
    air.gain.value = 0.08;
    breath
      .connect(band(audio, base * 2, 3))
      .connect(air)
      .connect(muffle);
    voice.connect(muffle).connect(level).connect(out);
    voice.start(start);
    voice.stop(start + length + 0.05);
  });
  return 3.4;
});

// A woodpecker drumming on a dead limb: a fast roll of knocks that slows and fades.
defineSound("woodpecker-drum", "wilderness", (audio, at, out, hit) => {
  const knocks = 14 + Math.floor(Math.random() * 10);
  let t = at;
  for (let knock = 0; knock < knocks; knock++) {
    const fade = 1 - knock / (knocks + 4);
    const tap = noise(audio, t, 0.03);
    tap
      .connect(band(audio, 1100 * hit.pitch, 2.5))
      .connect(swell(audio, t, 0.18 * fade * hit.gain, 0.002, 0.004, 0.02))
      .connect(out);
    t += 0.055 + knock * 0.0015;
  }
  return t - at + 0.1;
});

// A passenger pigeon flock passing over: a rising roar of wings with scattered clucks.
defineSound("passenger-pigeons", "wilderness", (audio, at, out, hit) => {
  const length = 8 + Math.random() * 4;
  const wings = noise(audio, at, length);
  const flutter = audio.createGain();
  flutter.gain.value = 0.6;
  const beat = audio.createOscillator();
  beat.frequency.value = 11 * jitter(0.3);
  const depth = audio.createGain();
  depth.gain.value = 0.35;
  beat.connect(depth).connect(flutter.gain);
  beat.start(at);
  beat.stop(at + length);
  wings
    .connect(band(audio, 650 * hit.pitch, 0.9))
    .connect(flutter)
    .connect(swell(audio, at, 0.16 * hit.gain, length * 0.45, length * 0.1, length * 0.45))
    .connect(out);
  const clucks = 6 + Math.floor(Math.random() * 8);
  for (let cluck = 0; cluck < clucks; cluck++) {
    const start = at + length * (0.2 + Math.random() * 0.6);
    const call = audio.createOscillator();
    call.type = "square";
    call.frequency.setValueAtTime(1250 * hit.pitch * jitter(0.2), start);
    call.frequency.exponentialRampToValueAtTime(900 * hit.pitch, start + 0.06);
    call
      .connect(band(audio, 1500, 4))
      .connect(swell(audio, start, 0.025 * hit.gain, 0.005, 0.02, 0.04))
      .connect(out);
    call.start(start);
    call.stop(start + 0.08);
  }
  return length;
});
