import { preview, previewCampaign } from "./art-preview";
import {
  autumnRainDay,
  Campaign,
  campaignKey,
  coldSpellDay,
  finalDay,
  restWeekNights,
  shortDate,
  winterDay,
} from "./campaign";
import { ordinaryNightFuel, fuelCoverage } from "./firewood";
import type { WorkOrder } from "./haul";
import { isTent } from "./night";
import { pailDrinks, pantryReserves } from "./rations";
import { campReadiness } from "./camp-readiness";
import { road } from "./market";
import { renderMerchant, roadDirections } from "./market-panel";
import { button, confirmDaylight, element, heading, needsTime, paragraph, showMessage } from "./ui";
import { distance } from "./world";

function restart() {
  try {
    localStorage.removeItem(campaignKey);
  } catch (e) {
    if (!(e instanceof DOMException && e.name === "SecurityError")) {
      showMessage("The browser could not remove this save.");
      return;
    }
  }
  location.reload();
}

export function openCampaign() {
  if (preview) return { campaign: previewCampaign(), haul: undefined };
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(campaignKey);
  } catch {
    // The campaign is playable without storage.
  }

  element("seeds").hidden = element("seed-label").hidden = false;
  if (!saved) return { campaign: Campaign.start(), haul: undefined };
  try {
    return Campaign.resume(saved);
  } catch {
    paragraph(element("night"), "This campaign save could not be opened.");
    button(element("night"), "Discard save and start a fresh First winter", restart);
    throw Error("Unreadable First winter save");
  }
}

export function renderCampaign(
  campaign: Campaign,
  haul: WorkOrder | undefined,
  render: () => void,
  rest: () => void,
  restWeek: () => void,
) {
  const { market } = campaign;
  const { game, spring } = market;
  const box = element("night");
  const town = element("town");
  const guideOpen = box.querySelector("details")?.open;
  box.replaceChildren();
  town.replaceChildren();
  town.hidden = !market.inTown;
  element("map-panel").hidden = market.inTown;
  element("field-notes").hidden = market.inTown || campaign.ended;
  const weather = campaign.weatherTonight ? ` · ${campaign.weatherTonight} tonight` : "";
  const left = (days: number, unit: string) => (days === 1 ? `1 ${unit}` : `${days} ${unit}s`);
  element("calendar").textContent =
    spring.day > finalDay
      ? `${campaign.season} · Day ${spring.day}`
      : spring.day >= winterDay
        ? `${campaign.season} · Day ${spring.day} · Thaw after ${shortDate(finalDay)}, ${left(finalDay - spring.day + 1, "night")} left${weather}`
        : `${campaign.season} · Day ${spring.day} · Winter begins ${shortDate(winterDay)}, in ${left(winterDay - spring.day, "day")}${weather}`;
  element("seeds").textContent = `${spring.seeds.turnip} turnip · ${spring.seeds.squash} squash`;
  element("purse").textContent = `${market.coins} coin${market.coins === 1 ? "" : "s"}`;
  if (!campaign.ended) {
    const guide = document.createElement("details");
    guide.open =
      guideOpen ?? !window.matchMedia("(min-width: 821px) and (max-height: 800px)").matches;
    const summary = document.createElement("summary");
    summary.textContent = "Stores and field guide";
    guide.append(summary);
    if (campaign.dawnNote) paragraph(box, campaign.dawnNote);
    paragraph(box, campReadiness(campaign));
    if (spring.day < winterDay)
      paragraph(
        guide,
        `For a full day tomorrow, keep a meal and a drink with you or where you sleep, and sleep beside a lit fire in your tent or cabin. Each lit fire burns ${campaign.fuelTonight} firewood tonight.`,
      );
    if (game.load.water) paragraph(box, `Drinking pail · ${game.load.water}/${pailDrinks} drinks`);
    const { meals, drinks } = pantryReserves(game);
    paragraph(
      guide,
      `Pantry reserves · ${meals} meal${meals === 1 ? "" : "s"} · ${drinks} drink${drinks === 1 ? "" : "s"} · Each winter night uses 1 portion and 1 water.`,
    );
    const covered = game.plots.reduce(
      (pieces, { site }) =>
        pieces + (site?.kind === "Covered woodpile" && site.complete ? site.stored : 0),
      0,
    );
    const loaded = game.cabins.reduce((pieces, cabin) => pieces + cabin.hearth.fuel, 0);
    paragraph(
      guide,
      `Covered woodpiles · ${fuelCoverage(covered)}. In hearths · ${loaded} firewood.`,
    );
    if (game.storageStock)
      paragraph(
        guide,
        `Storage area · ${game.storageStock.firewood} firewood available to lit fires.`,
      );
    if (spring.day === winterDay - 1 && (!meals || !drinks)) {
      const missing = [!meals && "meal", !drinks && "drink"].filter(Boolean).join(" and ");
      paragraph(
        box,
        `Winter starts tomorrow. Store your first ${missing} in a finished pantry while the days are long.`,
      );
    }
    if (spring.day >= winterDay) {
      const fuel = campaign.fuelTonight;
      paragraph(
        box,
        campaign.weatherTonight === "Cold spell"
          ? `Cold spell · The hearth needs ${fuel} firewood tonight (${fuel - ordinaryNightFuel} extra).`
          : `Winter night · The hearth needs ${fuel} firewood tonight.`,
      );
      if (campaign.unheated)
        paragraph(box, "Last night was unheated. Another unheated night will force a retreat.");
      const shelter = campaign.shelter;
      if (isTent(shelter))
        paragraph(
          box,
          "The tent loses warmth on a winter night, even beside a campfire. Sleep in a finished cabin with a lit hearth.",
        );
      else if (!campaign.warmShelter(shelter))
        paragraph(
          box,
          "Before resting, light the hearth in a finished cabin and leave enough split firewood in the hearth or storage area.",
        );
      if (!meals)
        paragraph(
          box,
          `${campaign.rations.hungry ? "Hungry after a missed meal. Another missed meal forces retreat." : "No meal for tonight."} Store food in a finished pantry before resting.`,
        );
      if (!drinks)
        paragraph(
          box,
          `${campaign.rations.thirsty ? "Thirsty after a missed drink. Another missed drink forces retreat." : "No drinking water for tonight."} Fill the drinking pail at the stream or well and store it in a finished pantry before resting.`,
        );
    }
    const sowBy = campaign.lastTurnipSowingDay;
    if (spring.day <= sowBy)
      paragraph(
        guide,
        `Autumn turnips need ${spring.growing.crops.turnip.days} growing days. Sow by ${shortDate(sowBy)} to lift them before winter, and water each bed once a week.`,
      );
    if (spring.day >= coldSpellDay - restWeekNights && spring.day < coldSpellDay)
      paragraph(
        box,
        `Cold spell forecast for ${shortDate(coldSpellDay)} · The hearth will need ${ordinaryNightFuel * 2} firewood that night.`,
      );
    if (spring.day >= autumnRainDay - restWeekNights && spring.day <= autumnRainDay) {
      const forecast =
        campaign.weatherTonight === "Rain"
          ? "Rain tonight"
          : `Rain forecast for ${shortDate(autumnRainDay)}`;
      paragraph(
        box,
        `${forecast} · One piece of firewood in each outdoor ground stack will spoil. Store split wood in a covered woodpile to keep it dry.`,
      );
    }
    if (market.inTown) renderMerchant(town, market, render);
    else paragraph(guide, roadDirections);
    box.append(guide);
    const busy = !!haul && !haul.finished && !haul.paused;
    if (market.inTown || (!distance(game.position, road) && !distance(game.selected, road)))
      button(
        market.inTown ? town : element("actions"),
        `${market.inTown ? "Walk home" : "Walk to town"} · ${market.roadMinutes} min`,
        async () => {
          const cost = market.roadMinutes;
          const warning = !market.inTown && campaign.restWarning({ minutes: cost }, cost);
          if (warning && !(await confirmDaylight(`Walking to town takes ${cost} min.`, warning)))
            return;
          market.travel();
          render();
        },
        busy || game.planning || game.daylight < market.roadMinutes,
        {
          reason: busy
            ? "Haul in progress"
            : game.planning
              ? "Close the build menu first"
              : needsTime(market.roadMinutes, game.daylight),
        },
      );
    button(box, `Rest until tomorrow · ${game.daylight} min`, rest, busy || game.planning, {
      reason: busy ? "Haul in progress" : "Close the build menu first",
    });
    button(
      box,
      campaign.weekEnd > finalDay
        ? "Rest until the thaw"
        : `Rest a week · until ${shortDate(campaign.weekEnd)}`,
      restWeek,
      busy || game.planning,
      { reason: busy ? "Haul in progress" : "Close the build menu first" },
    );
  } else if (campaign.retreat) {
    heading(box, "Retreat to town");
    paragraph(
      box,
      campaign.retreat === "cold"
        ? "Two unheated nights forced you to retreat from the cold."
        : `Two nights without ${campaign.retreat === "hunger" ? "food" : "drinking water"} forced a retreat from ${campaign.retreat}.`,
    );
  } else {
    heading(box, "Spring thaw");
    paragraph(box, "The stream runs clear again. You kept the homestead through the winter.");
  }
  if (preview) {
    paragraph(box, "Art preview · Changes last until reload. Your ordinary campaign is untouched.");
    button(box, "Reset art preview", () => location.reload());
    button(box, "Return to ordinary campaign", () => location.assign(location.pathname));
    return;
  }
  button(box, "Save First winter", () => {
    try {
      campaign.save(haul);
      showMessage("First winter saved in this browser.");
    } catch {
      showMessage("The browser could not save this campaign.");
    }
  });
  button(box, "Start a fresh First winter", () => {
    if (campaign.ended || window.confirm("Discard this campaign and its save?")) restart();
  });
}
