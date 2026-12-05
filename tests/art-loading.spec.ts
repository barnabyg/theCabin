import { expect, test } from "@playwright/test";

test("slow and failed artwork can recover without losing selection", async ({ page }) => {
  const counts = new Map<string, number>();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/art\/woodland-/, async (route) => {
    const name = route.request().url().split("/").pop()?.split("-")[0] ?? "";
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    if (count === 1) {
      await gate;
      await route.abort();
    } else await route.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const panel = page.locator(".art-loading");
  try {
    await expect(panel).toContainText("Loading");
  } finally {
    release();
  }
  await expect(panel).toContainText("Using simpler artwork for woodland");
  const view = page.getByRole("button", { name: /^I9\b/ });
  await view.press("Enter");
  await page.getByRole("button", { name: "Retry artwork" }).click();
  await expect(panel).toBeHidden();
  await expect(view).toHaveAttribute("aria-pressed", "true");
  expect(Object.fromEntries(counts)).toEqual({ woodland: 2 });
});
