import { expect, test, type Page } from "@playwright/test";
import { startFromSave, tile } from "./controls";

const detail = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as {
        __cabin3d: {
          detail(): { surface: number; tufts: number; rainCount: number; shadowSize: number };
        };
      }
    ).__cabin3d.detail(),
  );

test("an existing homestead accepts live graphics changes and remembers them separately", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await startFromSave(page, (h) => {
    h.daylight = 321;
  });
  const select = page.getByRole("combobox", { name: "Graphics" });
  await tile(page, "I9").press("Enter");
  await select.selectOption("Medium");
  const medium = await detail(page);
  expect(medium).toMatchObject({ surface: 128, rainCount: 900, shadowSize: 0 });
  await select.press("ArrowDown");
  await expect(select).toHaveValue("High");
  await expect(tile(page, "I9")).toHaveAttribute("aria-pressed", "true");
  await select.selectOption("Ultra");
  const ultra = await detail(page);
  expect(ultra).toMatchObject({ surface: 512, rainCount: 3500 });
  expect(ultra.shadowSize).toBeGreaterThan(0);
  await select.selectOption("High");
  const high = await detail(page);
  expect(high).toMatchObject({ surface: 256, rainCount: 2100 });
  expect(high.tufts).toBeGreaterThan(medium.tufts);
  expect(high.tufts).toBeLessThan(ultra.tufts);
  await expect(tile(page, "I9")).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(select).toHaveValue("High");
  expect((await detail(page)).surface).toBe(256);
  await select.selectOption("Medium");
  await page.locator("canvas.scene-3d").screenshot();
  expect(errors).toEqual([]);
});
test("invalid preferences fall back to the hardware default", async ({ page }) => {
  await page.goto("/");
  const select = page.getByRole("combobox", { name: "Graphics" });
  const initial = await select.inputValue();
  await page.evaluate(() => localStorage.setItem("cabin.graphics", "constructor"));
  await page.reload();
  await expect(select).toHaveValue(initial);
});
