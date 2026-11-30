import { expect, test } from "@playwright/test";
import { action, cabinStages } from "./controls";

for (const site of ["Open site", "Wooded site"]) {
  test(`a new First winter player can compare sites and complete shelter at the ${site}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("link", { name: "First winter" }).click();
    // Wait for the new page so the next click does not land on the old one.
    await expect(page.locator("#objective")).toContainText("thaw");
    await action(page, /^Build menu · Compare cabin sites/);
    const menu = page.locator("#plan-menu");
    await expect(menu).toContainText("Clear the wooded site to gather");
    await expect(menu).toContainText("longer haul to the open site");
    await action(page, /^Wooded site$/);
    await expect(menu).toHaveAttribute("data-blocked", /D4 · Tree/);
    await expect(menu).toHaveAttribute("data-blocked", /E5 · Raw rock/);
    const tree = page.getByRole("button", { name: "D4", exact: true });
    await expect(tree).toHaveAccessibleDescription("Tree blocks this footprint");
    await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
    await expect(page.locator("#clock")).toHaveText("6h 00m");
    await expect(page.locator("#load")).toHaveText("Empty (0/2)");
    await expect(page.locator("#purse")).toHaveText("4 coins");
    const guide = page.locator("#cabin-guide");
    const next = guide.getByRole("button");
    if (site === "Wooded site") {
      await page.clock.install();
      await action(page, /^Reserve and clear$/);
      await page.clock.runFor(15000);
      await expect(page.locator("#message")).toContainText("Cabin site cleared");
      await expect(tree).toHaveAccessibleDescription("");
      await expect(guide).toContainText("Cabin · ");
      await expect(page.locator("#cabin-stage")).toHaveAttribute("data-origin", "D4");
    } else {
      await action(page, /^Open site$/);
      await expect(menu).toContainText("Footprint clear");
      await action(page, /^Reserve footprint$/);
      await expect(guide).toContainText("Cabin · ");
      await expect(page.locator("#cabin-stage")).toHaveAttribute("data-origin", "K4");
      await expect(next).toBeFocused();
    }
    for (const stage of cabinStages) {
      await expect(guide.getByRole("heading")).toHaveText(stage);
      for (let step = 0; step < 12 && !(await next.textContent())?.startsWith(stage); step++) {
        await next.click();
      }
      await expect(next).toContainText(stage);
      await next.click();
    }
    await expect(guide.getByRole("heading")).toHaveText("Cabin complete");
    await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
  });
}
