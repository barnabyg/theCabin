import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { objects, plotAt, startFromSave, tile } from "./controls";

test("the static game distributes the installed Three.js licence", async ({ request }) => {
  const notice = await request.get("/three-LICENSE.txt");
  expect(notice.ok()).toBe(true);
  expect(await notice.text()).toBe(await readFile("node_modules/three/LICENSE", "utf8"));
});

test("retired comparison links resume the saved homestead with normal graphics controls", async ({
  page,
}) => {
  await startFromSave(page, (h) => {
    plotAt(h, "O11").stock.logs = 3;
  });
  await page.getByLabel("Graphics").selectOption("Medium");
  for (const mode of ["art", "original"]) {
    await page.goto(`/?prototype=${mode}&lighting=full&shot=Cabin`);
    await expect(page.getByLabel("Preview viewpoint")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save First winter" })).toBeVisible();
    await expect.poll(() => objects(page)).toContain("O11 3 logs");
    await expect(page.getByLabel("Graphics")).toHaveValue("Medium");
    const shadowSize = await page.evaluate(
      () =>
        (
          window as unknown as { __cabin3d: { detail(): { shadowSize: number } } }
        ).__cabin3d.detail().shadowSize,
    );
    expect(shadowSize).toBe(0);
    await tile(page, "O11").press("Enter");
    await expect(tile(page, "O11")).toHaveAttribute("aria-pressed", "true");
  }
});
