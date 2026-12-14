import { type SoundGroup, setSoundMuted, setVolume, soundMuted, soundVolume } from "./sound";
import { element } from "./ui";

// The sound panel beside the daylight clock: the "Game sounds" mute toggle, and a "Volume"
// disclosure with master, wilderness and labour sliders. Mute silences every group whatever
// the volumes are.

const sliders: [string, SoundGroup | "master"][] = [
  ["volume-master", "master"],
  ["volume-wilderness", "wilderness"],
  ["volume-labour", "labour"],
];

/** Show the sound panel and wire its controls to the sound module. */
export function soundPanel() {
  element("sound-panel").hidden = false;
  const toggle = element("season-sounds");
  function showToggle() {
    toggle.textContent = soundMuted() ? "Sound off" : "Sound on";
    toggle.setAttribute("aria-pressed", String(!soundMuted()));
  }
  showToggle();
  toggle.onclick = () => {
    setSoundMuted(!soundMuted());
    showToggle();
  };

  const opener = element("sound-levels-toggle");
  const levels = element("sound-levels");
  const open = (value: boolean) => {
    levels.hidden = !value;
    opener.setAttribute("aria-expanded", String(value));
  };
  opener.onclick = () => open(opener.getAttribute("aria-expanded") !== "true");
  // Escape closes the panel only: a building placement stays in hand.
  levels.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    open(false);
    opener.focus();
  });

  for (const [id, group] of sliders) {
    const slider = element(id) as HTMLInputElement;
    slider.value = String(Math.round(soundVolume(group) * 100));
    slider.setAttribute("aria-valuetext", `${slider.value}%`);
    slider.oninput = () => {
      setVolume(group, Number(slider.value) / 100);
      slider.setAttribute("aria-valuetext", `${slider.value}%`);
    };
    // The arrow keys move the slider here, rather than walking the settler.
    slider.addEventListener("keydown", (event) => {
      if (event.key.startsWith("Arrow")) event.stopPropagation();
    });
  }
}
