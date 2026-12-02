import { expect, test, type Page } from "@playwright/test";
import {
  finishDeliveredCabin,
  action,
  fellTree,
  selectTile,
  walkTo,
  pointDoorAt,
} from "./controls";

const night = (page: Page) => page.locator("#night");

/** Pitch the tent where the settler starts at G6 and build its campfire. */
async function pitchCamp(page: Page) {
  await action(page, /^Pitch tent/);
  await action(page, /^Build campfire/);
  await expect(night(page)).toContainText(
    "Tent · Pitched · Campfire · Built · Firewood at camp · 0/4",
  );
}

/** Fell and buck D4, drag `logs` of its logs to the tent at G6 and split each there. */
async function splitAtCamp(page: Page, logs: number) {
  await walkTo(page, "D4");
  await fellTree(page);
  for (let log = 0; log < logs; log++) {
    await walkTo(page, "D4");
    await action(page, /^Pick up logs/);
    await walkTo(page, "G6");
    await action(page, /^Split 1 log → 3 firewood · 105 min/);
  }
}

test("Making camp opens as a one-day tutorial without the build menu", async ({ page }) => {
  await page.goto("/?scenario=camp");
  await expect(page).toHaveTitle("The Cabin · Making camp");
  await expect(page.getByRole("heading", { name: "Making camp" })).toBeVisible();
  await expect(page.locator("#calendar")).toHaveText("TUTORIAL · ONE DAY");
  await expect(page.locator("#objective")).toHaveText(
    "Pitch the tent, lay in firewood and keep the campfire burning until dawn.",
  );
  await expect(page.locator("#clock-date")).toHaveText("1 November 1750");
  await expect(page.locator("#message")).toHaveText(
    "Daybreak, 1 November. Make camp and lay in firewood before nightfall.",
  );
  const links = page.getByRole("navigation", { name: "Scenario" }).getByRole("link");
  await expect(links).toHaveText(["First winter", "Market day"]);
  // The cabin is not part of the tutorial.
  await expect(page.locator("#build")).toBeHidden();
  await expect(page.getByRole("button", { name: /storage area/ })).toHaveCount(0);
  await expect(night(page)).toContainText("Before nightfall");
  await expect(night(page)).toContainText(
    "Tent · Packed · Campfire · None · Firewood at camp · 0/4",
  );
  await expect(night(page)).toContainText("Pitch the tent on open ground");
  // The old One cold night addresses open Making camp, and every scenario links back to it.
  for (const old of ["/?scenario=night", "/?scenario=camp"]) {
    await page.goto(old);
    await expect(page.getByRole("heading", { name: "Making camp" })).toBeVisible();
  }
  for (const scenario of ["market", "winter"]) {
    await page.goto(`/?scenario=${scenario}`);
    await expect(page.locator("#camp-tutorial")).toBeHidden();
    await page.getByRole("link", { name: "Making camp" }).click();
    await expect(page.getByRole("heading", { name: "Making camp" })).toBeVisible();
  }
});

test("win Making camp: pitch the tent, split firewood and feed the campfire until dawn", async ({
  page,
}) => {
  await page.goto("/?scenario=camp");
  const guide = page.locator("#camp-tutorial");
  await expect(guide).toContainText("1 of 5");
  await guide.locator("summary").click();
  await pitchCamp(page);
  await expect(page.locator("#tutorial-step")).toBeHidden();
  await guide.locator("summary").click();
  await expect(guide).toContainText("3 of 5");
  await walkTo(page, "D4");
  await expect(night(page)).toContainText("Be back at the tent on G6 with 4 split firewood");
  await splitAtCamp(page, 2);
  await expect(night(page)).toContainText("Firewood at camp · 4/4");
  await expect(guide).toContainText("4 of 5");
  await expect(night(page)).toContainText("Enough fuel for all four watches");
  await action(page, /^Add firewood/);
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await action(page, /^Wait for nightfall/);
  for (let watch = 0; watch < 3; watch++) {
    await action(page, /^Keep watch/);
    await expect(night(page)).toContainText("Warmth · 3/3");
    if (watch < 2) await action(page, /^Add firewood/);
  }
  await action(page, /^Keep watch/);
  await expect(page.getByRole("heading", { name: "Dawn at the camp" })).toBeVisible();
  await expect(guide).toContainText("Tutorial complete");
  await expect(night(page)).toContainText("your camp is made");
  await expect(page.locator("#clock-label")).toHaveText("FIRST NIGHT");
  await action(page, /^Start again at daybreak/);
  await expect(page.locator("#clock")).toHaveText("10h 19m");
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  await expect(night(page)).toContainText("Firewood at camp · 0/4");
});

test("marked storage sustains a lit campfire for the remaining watches", async ({ page }) => {
  await page.goto("/?build=cabin");
  await pitchCamp(page);
  await splitAtCamp(page, 1);
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await walkTo(page, "H6");
  await action(page, /^Mark storage area/);
  await walkTo(page, "D4");
  await action(page, /^Pick up logs/);
  await walkTo(page, "H6");
  await action(page, /^Split 1 log/);
  await walkTo(page, "G6");
  await action(page, /^Wait for nightfall/);
  for (let left = 3; left > 0; left--) {
    await expect(night(page)).toContainText(`Storage area · ${left} firewood`);
    await action(page, /^Keep watch/);
    await expect(night(page)).toContainText("Campfire · 1 firewood · Lit");
    await expect(night(page)).toContainText("Warmth · 3/3");
  }
  await action(page, /^Keep watch/);
  await expect(page.getByRole("heading", { name: "Dawn at the camp" })).toBeVisible();
});

test("letting the campfire die forces the retreat from camp", async ({ page }) => {
  await page.goto("/?scenario=camp");
  await pitchCamp(page);
  await splitAtCamp(page, 1);
  await expect(night(page)).toContainText("Short by 1 firewood for four lit watches");
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await action(page, /^Wait for nightfall/);
  await action(page, /^Keep watch/);
  // The only piece burned out in the first watch; the settler lets the fire die.
  await expect(night(page)).toContainText("Campfire · 0 firewood · Unlit");
  await expect(night(page)).toContainText("Warmth · 3/3");
  await action(page, /^Keep watch/);
  await expect(night(page)).toContainText("Warmth · 1/3");
  await action(page, /^Keep watch/);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
  await expect(night(page)).toContainText("The campfire died down");
});

// The `?build=cabin` test path keeps the 1 November clearing and offers the quick cabin, whose
// hearth night First winter's cabins share. The cabin stands at K2 among the trees at J2, N2 and
// M1, with its door at L3, because felling and bucking a tree takes over two hours.
test.describe("a night in the quick cabin", () => {
  async function furnish(page: Page) {
    await page.goto("/?build=cabin");
    await action(page, /^Build menu/);
    await pointDoorAt(page, "L3");
    await action(page, /^Reserve footprint/);
    // Each tree gives two logs, each dragged on its own to the nearest cabin tile.
    for (const [tree, site] of [
      ["J2", "K2"],
      ["N2", "M2"],
    ]) {
      await walkTo(page, tree);
      await fellTree(page);
      for (let log = 0; log < 2; log++) {
        await walkTo(page, tree);
        await action(page, /^Pick up logs/);
        await selectTile(page, site);
        await expect(page.getByRole("button", { name: /Walk here/ })).toHaveText(
          "Walk here · 3 min",
        );
        await walkTo(page, site);
        await action(page, /^Deliver materials/);
      }
    }
    await walkTo(page, "F3");
    await action(page, /^Work rock with pickaxe/);
    await action(page, /^Pick up stone/);
    await walkTo(page, "K3");
    await action(page, /^Deliver materials/);
    await finishDeliveredCabin(page);
    await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
  }
  async function restart(page: Page) {
    await action(page, /Start again/);
    await expect(page.locator("#clock")).toHaveText("10h 19m");
    await expect(page.locator("#load")).toContainText("Empty");
    await expect(page.getByText("4 coins", { exact: true })).toBeVisible();
    await selectTile(page, "J2");
    await expect(page.locator("#inspect")).toContainText("Tree");
    await selectTile(page, "F3");
    await expect(page.locator("#inspect")).toContainText("4 stone");
    await selectTile(page, "K2");
    await expect(page.locator("#inspect")).not.toContainText("Delivered");
  }
  test("survive until dawn in the cabin and restore the clearing", async ({ page }) => {
    await furnish(page);
    await walkTo(page, "M1");
    await fellTree(page);
    // One log splits into three pieces in an hour and three quarters. No more fits before dusk.
    await action(page, /^Split 1 log → 3 firewood · 105 min/);
    for (let trip = 0; trip < 2; trip++) {
      await walkTo(page, "M1");
      await action(page, /^Pick up firewood/);
      await walkTo(page, "M2");
      if (!trip) await expect(night(page)).toContainText("Short by 2 firewood");
      await action(page, /^Set down firewood/);
    }
    await expect(night(page)).toContainText("Short by 1 firewood");
    await action(page, /^Add firewood/);
    await action(page, /^Light hearth/);
    await action(page, /^Wait for nightfall/);
    await expect(night(page)).toContainText("Low fuel");
    await action(page, /^Add firewood/);
    await action(page, /^Keep watch/);
    await expect(night(page)).toContainText("Hearth · 1 firewood");
    await expect(night(page)).toContainText("−3 °C");
    await expect(night(page)).toContainText("Warmth · 3/3");
    await action(page, /^Add firewood/);
    // Three lit watches keep the settler warm enough to bear the cold fourth.
    for (let i = 0; i < 3; i++) await action(page, /^Keep watch/);
    await expect(page.getByRole("heading", { name: "Dawn at the cabin" })).toBeVisible();
    await restart(page);
  });
  test("retreat from a completed but cold cabin and restore daybreak", async ({ page }) => {
    await furnish(page);
    await action(page, /^Wait for nightfall/);
    await expect(night(page)).toContainText("Cold hearth");
    await action(page, /^Keep watch/);
    await expect(night(page)).toContainText("Warmth · 1/3");
    await action(page, /^Keep watch/);
    await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
    await expect(night(page)).toContainText("cold forced you to leave");
    await restart(page);
  });
});
