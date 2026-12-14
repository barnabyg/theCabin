// The game's one sound module. It owns the audio context, a master volume and three volume
// groups, and plays every sound by a stable name. Game code asks for a name, such as
// "axe-fell", and never builds audio nodes itself.
//
// Audio waits for the first click or key press, pauses while the tab is hidden and drops
// sounds past a cap on simultaneous voices. Failures are swallowed: sound is decoration.
// The test hook `window.__cabinSound` reports every request, muted or not.

import { after, pageSeconds } from "./sound-clock";

export type SoundGroup = "wilderness" | "labour" | "cues";
const groups: SoundGroup[] = ["wilderness", "labour", "cues"];

/** One hit's variation, so repeated work never sounds identical. */
export interface Hit {
  /** Playback-rate ratio; multiply frequencies by it. */
  pitch: number;
  /** Start delay in seconds. */
  delay: number;
  /** Loudness, up to 1. */
  gain: number;
}

/**
 * Synthesises one sound starting at `at` (context seconds) into `out`. Returns roughly how
 * long it lasts in seconds, which the voice cap counts.
 */
export type Voice = (audio: AudioContext, at: number, out: AudioNode, hit: Hit) => number;
/** Starts a continuous wilderness layer into `out` and returns a function that stops it. */
export type Layer = (audio: AudioContext, out: AudioNode) => () => void;

/** Part of a recording to play: from `from` seconds, for `seconds`, fading out at the end. */
export interface ClipSlice {
  from: number;
  seconds: number;
}
/** How a recorded clip plays. */
export interface ClipOptions {
  /** Play only part of the recording. */
  slice?: ClipSlice;
  /** Vary each play a little in pitch and loudness, as a gust of wind does. */
  varied?: boolean;
}
type Sound = { group: SoundGroup } & (
  | { voice: Voice }
  | ({ clip: string; volume: number } & ClipOptions)
);
const sounds = new Map<string, Sound>();

/** Register a synthesised sound under a stable name. */
export function defineSound(name: string, group: SoundGroup, voice: Voice) {
  sounds.set(name, { group, voice });
}
/** Register a recorded clip (a bundled file URL), or a `slice` of one, under a stable name. */
export function defineClip(
  name: string,
  group: SoundGroup,
  clip: string,
  volume = 1,
  options: ClipOptions = {},
) {
  sounds.set(name, { group, clip, volume, ...options });
}
const layerVoices = new Map<string, Layer>();
/** Layers heard from inside the shelter, such as rain on the roof, which muffling spares. */
const indoorLayers = new Set<string>();
/**
 * Register a continuous wilderness layer under a stable name. An `indoors` layer is heard
 * from inside the cabin, so it bypasses the muffling of the outdoors.
 */
export function defineLayer(name: string, layer: Layer, options: { indoors?: boolean } = {}) {
  layerVoices.set(name, layer);
  if (options.indoors) indoorLayers.add(name);
}

// --- Mute and volumes ------------------------------------------------------------------------
// The mute preference is a saved-setting contract: keep its key and values readable.
const mutePreference = "the-cabin.muted";
let muted = false;
try {
  muted = localStorage.getItem(mutePreference) === "true";
} catch {
  // A browser without storage can still mute the current session.
}
// Volumes are saved one key per level, such as "the-cabin.volume.master", from 0 to 1.
const volumes: Record<SoundGroup | "master", number> = {
  master: 1,
  wilderness: 1,
  labour: 1,
  cues: 1,
};
const volumeKey = (level: string) => `the-cabin.volume.${level}`;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
for (const level of Object.keys(volumes) as (SoundGroup | "master")[])
  try {
    const saved = localStorage.getItem(volumeKey(level));
    if (saved !== null && Number.isFinite(Number(saved))) volumes[level] = clamp01(Number(saved));
  } catch {
    // Without storage, volumes start full.
  }
/** The one mute setting for every group. */
export const soundMuted = () => muted;
export function setSoundMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(mutePreference, String(muted));
  } catch {
    // The in-memory preference still applies.
  }
  applyVolumes();
  if (muted) return;
  // Unmuting is itself a gesture, so it can unlock audio that the mute toggle left waiting.
  if (!started && hasBeenActive()) start();
  else notifyReady();
}
/** Set the master volume or one group's volume, from 0 to 1. */
export function setVolume(group: SoundGroup | "master", value: number) {
  volumes[group] = clamp01(value);
  try {
    localStorage.setItem(volumeKey(group), String(volumes[group]));
  } catch {
    // The in-memory volume still applies.
  }
  applyVolumes();
}
/** The saved master or group volume, from 0 to 1. */
export const soundVolume = (group: SoundGroup | "master") => volumes[group];

// --- The audio graph ---------------------------------------------------------------------------
interface Graph {
  audio: AudioContext;
  master: GainNode;
  group: Record<SoundGroup, GainNode>;
  /** Outdoor wilderness sound, muffled inside the cabin and hushed by snow. */
  outdoors: { filter: BiquadFilterNode; level: GainNode };
}
let graph: Graph | undefined;
let started = false;
let paused = document.visibilityState === "hidden";

// --- Ducking ---------------------------------------------------------------------------------
// The wilderness dips slightly under labour, so work feedback stays clear over the wind.
const duckLevel = 0.7;
let dip = 1;
let labourUntil = 0;
let cancelRecovery = () => {};
/** How loud a group reaches the speakers, from 0 to 1, after mute, volumes and ducking. */
const heard = (name: SoundGroup) =>
  muted ? 0 : volumes.master * volumes[name] * (name === "wilderness" ? dip : 1);

/** Dip the wilderness until a labour sound lasting `seconds` ends, on the page clock. */
function duckUnder(seconds: number) {
  labourUntil = Math.max(labourUntil, pageSeconds() + seconds);
  cancelRecovery();
  setDip(duckLevel, 0.08);
  cancelRecovery = after((labourUntil - pageSeconds()) * 1000, () => setDip(1, 0.6));
}
function setDip(level: number, seconds: number) {
  dip = level;
  if (graph) glide(graph.group.wilderness, volumes.wilderness * dip, seconds);
}

function applyVolumes() {
  if (!graph) return;
  const { master, group } = graph;
  jump(master.gain, muted ? 0 : volumes.master);
  for (const name of groups)
    jump(group[name].gain, volumes[name] * (name === "wilderness" ? dip : 1));
}

function build(): Graph | undefined {
  if (graph) return graph;
  try {
    const audio = new AudioContext();
    const master = audio.createGain();
    master.connect(audio.destination);
    const group = {} as Record<SoundGroup, GainNode>;
    for (const name of groups) {
      group[name] = audio.createGain();
      group[name].connect(master);
    }
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    const level = audio.createGain();
    filter.connect(level).connect(group.wilderness);
    graph = { audio, master, group, outdoors: { filter, level } };
    applyVolumes();
    applyOutdoors(0);
    if (paused) void audio.suspend();
  } catch {
    // No Web Audio: the game plays on in silence.
  }
  return graph;
}

// Callbacks waiting for audio to become audible: the first interaction or unmuting.
const readyListeners: (() => void)[] = [];
/** Call `listener` whenever audio becomes audible, so a waiting cue can play then. */
export function onSoundReady(listener: () => void) {
  readyListeners.push(listener);
}
function notifyReady() {
  for (const listener of readyListeners) listener();
}

function start() {
  if (started) return;
  started = true;
  const built = build();
  if (built && !paused) void built.audio.resume().catch(() => {});
  syncLayers();
  notifyReady();
}
const hasBeenActive = () => navigator.userActivation?.hasBeenActive === true;
// Browsers allow audio only after a user gesture. Listen early, in the capture phase, so the
// gesture that triggers labour also unlocks its sound. A gesture on the mute toggle waits for
// the toggle instead: muting first must not play, and use up, a waiting cue.
const muteControl = (target: EventTarget | null) =>
  target instanceof Element && target.closest("[data-sound-mute]") !== null;
for (const type of ["pointerdown", "keydown"])
  document.addEventListener(
    type,
    (event) => event.isTrusted && !muteControl(event.target) && start(),
    {
      capture: true,
    },
  );

document.addEventListener("visibilitychange", () => {
  paused = document.visibilityState === "hidden";
  if (!graph) return;
  void (paused ? graph.audio.suspend() : graph.audio.resume()).catch(() => {});
});

// --- Muffling and hush ------------------------------------------------------------------------
// Walls muffle the outdoors to a low murmur; snow softens it and takes the edge off the highs.
const outdoors = { muffled: false, hushed: false };
/** Muffle the outdoors while the settler is inside a cabin, and hush it while snow lies. */
export function setOutdoors(next: { muffled: boolean; hushed: boolean }, seconds = 1.5) {
  if (next.muffled === outdoors.muffled && next.hushed === outdoors.hushed) return;
  Object.assign(outdoors, next);
  applyOutdoors(seconds);
}
function applyOutdoors(seconds: number) {
  if (!graph) return;
  const { outdoors: node } = graph;
  const hz = outdoors.muffled ? 450 : outdoors.hushed ? 2800 : 18000;
  const level = (outdoors.muffled ? 0.55 : 1) * (outdoors.hushed ? 0.6 : 1);
  try {
    approach(node.filter.frequency, hz, seconds);
    glide(node.level, level, seconds);
  } catch {
    // Muffling is decoration too.
  }
}

// --- Placement relative to the camera --------------------------------------------------------
/** Where the camera looks from, in tiles and radians, as the scene's rig frames it. */
export interface Listener {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
}
let listener: (() => Listener) | undefined;
/** The scene reports its camera here so placed sounds pan and fade with distance. */
export function setSoundListener(read: () => Listener) {
  listener = read;
}
/** Stereo pan (-1 left to 1 right) and distance gain for a sound at ground point x, z. */
function place(x: number, z: number) {
  if (!listener) return { pan: 0, distance: 1 };
  const view = listener();
  const across = Math.cos(view.pitch) * view.distance;
  const camera = {
    x: view.x + Math.sin(view.yaw) * across,
    z: view.z + Math.cos(view.yaw) * across,
  };
  // The camera's right on the ground, matching the rig's pan.
  const right = (x - view.x) * Math.cos(view.yaw) - (z - view.z) * Math.sin(view.yaw);
  const far = Math.hypot(x - camera.x, z - camera.z, Math.sin(view.pitch) * view.distance);
  return {
    pan: Math.min(1, Math.max(-1, right / 8)),
    distance: Math.min(1, 1 / (1 + Math.max(0, far - 6) / 12)),
  };
}

// --- Playing named sounds --------------------------------------------------------------------
/** One named sound the game asked for, as the test hook reports it. */
export interface SoundRequest extends Hit {
  name: string;
  group: SoundGroup;
  muted: boolean;
  audible: boolean;
  pan: number;
  distance: number;
}
const requests: SoundRequest[] = [];
const maxVoices = 16;
let voiceEnds: number[] = [];

const clips = new Map<string, Promise<AudioBuffer>>();
function decoded(audio: AudioContext, url: string) {
  let buffer = clips.get(url);
  if (!buffer) {
    buffer = fetch(url)
      .then((response) => response.arrayBuffer())
      .then((data) => audio.decodeAudioData(data));
    buffer.catch(() => clips.delete(url));
    clips.set(url, buffer);
  }
  return buffer;
}

const vary = (): Hit => ({
  pitch: 1 + (Math.random() - 0.5) * 0.12,
  delay: Math.random() * 0.03,
  gain: 0.85 + Math.random() * 0.15,
});
const plain: Hit = { pitch: 1, delay: 0, gain: 1 };
/** A varied recording: up to 6% off pitch and from 60% to full loudness. */
const varyClip = (): Hit => ({
  pitch: 1 + (Math.random() - 0.5) * 0.12,
  delay: 0,
  gain: 0.6 + Math.random() * 0.4,
});

/**
 * Play a named sound, optionally placed at a ground point in tiles and started `after` seconds
 * from now. Returns whether it was sent to the speakers. Unknown names, muting and blocked
 * audio play nothing.
 */
export function playSound(
  name: string,
  options: { at?: { x: number; z: number }; after?: number } = {},
) {
  const sound = sounds.get(name);
  if (!sound) return false;
  if (!started && hasBeenActive()) start();
  const hit = "voice" in sound ? vary() : sound.varied ? varyClip() : { ...plain };
  hit.delay += options.after ?? 0;
  const { pan, distance } = options.at
    ? place(options.at.x, options.at.z)
    : { pan: 0, distance: 1 };
  const audio = graph?.audio;
  if (audio) voiceEnds = voiceEnds.filter((end) => end > audio.currentTime);
  const audible = !muted && started && !paused && !!audio && voiceEnds.length < maxVoices;
  requests.push({ name, group: sound.group, muted, audible, ...hit, pan, distance });
  if (requests.length > 200) requests.shift();
  if (!audible || !graph) return false;
  const { group } = graph;
  try {
    const at = graph.audio.currentTime + 0.01 + hit.delay;
    const out = graph.audio.createGain();
    out.gain.value = hit.gain * distance;
    let tail: AudioNode = out;
    if (pan) {
      const panner = graph.audio.createStereoPanner();
      panner.pan.value = pan;
      tail = out.connect(panner);
    }
    tail.connect(sound.group === "wilderness" ? graph.outdoors.filter : group[sound.group]);
    if ("voice" in sound) {
      const seconds = sound.voice(graph.audio, at, out, hit);
      voiceEnds.push(at + seconds);
      if (sound.group === "labour") duckUnder(hit.delay + seconds);
    } else {
      out.gain.value *= sound.volume;
      const { slice } = sound;
      voiceEnds.push(at + (slice?.seconds ?? 10));
      if (slice) {
        // Fade the slice out over its last second rather than cutting it off.
        const end = at + slice.seconds;
        out.gain.setValueAtTime(out.gain.value, Math.max(at, end - 1));
        out.gain.linearRampToValueAtTime(0, end);
      }
      const context = graph.audio;
      void decoded(context, sound.clip)
        .then((buffer) => {
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = hit.pitch;
          source.connect(out);
          if (slice) source.start(at, slice.from, slice.seconds);
          else source.start(at);
        })
        .catch(() => {});
    }
  } catch {
    // Sound is decoration. The game plays on without it.
  }
  return true;
}

/**
 * A layer that loops a recording at `volume`, from a random point in it so each start sounds
 * different. The recording must loop seamlessly: crossfade its end into its start.
 */
export function loopedClip(clip: string, volume = 1): Layer {
  return (audio, out) => {
    let source: AudioBufferSourceNode | undefined;
    let stopped = false;
    const level = audio.createGain();
    level.gain.value = volume;
    level.connect(out);
    void decoded(audio, clip)
      .then((buffer) => {
        if (stopped) return;
        source = audio.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(level);
        source.start(audio.currentTime, Math.random() * buffer.duration);
      })
      .catch(() => {});
    return () => {
      stopped = true;
      source?.stop();
    };
  };
}

// --- Wilderness layers -----------------------------------------------------------------------
// Each running layer plays through its own level, so layers crossfade and follow signals such
// as the wind's gusts. A layer fading out keeps running, and is reported, until its fade ends
// on the page clock.
interface Running {
  stop(): void;
  level: GainNode;
  /** Cancels the pending stop of a layer fading out. */
  leaving?: () => void;
}
/** The layers wanted now, with their levels from 0 to 1. */
const wanted = new Map<string, number>();
const running = new Map<string, Running>();
/** Seconds a new or dropped layer fades over. */
let fade = 0;

/**
 * Run exactly these wilderness layers, starting and stopping as needed. Pass levels from 0 to
 * 1 to set how loud each plays, and `fadeSeconds` to crossfade layers in and out.
 */
export function setLayers(layers: Iterable<string> | Record<string, number>, fadeSeconds = 0) {
  wanted.clear();
  const entries: [string, number][] =
    Symbol.iterator in layers
      ? [...(layers as Iterable<string>)].map((name) => [name, 1])
      : Object.entries(layers);
  for (const [name, level] of entries) if (layerVoices.has(name)) wanted.set(name, level);
  fade = fadeSeconds;
  syncLayers();
}

/** Glide a running layer to `level`, from 0 to 1, without starting or stopping it. */
export function setLayerLevel(name: string, level: number, seconds = 0.4) {
  if (!wanted.has(name)) return;
  wanted.set(name, level);
  const layer = running.get(name);
  if (graph && layer && !layer.leaving) glide(layer.level, level, seconds);
}

/** The level each gain node is gliding to, so an unchanged level schedules nothing. */
const targets = new WeakMap<AudioParam, number>();
/**
 * Glide an audio parameter towards `value`, nearly there after `seconds`. It never reads the
 * parameter back: Firefox reports a stale value mid-change, so restarting a ramp from it made
 * every 250 ms level update knock the wind and river down, a 4 Hz chug.
 */
function approach(param: AudioParam, value: number, seconds: number) {
  if (!graph || targets.get(param) === value) return;
  targets.set(param, value);
  // A target curve starts from wherever the parameter is, as the audio thread knows it.
  param.setTargetAtTime(value, graph.audio.currentTime, Math.max(0.005, seconds / 4));
}
/** Set an audio parameter at once, cancelling any glide that would carry it elsewhere. */
function jump(param: AudioParam, value: number) {
  if (!graph) return;
  const now = graph.audio.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(value, now);
  targets.set(param, value);
}
function glide(node: GainNode, level: number, seconds: number) {
  approach(node.gain, Math.min(1, Math.max(0, level)), seconds);
}

function stopLayer(name: string) {
  const layer = running.get(name);
  if (!layer) return;
  running.delete(name);
  try {
    layer.stop();
    layer.level.disconnect();
  } catch {
    // Already stopped.
  }
}

function syncLayers() {
  for (const [name, layer] of running)
    if (!wanted.has(name) && !layer.leaving) {
      if (fade > 0 && graph) {
        glide(layer.level, 0, fade);
        layer.leaving = after(fade * 1000, () => stopLayer(name));
      } else stopLayer(name);
    }
  if (!started || !graph) return;
  for (const [name, level] of wanted) {
    const layer = running.get(name);
    if (layer) {
      // A layer wanted back before its fade ended returns from where it is.
      layer.leaving?.();
      layer.leaving = undefined;
      glide(layer.level, level, fade);
      continue;
    }
    try {
      const out = graph.audio.createGain();
      out.gain.value = 0;
      out.connect(indoorLayers.has(name) ? graph.group.wilderness : graph.outdoors.filter);
      const stop = layerVoices.get(name)?.(graph.audio, out) ?? (() => {});
      running.set(name, { stop, level: out });
      glide(out, level, Math.max(fade, 1.5));
    } catch {
      // A layer that fails stays silent.
    }
  }
}

// A small hook for browser tests, beside the scene's `__cabin3d`.
Object.assign(window, {
  __cabinSound: {
    /** The named sounds requested since the last read, oldest first. */
    take: () => requests.splice(0),
    /** The wilderness layers running now. */
    layers: () => [...running.keys()],
    state: () => ({
      started,
      paused,
      muted,
      ...outdoors,
      volumes: { ...volumes },
      /** How loud each group reaches the speakers, after mute, volumes and ducking. */
      heard: Object.fromEntries(groups.map((name) => [name, heard(name)])),
      /** The wilderness dip under labour: 1 when none plays. */
      wildernessDip: dip,
    }),
  },
});
