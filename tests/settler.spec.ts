import { expect, test } from "@playwright/test";
import { action, objects, selectTile, walkTo } from "./controls";

test("the watering can needs free hands and setting down a load spends one minute", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Set down/ })).toHaveCount(0);
  await expect(page.locator(".inventory")).toContainText(
    "Axe, pickaxe, spade and cooking pot. Used automatically when you work or cook.",
  );
  await walkTo(page, "L7");
  await action(page, /^Gather river stone/);
  await action(page, /^Pick up stone/);
  await expect(page.getByRole("button", { name: /^Fill watering can at stream/ })).toBeDisabled();
  const drop = page.getByRole("button", { name: "Set down stone · 1 min", exact: true });
  await expect(page.locator("#clock")).toHaveText("10h 21m");
  await drop.evaluate((element) => {
    const button = element as HTMLButtonElement;
    button.click();
    button.click();
  });
  await expect(page.locator("#clock")).toHaveText("10h 20m");
  await expect(page.locator("#inspect")).toContainText("On the ground · 1 stone");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await expect(page.getByRole("button", { name: /^Set down/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Pick up tool pack/ })).toHaveCount(0);
  expect(await objects(page)).toContain("L7 worn tool pack");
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
  await page.getByRole("button", { name: /^Limb and buck 2 logs · 90 min/ }).click();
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
  await action(page, /^Set down log ·/);
  await expect(page.locator("#load")).toContainText("Empty");
  await expect(page.locator("#inspect")).toContainText("1 log");
  await expect(page.getByRole("button", { name: /^Set down/ })).toHaveCount(0);
  expect(await objects(page)).toContain("E4 worn tool pack");
});
