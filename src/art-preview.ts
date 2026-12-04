import { Cabin } from "./cabin";
import { Campaign } from "./campaign";

const query = new URLSearchParams(location.search);
const mode = query.get("prototype");
export const preview = mode === "art" || mode === "original";
export const detailedPreview = mode === "art";

/** Both comparison views start from the same disposable, playable campaign. */
export function previewCampaign() {
  const campaign = Campaign.start();
  const game = campaign.market.game;
  const cabin = new Cabin({ x: 7, y: 3 }, "south", "realistic");
  cabin.stage = cabin.stages.length;
  cabin.delivered = cabin.recipe;
  game.cabins.push(cabin);
  game.plot({ x: 4, y: 4 }).rawStone = 0;
  game.plot({ x: 5, y: 2 }).rawStone = 0;
  for (const [x, y] of [
    [5, 4],
    [6, 1],
    [8, 1],
    [10, 1],
    [11, 3],
    [12, 5],
  ])
    game.plot({ x, y }).timber = "Tree";
  game.plot({ x: 9, y: 5 }).stock.logs = 6;
  game.position = { x: 8, y: 5 };
  game.selected = { ...game.position };
  const time = query.get("time");
  if (time === "noon") game.daylight = Math.round(game.daylight / 2);
  else if (time !== "sunrise") game.daylight = time === "dusk" ? 20 : 420;
  game.message = "Art preview · Walk south to N12 to collect the fur. Reload to reset.";
  return campaign;
}
