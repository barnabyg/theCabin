import { daylightOn, harvestAlmanac } from "./calendar";
import { harvestProgress, type Spring, springDays } from "./spring";
import { growGardens } from "./garden";
import { saveKey, resumeSpring, saveSpring } from "./spring-save";
import { button, element, heading, paragraph, showMessage } from "./ui";
import type { Homestead } from "./world";
import type { WorkOrder } from "./haul";

export function openSavedHarvest() {
  let saved: string | null;
  try {
    saved = localStorage.getItem(saveKey);
  } catch {
    return;
  }
  if (saved === null) return;
  document.title = "The Cabin · First harvest";
  element("scenario-title").textContent = "First harvest";
  element("objective").textContent =
    "Dig a well, build a pantry and store a harvest in it before frost.";
  for (const id of ["seed-label", "seeds"]) element(id).hidden = false;
  try {
    return resumeSpring(saved);
  } catch {
    const box = element("night");
    paragraph(box, "Your spring save could not be opened in this build.");
    button(box, "Discard spring save and return to First winter", discard);
    element("build").hidden = true;
    throw Error("Unreadable First harvest save");
  }
}

function discard() {
  try {
    localStorage.removeItem(saveKey);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "SecurityError")) {
      showMessage("The browser could not remove the save.");
      return;
    }
  }
  location.assign(location.pathname);
}

export function renderSpring(
  game: Homestead,
  spring: Spring,
  haul: WorkOrder | undefined,
  rest: () => void,
) {
  element("calendar").textContent =
    spring.day > springDays
      ? "First frost"
      : `Spring · Day ${spring.day} of ${springDays} · Frost after day ${springDays}`;
  element("seeds").textContent = `${spring.seeds.turnip} turnip · ${spring.seeds.squash} squash`;
  const box = element("night");
  box.replaceChildren();
  box.hidden = game.planning;
  const { stored, pantry, well } = harvestProgress(game);
  if (spring.won) {
    heading(box, "Harvest secured");
    paragraph(box, `Your well and pantry are ready. You stored ${stored} portions before frost.`);
  } else if (spring.ended) {
    heading(box, "Retreat to town");
    if (!stored) paragraph(box, "Frost arrived with no harvest in the pantry.");
    if (!pantry) paragraph(box, "The pantry was unfinished at frost.");
    if (!well) paragraph(box, "The well was unfinished at frost.");
  } else {
    const ready = (done: boolean) => (done ? "Ready" : "Unfinished");
    paragraph(
      box,
      `Well · ${ready(well)} · Pantry · ${ready(pantry)} · Stored · ${stored} portions`,
    );
    button(
      box,
      `Rest until tomorrow · ${game.daylight} min`,
      rest,
      !!haul && !haul.finished && !haul.paused,
      { reason: "Haul in progress" },
    );
  }
  button(box, "Save spring day", () => {
    try {
      saveSpring(game, spring, haul);
      showMessage("Spring day saved in this browser.");
    } catch {
      showMessage("The browser could not save this spring day.");
    }
  });
  button(box, "Discard spring save and return to First winter", () => {
    if (window.confirm("Discard this spring run and its save?")) discard();
  });
}

export function nextSpringDay(game: Homestead, spring: Spring) {
  growGardens(game.plots);
  spring.rest();
  game.daylight = spring.ended ? 0 : daylightOn(harvestAlmanac, spring.day);
  game.planning = false;
  game.message = spring.ended ? "First frost." : "A new spring day.";
}
