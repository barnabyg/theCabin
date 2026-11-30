import { expect, test } from "@playwright/test";
import { action, cabinStages, pointDoorAt } from "./controls";

for (const site of ["open ground", "wooded ground"]) {
  test(`a new First winter player can try sites and complete shelter on the ${site}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("link", { name: "First winter" }).click();
    // Wait for the new page so the next click does not land on the old one.
    await expect(page.locator("#objective")).toContainText("thaw");
    await action(page, /^Build menu$/);
    const menu = page.locator("#plan-menu");
    await expect(menu).toContainText("Point where the cabin door should stand.");
    await pointDoorAt(page, "E5");
    await expect(menu).toHaveAttribute("data-blocked", /D4 · Tree/);
    await expect(menu).toHaveAttribute("data-blocked", /E5 · Raw rock/);
    const tree = page.getByRole("button", { name: "D4", exact: true });
    await expect(tree).toHaveAccessibleDescription("Tree blocks this footprint");
    await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
    await expect(page.locator("#clock")).toHaveText("13h 13m");
    await expect(page.locator("#load")).toHaveText("Empty (0/2)");
    await expect(page.locator("#purse")).toHaveText("4 coins");
    const guide = page.locator("#cabin-guide");
    const next = guide.getByRole("button");
    if (site === "wooded ground") {
      await page.clock.install();
      await action(page, /^Reserve and clear$/);
      await page.clock.runFor(15000);
      await expect(page.locator("#message")).toContainText("Cabin site cleared");
      await expect(tree).toHaveAccessibleDescription("");
      await expect(guide).toContainText("Cabin · ");
      await expect(page.locator("#cabin-stage")).toHaveAttribute("data-origin", "D4");
    } else {
      await pointDoorAt(page, "L5");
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
