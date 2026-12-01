import { expect, test } from "@playwright/test";
import { action, objects, selectTile, walkTo } from "./controls";

test("the starting tool pack can be worn, left on a tile and recovered after reloading", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  expect(await objects(page)).toContain("G6 worn tool pack");
  await walkTo(page, "H6");
  expect(await objects(page)).toContain("H6 worn tool pack");
  await action(page, /^Set down load/);
  await walkTo(page, "I6");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect.poll(() => objects(page)).toContain("H6 tool pack");
  expect((await objects(page)).filter((item) => item.includes("worn tool pack"))).toEqual([]);
  await expect(page.getByRole("button", { name: /^Pick up tool pack/ })).toHaveCount(0);
  await walkTo(page, "H6");
  await action(page, /^Pick up tool pack/);
  expect((await objects(page)).filter((item) => item.includes("tool pack"))).toEqual([
    "H6 worn tool pack",
  ]);
});

test("fell timber and drag a log, alone in the pack, to another tile", async ({ page }) => {
  await page.goto("/?scenario=camp");
  await expect(page.getByRole("heading", { name: "Making camp" })).toBeVisible();
  await expect(page.locator("#terrain canvas")).toBeVisible();
  await selectTile(page, "D4");
  await page.getByRole("button", { name: /Walk here/ }).click();
  await page.getByRole("button", { name: /Fell tree/ }).click();
  // The felled tree lies on its tile until it is limbed and bucked into two logs.
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  await expect(page.getByRole("button", { name: /Pick up logs/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Limb and buck · 2 logs · Finish/ }).click();
  await expect(page.locator("#inspect")).toContainText("Stump");
  await expect(page.locator("#inspect")).toContainText("2 logs");
  await expect(page.locator("#inspect")).toContainText("1 min per step");
  await page.getByRole("button", { name: /Pick up logs/ }).click();
  // A log fills the pack on its own and is dragged at three minutes a tile.
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await expect(page.locator("#inspect")).toContainText("1 log");
  await expect(page.locator("#inspect")).toContainText("3 min per step");
  await expect(page.getByRole("button", { name: /^Pick up logs/ })).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await selectTile(page, "E4");
  await page.getByRole("button", { name: /Set down load/ }).click();
  await expect(page.locator("#load")).toContainText("Empty");
  await expect(page.locator("#inspect")).toContainText("1 log");
});
