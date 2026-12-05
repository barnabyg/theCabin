import { cabinStageCount } from "./cabin";
import { heatedNights } from "./camp-readiness";
import { type Campaign, coldSpellDay, finalDay, shortDate, winterDay } from "./campaign";
import { cropReady } from "./garden";
import { plotTiles } from "./map-grid";
import { marketRules, road, trapline } from "./market";
import { pantryReserves } from "./rations";
import { coordinate } from "./world";

type Lesson = [title: string, hint: string];

const furHint = `For seed money, collect a fur (an animal pelt) at the trapline at ${coordinate(trapline)} once a day. Carry it to ${coordinate(road)}, choose Walk to town, then Sell 1 fur.`;

export function plantingPlan(campaign: Campaign) {
  const { game, spring } = campaign.market;
  const nights = finalDay + 1 - Math.max(spring.day, winterDay);
  const reserves = pantryReserves(game);
  const missing = nights - reserves.meals;
  const crop = spring.growing.crops.turnip;
  const target = Math.ceil(missing / crop.yield);
  const planted = game.plots.filter(
    ({ site }) => site?.kind === "Garden" && site.crop?.variety === "turnip",
  ).length;
  const more = target - planted;
  const deadline = shortDate(campaign.lastTurnipSowingDay);
  let heading = "";
  let message = "";
  if (spring.day < winterDay && missing > 0) {
    if (spring.day <= campaign.lastTurnipSowingDay) {
      const next =
        more > 0 ? `Plant ${more} more, one seed per bed.` : "Enough planted if all mature.";
      heading = `Sow and water by ${deadline}.`;
      const stored = reserves.meals ? ` You have ${reserves.meals} stored.` : "";
      message = `${planted} of ${target} turnip ${target === 1 ? "bed" : "beds"} planted. ${next} Winter takes ${nights} meals.${stored} At ${crop.yield} meals per bed, ${target} ${target === 1 ? "bed yields" : "beds yield"} ${target * crop.yield}. Water every ${spring.growing.moistDays} days for ${crop.days} growing days. Harvest and store the food in a finished pantry before winter.`;
    } else {
      heading = `The ${deadline} sowing deadline has passed.`;
      message = `Tend existing beds and store the harvest. Buy food in town if you fall short of ${nights} winter meals.`;
    }
  }
  return { nights, reserves, more, heading, message };
}

// Interrupt construction for ripe or dry beds. While crops grow, keep building.
function gardenLesson(campaign: Campaign, more: number): Lesson | undefined {
  const { game, spring, coins, seedStock, inTown } = campaign.market;
  const { growing } = spring;
  let empty: string | undefined;
  let dry: string | undefined;
  for (const [i, plot] of game.plots.entries()) {
    if (plot.site?.kind !== "Garden") continue;
    const tile = coordinate(plotTiles[i]);
    const crop = plot.site.crop;
    if (!crop) {
      empty ??= tile;
      continue;
    }
    if (cropReady(crop, growing))
      return [
        "Garden Â· Harvest your crop",
        `At ${tile}, choose Harvest ${crop.variety}. Pick up the food it leaves on the ground and take it to a finished pantry.`,
      ];
    const needed = growing.crops[crop.variety].days - crop.days;
    if (!crop.moist && needed < winterDay - spring.day) dry ??= tile;
  }
  if (dry)
    return [
      "Garden Â· Water your crop",
      `Fill the watering can at the stream or a well. At ${dry}, choose Water crop. Water again when the soil dries, about every ${growing.moistDays} days.`,
    ];
  if (more <= 0 || spring.day > campaign.lastTurnipSowingDay) return;
  const deadline = shortDate(campaign.lastTurnipSowingDay);
  if (spring.seeds.turnip && inTown)
    return [
      "Garden Â· Take the seed home",
      "Choose Walk home, then prepare a garden bed near the stream or a well.",
    ];
  if (spring.seeds.turnip)
    return empty
      ? [
          "Garden Â· Sow turnips",
          `Walk to ${empty} and choose Sow turnip. Water the bed today so it starts growing tonight.`,
        ]
      : [
          "Garden Â· Prepare a bed",
          `Open the Build menu, choose Garden and click a free tile for each new bed. Choose Sow turnip by ${deadline}.`,
        ];
  if (!seedStock) return;
  if (coins < marketRules.seedPrice)
    return ["Garden Â· Earn seed money", `${furHint} Sow by ${deadline}.`];
  const travel = inTown
    ? ""
    : `Choose Find town road, walk to ${coordinate(road)} and choose Walk to town. `;
  return [
    "Garden Â· Buy turnip seed",
    `${travel}Buy a turnip seed for ${marketRules.seedPrice} coins. Sow by ${deadline} to allow ${growing.crops.turnip.days} growing days.`,
  ];
}

function storesLesson(
  campaign: Campaign,
  nights: number,
  { meals, drinks }: ReturnType<typeof pantryReserves>,
): Lesson | undefined {
  const { game, spring } = campaign.market;
  const pantry = game.plots.findIndex((p) => p.site?.kind === "Pantry" && p.site.complete);
  if (pantry < 0) {
    const site = game.plots.findIndex((p) => p.site?.kind === "Pantry");
    return site < 0
      ? [
          "Stores Â· Build a pantry",
          "Choose Pantry in the Build menu and place it near the cabin. Deliver logs and finish construction to store winter meals and drinking water.",
        ]
      : [
          "Stores Â· Finish your pantry",
          `Bring logs to ${coordinate(plotTiles[site])}, deliver them and finish building. Winter rations must be inside a finished pantry.`,
        ];
  }
  const store = coordinate(plotTiles[pantry]);
  const harvest = game.plots.findIndex((p) => p.site?.kind === "Garden" && p.stock.food > 0);
  const source =
    harvest >= 0
      ? `Pick up food at ${coordinate(plotTiles[harvest])}.`
      : "Buy food in town if the harvest falls short.";
  const food: Lesson = [
    `Stores Â· ${meals}/${nights} meals`,
    `${game.load.food ? "" : `${source} `}Carry food to ${store} and choose Store harvest. Each winter night takes one meal.`,
  ];
  // Fill the pantry with water while crops grow. In winter, cover tonight first.
  const collectHarvest = spring.day < winterDay && harvest >= 0 && !game.load.water;
  const hungryTonight = spring.day >= winterDay && meals === 0;
  if (meals < nights && (game.load.food || collectHarvest || hungryTonight)) return food;
  if (drinks < nights)
    return [
      `Stores Â· ${drinks}/${nights} drinks`,
      `Fill the drinking pail at the stream or a well. At ${store}, choose Store drinking water. Set aside one drink per winter night.`,
    ];
  if (meals < nights) return food;
}

export function winterLesson(
  campaign: Campaign,
  foodPlan: ReturnType<typeof plantingPlan>,
): Lesson {
  const { game, spring } = campaign.market;
  const { nights: winterNights, reserves, more } = foodPlan;
  if (spring.day < winterDay && reserves.meals < winterNights) {
    const garden = gardenLesson(campaign, more);
    if (garden) return garden;
  }
  const cabins = game.cabins.filter((c) => c.complete);
  if (!cabins.length) {
    const plan = game.cabins[0];
    if (!plan)
      return [
        "Cabin Â· Reserve a site",
        "Choose Cabin in the Build menu. Place it on clear ground and choose Reserve footprint.",
      ];
    return [
      `Cabin Â· Stage ${plan.stage + 1} of ${cabinStageCount} Â· ${plan.nextStage.label}`,
      `Select the cabin at ${coordinate(plan.deliverySpot)}. Use Next step to gather materials, deliver them and build.`,
    ];
  }

  // A lit hearth also burns in autumn. Use the same projection as Camp readiness
  // so rain, other fires and the cold spell count towards the fuel needed.
  const end = finalDay + 1;
  const options = cabins.map((cabin) => ({
    cabin,
    heat: heatedNights(game, cabin, spring.day, end),
  }));
  const { cabin, heat } = options.sort(
    (a, b) =>
      b.heat - a.heat ||
      Number(b.cabin === campaign.shelter) - Number(a.cabin === campaign.shelter),
  )[0];
  const home = coordinate(cabin.deliverySpot);
  const light: Lesson = [
    "Hearth Â· Light the cabin fire",
    `Inside the cabin at ${home}, use Add firewood and Light hearth. Split logs for fuel. Keep extra pieces in marked storage.`,
  ];
  if (spring.day >= winterDay && !campaign.warmShelter(cabin))
    return cabin.hearth.lit
      ? [
          "Hearth Â· Feed the fire",
          `Tonight needs ${campaign.fuelTonight} firewood in the hearth at ${home} or marked storage. Sleep inside the cabin.`,
        ]
      : light;

  const stores = storesLesson(campaign, winterNights, reserves);
  if (stores) return stores;
  if (!cabin.hearth.lit) return light;
  const remaining = end - spring.day;
  if (heat < remaining) {
    const spell =
      spring.day <= coldSpellDay ? ` Allow two pieces on ${shortDate(coldSpellDay)}.` : "";
    return [
      `Hearth Â· ${heat}/${remaining} nights heated`,
      `Add split firewood at ${home} or leave it in marked storage. Other lit fires also draw from storage.${spell}`,
    ];
  }
  if (campaign.shelter !== cabin)
    return [
      "Winter Â· Return to the cabin",
      `Your winter stores are ready. Walk inside the heated cabin at ${home} before resting.`,
    ];
  return [
    "Tutorial complete Â· Ready through the thaw",
    "Your pantry covers the remaining winter nights and this hearth has fuel through the thaw. Rest here and check Camp readiness before advancing several days.",
  ];
}
