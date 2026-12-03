import { type Market, marketRules, road, saleOffers } from "./market";
import { button, heading, paragraph } from "./ui";
import { coordinate, minutes, room } from "./world";

export const roadDirections = `Use Find town road to locate ${coordinate(road)} on the east edge. From there, Walk to town takes ${marketRules.roadMinutes} min each way, double with a load. Trapline by the river.`;

function showOrder(town: HTMLElement, market: Market, render: () => void) {
  const { firewood, payment } = marketRules.order;
  heading(town, "Firewood order");
  if (market.order === "paid") {
    paragraph(town, `Order paid · ${firewood} firewood delivered for ${payment} coins.`);
  } else if (market.order === "offered") {
    button(town, `Take order · ${firewood} firewood for ${payment} coins · no fee`, () => {
      market.order = "accepted";
      market.game.message = "Bring split firewood to the merchant.";
      render();
    });
  } else {
    button(
      town,
      `Deliver ${firewood} firewood · receive ${payment} coins`,
      () => {
        market.deliverFirewood();
        market.game.message = "The merchant paid for the firewood.";
        render();
      },
      market.game.load.firewood < firewood,
      { reason: `Needs ${firewood} firewood, ${market.game.load.firewood} carried` },
    );
  }
}

export function renderMerchant(town: HTMLElement, market: Market, render: () => void) {
  const { game } = market;
  heading(town, "River town merchant");
  paragraph(
    town,
    `${market.seedStock} turnip seed${market.seedStock === 1 ? "" : "s"} in stock · ${marketRules.seedPrice} coins each`,
  );
  button(town, `Buy 1 turnip seed · ${marketRules.seedPrice} coins`, () => {
    game.message = market.buySeed();
    render();
  });
  if (market.foodStock !== undefined) {
    paragraph(town, "No squash seed in autumn · squash needs a long frost-free summer.");
    paragraph(
      town,
      `${market.foodStock} food portion${market.foodStock === 1 ? "" : "s"} in stock · ${marketRules.foodPrice} coins each. Walk home with food · ${marketRules.roadMinutes * minutes.loadedStep} min.`,
    );
    button(
      town,
      `Buy 1 food portion · ${marketRules.foodPrice} coins`,
      () => {
        game.message = market.buyFood();
        render();
      },
      !market.foodStock || !room(game.load, "food"),
      { reason: market.foodStock ? "Pack full" : "Sold out" },
    );
  }
  paragraph(
    town,
    `Food portions purchased · ${market.purchased.food} · Furs purchased · ${market.purchased.fur}`,
  );
  for (const offer of saleOffers)
    button(
      town,
      `Sell 1 ${offer.material} · ${offer.price} coins`,
      () => {
        market.sell(offer);
        game.message = `Sold 1 ${offer.material}.`;
        render();
      },
      !game.load[offer.material],
      { reason: `No ${offer.material} carried` },
    );
  showOrder(town, market, render);
}
