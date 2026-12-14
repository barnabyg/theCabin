import type { Campaign } from "./campaign";
import { defineClip, onSoundReady, playSound } from "./sound";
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
  Autumn: "",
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

/** Returns the per-render update that plays a cue when the season or weather changes. */
export function seasonSounds() {
  let cue = "";
  let played = false;
  // A cue that could not play yet plays when audio unlocks or is unmuted.
  const play = () => {
    if (cue && !played) played = playSound(cue);
  };
  onSoundReady(play);
  return (campaign: Campaign) => {
    const next = cues[campaign.weatherTonight ?? campaign.season];
    if (next === cue) return;
    cue = next;
    played = false;
    play();
  };
}
