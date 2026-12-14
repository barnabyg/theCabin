import { expect, test } from "@playwright/test";
import { plotAt, rightClickTile, startFromSave } from "./controls";

test("a right-click leaves food and the drinking pail on the ground", async ({ page }) => {
  await startFromSave(
    page,
    (home) => {
      plotAt(home, "L9").stock.food = 2;
      plotAt(home, "L10").stock.water = 4;
    },
    "/?rules=quick",
  );
  await rightClickTile(page, "L9");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "L9");
  await rightClickTile(page, "L9");
  await expect(page.getByRole("button", { name: /^Pick up food/ })).toBeEnabled();
  await expect(page.locator("#load")).toContainText("Empty");
  await rightClickTile(page, "L10");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "L10");
  await rightClickTile(page, "L10");
  await expect(page.getByRole("button", { name: /^Pick up drinking pail/ })).toBeEnabled();
  await expect(page.locator("#load")).toContainText("Empty");
});
