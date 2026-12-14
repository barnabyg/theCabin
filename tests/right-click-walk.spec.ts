import { expect, test } from "@playwright/test";
import {
  action,
  cameraOf,
  objects,
  reserveOpen,
  rightClickTile,
  screenOf,
  walkTo,
} from "./controls";

const clock = (page: import("@playwright/test").Page) => page.locator("#clock");

test("leaving the tent by right-click keeps the tools equipped and the settler empty-handed", async ({
  page,
}) => {
  await page.goto("/");
  await rightClickTile(page, "L12");
  await action(page, /^Pitch tent/);
  await rightClickTile(page, "M12");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "M12");
  await expect(clock(page)).toHaveText("10h 21m");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await expect(page.getByRole("button", { name: /^Set down/ })).toHaveCount(0);
  const scene = await objects(page);
  expect(scene).toContain("L12 tent");
  expect(scene.filter((name) => name.includes("tool pack"))).toEqual(["M12 worn tool pack"]);
  expect(scene.some((name) => name.includes("water"))).toBe(false);
  await action(page, /^Fill watering can at stream/);
  await expect(page.locator("#load")).toHaveText("Watering can · 1 measure (1/2)");
  await rightClickTile(page, "M12");
  await expect(page.locator("#load")).toHaveText("Watering can · 2 measures (2/2)");
  await action(page, /^Set down watering can/);
  expect(await objects(page)).toContain("M12 2 wateringCan");
});

test("a right-click walks the settler to an empty tile without doing anything there", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  const before = await clock(page).textContent();
  await rightClickTile(page, "L9");
  await expect.poll(() => objects(page)).toContain("L9 settler");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "L9");
  await expect(clock(page)).not.toHaveText(before ?? "");
  await expect(page.locator("#load")).toContainText("(0/");
});

test("a right-click on rock works it, and on the stone pile picks the stone up", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await rightClickTile(page, "J10");
  await expect.poll(() => objects(page)).toContain("J10 settler");
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 stone");
  // The stone pile offers only one job, so the settler does it.
  await rightClickTile(page, "J10");
  await expect(page.locator("#load")).toContainText("2 stone");
});

test("successive right-clicks fell and buck a tree, then leave the log pile for a choice", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await rightClickTile(page, "I9");
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  const buck = page.getByRole("button", { name: /limb and buck/i });
  await expect(buck).toHaveCount(1);
  await expect(buck).toHaveAccessibleName("Limb and buck 2 logs · 90 min");
  await rightClickTile(page, "I9");
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 logs");
  await rightClickTile(page, "I9");
  // Picking up and splitting are all on offer, so the settler waits for a choice.
  await expect(page.getByRole("button", { name: /^Pick up logs/ })).toBeVisible();
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 logs");
  await expect(page.locator("#load")).toContainText("(0/");
});

test("right-clicking the cabin with a bucked log keeps it available for delivery", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await reserveOpen(page);
  await rightClickTile(page, "I9");
  await action(page, /^Limb and buck 2 logs · 90 min/);
  await action(page, /^Pick up logs/);
  await rightClickTile(page, "P9");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "P9");
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await rightClickTile(page, "P9");
  await action(page, /^Deliver materials/);
  await expect(page.locator("#inspect")).toContainText("Delivered · 1 logs, 0 stone");
});

test("a carried load does not stop a right-click picking up a lone pile", async ({ page }) => {
  await page.goto("/?rules=quick");
  await walkTo(page, "J10");
  await action(page, /^Work rock/);
  await action(page, /^Pick up stone/);
  await rightClickTile(page, "I9");
  // Felling is the only job on the tree; setting down the stone is not a job on the tile.
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  await expect(page.locator("#load")).toContainText("2 stone");
});

test("a right-drag turns the camera without walking, and the build menu stops right-click walks", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  const before = await cameraOf(page);
  const target = await screenOf(page, "L9");
  await page.mouse.move(target.x, target.y);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(target.x + 100, target.y - 40, { steps: 5 });
  await page.mouse.up({ button: "right" });
  const turned = await cameraOf(page);
  expect(turned.yaw).toBeLessThan(before.yaw);
  expect(turned.pitch).toBeLessThan(before.pitch);
  expect(await objects(page)).toContain("L11 settler");
  await action(page, /^Build menu/);
  await rightClickTile(page, "L9");
  expect(await objects(page)).toContain("L11 settler");
});

test("a right-click fells a tree on the stream bank, where water could also be drawn", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await rightClickTile(page, "F12");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "F12");
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  await expect(page.locator("#load")).toContainText("(0/");
});
