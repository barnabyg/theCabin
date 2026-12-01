import { expect, test } from "@playwright/test";
import { action, objects, reserveOpen, rightClickTile, screenOf, walkTo } from "./controls";

const clock = (page: import("@playwright/test").Page) => page.locator("#clock");

test("leaving the tent by right-click keeps the tool pack at camp and the settler empty-handed", async ({
  page,
}) => {
  await page.goto("/");
  await rightClickTile(page, "G7");
  await action(page, /^Pitch tent/);
  await action(page, /^Set down load/);
  const drop = page.getByRole("button", { name: /^Set down load/ });
  await rightClickTile(page, "H7");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "H7");
  await expect(clock(page)).toHaveText("10h 20m");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await expect(drop).toBeDisabled();
  const scene = await objects(page);
  expect(scene).toContain("G7 tent");
  expect(scene.filter((name) => name.includes("tool pack"))).toEqual(["G7 tool pack"]);
  expect(scene.some((name) => name.includes("water"))).toBe(false);
  await action(page, /^Draw stream water/);
  await expect(page.locator("#load")).toHaveText("1 water (1/2)");
  await rightClickTile(page, "H7");
  await expect(page.locator("#load")).toHaveText("2 water (2/2)");
  await action(page, /^Set down load/);
  expect(await objects(page)).toContain("H7 2 water");
});

test("a right-click walks the settler to an empty tile without doing anything there", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  const before = await clock(page).textContent();
  await rightClickTile(page, "G4");
  await expect.poll(() => objects(page)).toContain("G4 settler");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "G4");
  await expect(clock(page)).not.toHaveText(before ?? "");
  await expect(page.locator("#load")).toContainText("(0/");
});

test("a right-click on rock works it, and on the stone pile picks the stone up", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  await rightClickTile(page, "E5");
  await expect.poll(() => objects(page)).toContain("E5 settler");
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 stone");
  // The stone pile offers only one job, so the settler does it.
  await rightClickTile(page, "E5");
  await expect(page.locator("#load")).toContainText("2 stone");
});

test("a right-click on a tree fells it, but bucking and logs offer several jobs so none runs", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  await rightClickTile(page, "D4");
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  const daylight = await clock(page).textContent();
  await rightClickTile(page, "D4");
  // Working an hour and finishing are both on offer, so the settler waits for a choice.
  await expect(
    page.getByRole("button", { name: /^Limb and buck · 2 logs · Work 1 h/ }),
  ).toBeVisible();
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  await expect(clock(page)).toHaveText(daylight ?? "");
  await action(page, /^Limb and buck · 2 logs · Finish/);
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 logs");
  await rightClickTile(page, "D4");
  // Picking up and splitting are all on offer, so the settler waits for a choice.
  await expect(page.getByRole("button", { name: /^Pick up logs/ })).toBeVisible();
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 logs");
  await expect(page.locator("#load")).toContainText("(0/");
});

test("right-clicking the cabin with a bucked log keeps it available for delivery", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  await reserveOpen(page);
  await rightClickTile(page, "D4");
  await action(page, /^Limb and buck · 2 logs · Finish/);
  await action(page, /^Pick up logs/);
  await rightClickTile(page, "K4");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "K4");
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await rightClickTile(page, "K4");
  await action(page, /^Deliver materials/);
  await expect(page.locator("#inspect")).toContainText("Delivered · 1 logs, 0 stone");
});

test("a carried load does not stop a right-click picking up a lone pile", async ({ page }) => {
  await page.goto("/?build=cabin");
  await walkTo(page, "E5");
  await action(page, /^Work rock/);
  await action(page, /^Pick up stone/);
  await rightClickTile(page, "D4");
  // Felling is the only job on the tree; setting down the stone is not a job on the tile.
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  await expect(page.locator("#load")).toContainText("2 stone");
});

test("a right-drag turns the camera without walking, and the build menu stops right-click walks", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  const g4 = await screenOf(page, "G4");
  await page.mouse.move(g4.x, g4.y);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(g4.x + 60, g4.y, { steps: 5 });
  await page.mouse.up({ button: "right" });
  expect(await objects(page)).toContain("G6 settler");
  await action(page, /^Build menu/);
  await rightClickTile(page, "G4");
  expect(await objects(page)).toContain("G6 settler");
});
