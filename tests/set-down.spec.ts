import { expect, type Page, test } from "@playwright/test";
import { cabinRecord, type Home, plotAt, standAt, startFromSave } from "./controls";

const setDown = (page: Page) => page.getByRole("button", { name: /^Set down/ });

/** Start standing on `code` carrying `load`, after `edit` has laid out the homestead. */
const carryingAt = (
  page: Page,
  code: string,
  load: Record<string, number>,
  edit = (_: Home) => {},
) =>
  startFromSave(
    page,
    (home) => {
      edit(home);
      standAt(home, code);
      home.load = { ...home.load, ...load };
    },
    "/?rules=quick",
  );

test("nothing can be set down on a cabin under construction", async ({ page }) => {
  await carryingAt(page, "P9", { firewood: 1 }, (home) => {
    home.cabins = [cabinRecord(1)];
  });
  await expect(setDown(page)).toBeDisabled();
  await expect(setDown(page)).toContainText("building under construction");
});

test("nothing can be set down on an unfinished outbuilding", async ({ page }) => {
  await carryingAt(page, "K11", { food: 1 }, (home) => {
    plotAt(home, "K11").site = { kind: "Pantry", complete: false, delivered: 0, stored: 0 };
  });
  await expect(setDown(page)).toBeDisabled();
  await expect(setDown(page)).toContainText("building under construction");
});

const pantry = (home: Home) => {
  plotAt(home, "K11").site = { kind: "Pantry", complete: true, delivered: 2, stored: 0 };
};

test("firewood cannot be set down in the pantry", async ({ page }) => {
  await carryingAt(page, "K11", { firewood: 1 }, pantry);
  await expect(setDown(page)).toBeDisabled();
  await expect(setDown(page)).toContainText(
    "Only food or the drinking pail can be set down at the pantry",
  );
});

test("food can be set down in the pantry", async ({ page }) => {
  await carryingAt(page, "K11", { food: 1 }, pantry);
  await setDown(page).click();
  await expect(page.locator("#load")).toContainText("Empty");
});

const woodpile = (home: Home) => {
  plotAt(home, "K11").site = { kind: "Covered woodpile", complete: true, delivered: 2, stored: 0 };
};

test("stone cannot be set down at the covered woodpile", async ({ page }) => {
  await carryingAt(page, "K11", { stone: 1 }, woodpile);
  await expect(setDown(page)).toBeDisabled();
  await expect(setDown(page)).toContainText(
    "Only firewood can be set down at the covered woodpile",
  );
});

test("open ground takes any load", async ({ page }) => {
  await carryingAt(page, "K10", { stone: 1 }, woodpile);
  await setDown(page).click();
  await expect(page.locator("#load")).toContainText("Empty");
});
