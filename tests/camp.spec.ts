import { finishedPantry, openWinter, setDay } from "./winter-route";
import { expect, test, type Page } from "@playwright/test";
import {
  action,
  editStoredHome,
  fellTree,
  frameClearing,
  hearth,
  objects,
  pose,
  rightClickTile,
  selectTile,
  walkTo,
} from "./controls";
import { rest } from "./winter-route";

const pitch = /^Pitch tent/;
const night = (page: Page) => page.locator("#night");

/** Four split firewood on the ground at L11, from two logs dragged from I9. */
async function firewoodAtCamp(page: Page) {
  await walkTo(page, "I9");
  await fellTree(page);
  for (let log = 0; log < 2; log++) {
    await walkTo(page, "I9");
    await action(page, /^Pick up logs/);
    await walkTo(page, "L11");
    await action(page, /^Split 1 log/);
  }
  await expect(page.locator("#inspect")).toContainText("On the ground · 6 firewood");
}

test("the tent pitches on open ground, takes a campfire and strikes to move", async ({ page }) => {
  await page.goto("/?rules=quick");
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await walkTo(page, "I9");
  const blocked = page.getByRole("button", { name: pitch });
  await expect(blocked).toBeDisabled();
  await expect(blocked).toContainText("Tree");
  await walkTo(page, "L11");
  await expect(page.locator("#clock")).toHaveText("10h 58m");
  await action(page, pitch);
  await expect(page.locator("#clock")).toHaveText("10h 13m");
  await expect(page.locator("#inspect")).toContainText("Tent pitched");
  await expect(page.locator("#inspect")).toContainText("No campfire");
  expect(await objects(page)).toContain("L11 tent");
  await expect(page.getByRole("button", { name: pitch })).toHaveCount(0);
  // The tent blocks building on its tile.
  await action(page, /^Build menu/);
  await page.getByRole("button", { name: "L11", exact: true }).focus();
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-blocked", /L11 · Tent/);
  await page.keyboard.press("Escape");
  await action(page, /^Build campfire · 15 min/);
  await expect(page.locator("#inspect")).toContainText("Campfire · 0 firewood · Unlit");
  expect(await objects(page)).toContain("L11 tent, campfire 0");
  await action(page, /^Strike tent · 20 min/);
  await expect(page.locator("#clock")).toHaveText("9h 38m");
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  expect((await objects(page)).filter((o) => o.includes("tent"))).toEqual([]);
  await walkTo(page, "M11");
  await action(page, pitch);
  expect(await objects(page)).toContain("M11 tent");
  // A right-click back to the tent walks there but never strikes it on its own.
  await walkTo(page, "N11");
  await frameClearing(page);
  // Under load the figure may still be stepping off M11, and a click on it picks its tile.
  await expect.poll(() => pose(page)).not.toBe("walk");
  await rightClickTile(page, "M11");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "M11");
  await expect(page.getByRole("button", { name: /^Strike tent/ })).toBeEnabled();
  expect(await objects(page)).toContain("M11 tent");
});

test("a lit campfire keeps the settler warm through an autumn night in the tent", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await action(page, pitch);
  await action(page, /^Build campfire/);
  await firewoodAtCamp(page);
  await action(page, /^Add firewood/);
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await expect.poll(() => hearth(page)).toEqual([0]);
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("Campfire · 1 firewood · Lit");
  await expect(page.locator("#tutorial-step")).toContainText("Buy turnip seed");
});

test("a cold autumn night leaves the lesson unfinished", async ({ page }) => {
  await page.goto("/");
  await action(page, pitch);
  await rest(page);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(page.locator("#tutorial-step")).toContainText("Build a campfire");
});

test("wintering in the tent ends in the cold retreat even beside a lit campfire", async ({
  page,
}) => {
  const camp = { x: 7, y: 5 };
  await openWinter(page, (save) => {
    const home = save.market.homestead;
    setDay(home, 69);
    finishedPantry(home, "K11", 6, 4);
    Object.assign(home, {
      position: camp,
      selected: camp,
      tent: { pitched: camp, campfire: { fuel: 6, lit: true } },
    });
  });
  await expect(page.locator("#calendar")).toContainText("Winter · Day 69");
  await expect(page.locator("#inspect")).toContainText("Campfire · 6 firewood · Lit");
  await expect(night(page)).toContainText("The tent loses warmth on a winter night");
  await rest(page);
  await expect(page.locator("#calendar")).toContainText("Day 70");
  await expect(page.locator("#inspect")).toContainText("Campfire · 5 firewood · Lit");
  await expect(night(page)).toContainText("Last night was unheated");
  await rest(page);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
  await expect(night(page)).toContainText("Two unheated nights");
});

test("the pitched tent and campfire are saved, and older saves have it packed", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await action(page, pitch);
  await action(page, /^Build campfire/);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect.poll(() => objects(page)).toContain("L11 tent, campfire 0");
  await selectTile(page, "L11");
  await expect(page.locator("#inspect")).toContainText("Campfire · 0 firewood · Unlit");
  await expect(page.getByRole("button", { name: /^Strike tent/ })).toBeVisible();
  await editStoredHome(page, (save) => {
    delete save.tent;
  });
  await page.reload();
  await expect(page.locator("#inspect")).toContainText("Settler is here");
  expect((await objects(page)).filter((o) => o.includes("tent"))).toEqual([]);
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  await expect(page.getByRole("button", { name: pitch })).toBeEnabled();
});
