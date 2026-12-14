import type { Campaign } from "./campaign";
import { defineClip, defineSound, type Hit, onSoundReady, playSound } from "./sound";
import spring from "./art/spring.mp3";
import summer from "./art/summer.mp3";
import rain from "./art/rain.mp3";
import winter from "./art/winter.mp3";
import cold from "./art/cold.mp3";
import thaw from "./art/thaw.mp3";

// One-shot cues when the season or tonight's weather changes, in the cues group.
const cues = {
  Spring: "cue-spring",
  Summer: "cue-summer",
  Autumn: "cue-autumn",
  Winter: "cue-winter",
  Thaw: "cue-thaw",
  Rain: "cue-rain",
  "Cold spell": "cue-cold",
};
for (const [name, clip] of [
  ["cue-spring", spring],
  ["cue-summer", summer],
  ["cue-winter", winter],
  ["cue-thaw", thaw],
  ["cue-rain", rain],
  ["cue-cold", cold],
])
  defineClip(name, "cues", clip, 0.5);

// Autumn has no recording, so its cue is made in code: a cold gust swelling through the
// woods and sweeping dry leaves across the clearing, then dying away.
let noise: AudioBuffer | undefined;
function white(audio: AudioContext) {
  if (noise?.sampleRate === audio.sampleRate) return noise;
  noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}
function autumnGust(audio: AudioContext, at: number, out: AudioNode, { pitch }: Hit) {
  const seconds = 4.5;
  const gust = audio.createBufferSource();
  gust.buffer = white(audio);
  gust.loop = true;
  const body = audio.createBiquadFilter();
  body.type = "lowpass";
  body.Q.value = 0.7;
  body.frequency.setValueAtTime(300 * pitch, at);
  body.frequency.linearRampToValueAtTime(900 * pitch, at + 1.6);
  body.frequency.exponentialRampToValueAtTime(250 * pitch, at + seconds);
  const swell = audio.createGain();
  swell.gain.setValueAtTime(0.0001, at);
  swell.gain.exponentialRampToValueAtTime(0.35, at + 1.6);
  swell.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gust.connect(body).connect(swell).connect(out);
  gust.start(at);
  gust.stop(at + seconds + 0.05);
  // Dry leaves skittering: short papery scratches, thickest as the gust peaks.
  for (let i = 0; i < 70; i++) {
    const t = at + 0.6 + Math.random() * 2.8;
    const peak = 0.12 * Math.exp(-(((t - at - 1.8) / 1) ** 2));
    const leaf = audio.createBufferSource();
    leaf.buffer = white(audio);
    const dry = audio.createBiquadFilter();
    dry.type = "bandpass";
    dry.frequency.value = (2500 + Math.random() * 3000) * pitch;
    dry.Q.value = 2;
    const scratch = audio.createGain();
    const length = 0.02 + Math.random() * 0.06;
    scratch.gain.setValueAtTime(0.0001, t);
    scratch.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + 0.004);
    scratch.gain.exponentialRampToValueAtTime(0.0001, t + length);
    leaf.connect(dry).connect(scratch).connect(out);
    leaf.start(t, Math.random() * 1.5, length + 0.02);
  }
  return seconds;
}
defineSound("cue-autumn", "cues", autumnGust);

/**
 * Returns the per-render update that plays a cue when the season changes or new weather
 * comes. Clearing weather plays nothing: the season it clears to has already been heard.
 */
export function seasonSounds() {
  let season: Campaign["season"] | undefined;
  let weather: Campaign["weatherTonight"];
  let cue = "";
  let played = false;
  // A cue that could not play yet plays when audio unlocks or is unmuted.
  const play = () => {
    if (cue && !played) played = playSound(cue);
  };
  onSoundReady(play);
  return (campaign: Campaign) => {
    const next = campaign.weatherTonight;
    const comes = next && next !== weather ? next : season !== campaign.season && campaign.season;
    season = campaign.season;
    weather = next;
    if (!comes) return;
    cue = cues[comes];
    played = false;
    play();
  };
}
