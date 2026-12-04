import { expect, test, type Page } from "@playwright/test";
import { action, objects, saveKey, walkTo } from "./controls";

const display = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as { __cabin3d: { preview(): { cabin: boolean; fur: boolean } } }
    ).__cabin3d.preview(),
  );

test("review both scenes, collect the displayed fur and reset without touching an ordinary save", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await action(page, /^Save First winter$/);
  const saved = () => page.evaluate((key) => localStorage.getItem(key), saveKey);
  const before = await saved();
  expect(before).toBeTruthy();
  await page.goto("/?prototype=art");
  await expect(page.getByRole("combobox", { name: "Preview viewpoint" })).toBeVisible();
  expect(await display(page)).toEqual({ cabin: true, fur: true });
  const initial = await objects(page);
  await expect(page.getByRole("button", { name: "Save First winter" })).toHaveCount(0);
  await walkTo(page, "N12");
  await action(page, /^Collect 1 fur/);
  await expect(page.locator("#load")).toHaveText("1 fur (1/2)");
  expect((await display(page)).fur).toBe(false);
  await walkTo(page, "N11");
  await expect(page.locator("#load")).toHaveText("1 fur (1/2)");
  await Promise.all([page.waitForEvent("load"), action(page, /^Reset art preview$/)]);
  expect(await display(page)).toEqual({ cabin: true, fur: true });
  await walkTo(page, "N10");
  expect((await display(page)).cabin).toBe(false);
  await page.getByRole("combobox", { name: "Preview viewpoint" }).selectOption("Fur");
  await page.getByRole("link", { name: "View original" }).click();
  await page.waitForURL(/prototype=original/);
  await expect(page.getByRole("combobox", { name: "Preview viewpoint" })).toHaveValue("Fur");
  expect(await objects(page)).toEqual(initial);
  expect(await display(page)).toEqual({ cabin: false, fur: false });
  await action(page, /^Return to ordinary campaign$/);
  await page.waitForURL("/");
  await expect(page.getByRole("button", { name: "Save First winter" })).toBeVisible();
  expect(await saved()).toBe(before);
  expect(errors).toEqual([]);
});
