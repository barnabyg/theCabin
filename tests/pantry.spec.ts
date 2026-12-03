import { expect, test, type Page } from "@playwright/test";
import { action, fellTree, selectTile, walkTo, chooseBuilding } from "./controls";

async function plan(page: Page, kind: "Well" | "Garden" | "Pantry", tile: string) {
  await action(page, /^Build menu/);
  await expect(page.getByRole("button", { name: kind, exact: true })).toBeVisible();
  await chooseBuilding(page, kind);
  await selectTile(page, tile);
}

async function deliver(
  page: Page,
  resource: string,
  source: string,
  target: string,
  delivery: RegExp,
) {
  await walkTo(page, source);
  if (resource === "stone" && (await page.getByRole("button", { name: /^Work rock/ }).count()))
    await action(page, /^Work rock/);
  await action(page, new RegExp(`^Pick up ${resource}`));
  await walkTo(page, target);
  await action(page, delivery);
}

/** Work a realistic site until dusk ends the day, or finish it. */
async function build(page: Page, kind: "well" | "pantry", until: "dusk" | "done") {
  await walkTo(page, kind === "well" ? "H6" : "F6");
  const spell = until === "dusk" ? "Work until dusk" : "Finish";
  await action(page, new RegExp(`^Build ${kind} · ${spell}`));
}

test("build a realistic pantry, store food and reopen it", async ({ page }) => {
  await page.goto("/");
  await plan(page, "Pantry", "F6");
  await expect(page.locator("#inspect")).toContainText("Outstanding · 6 logs");
  for (const tree of ["C6", "D4", "C4"]) {
    await walkTo(page, tree);
    await fellTree(page);
    for (let i = 0; i < 2; i++) await deliver(page, "logs", tree, "F6", /^Deliver to pantry/);
    await action(page, /^Rest until tomorrow/);
  }
  for (let i = 0; i < 4; i++) {
    const finish = page.getByRole("button", { name: /^Build pantry · Finish/ });
    if ((await finish.count()) && (await finish.isEnabled())) {
      await finish.click();
      break;
    }
    await build(page, "pantry", "dusk");
    await action(page, /^Rest until tomorrow/);
  }
  await walkTo(page, "P6");
  await action(page, /^Walk to town/);
  await action(page, /^Buy 1 food/);
  await action(page, /^Walk home/);
  await walkTo(page, "F6");
  await action(page, /^Store harvest/);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Withdraw 1 portion/ })).toBeEnabled();
});

test("food in the pack is unavailable for pantry withdrawal", async ({ page }) => {
  await page.goto("/?rules=quick");
  await plan(page, "Pantry", "F6");
  await walkTo(page, "C6");
  await fellTree(page);
  for (let i = 0; i < 2; i++) await deliver(page, "logs", "C6", "F6", /^Deliver to pantry/);
  await action(page, /^Finish pantry/);
  await walkTo(page, "G6");
  await action(page, /^Pick up food/);
  await walkTo(page, "F6");
  await expect(page.getByRole("button", { name: /^Withdraw 1 portion/ })).toBeDisabled();
  await action(page, /^Store harvest/);
  await expect(page.getByRole("button", { name: /^Withdraw 1 portion/ })).toBeEnabled();
});
