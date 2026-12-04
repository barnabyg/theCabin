import { expect, test } from "@playwright/test";
import { action, fellTree, reserveOpen, selectTile, walkTo } from "./controls";
test("build from a reservation by following the cabin's next action", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?rules=quick");
  await reserveOpen(page);
  const guide = page.locator("#cabin-guide");
  const next = guide.getByRole("button");
  await expect(next).toBeFocused();
  await expect(guide).toContainText("Cabin · ");
  await expect(page.locator("#cabin-stage")).toHaveAttribute("data-origin", "P9");
  await selectTile(page, "G12");
  // Each log is dragged to the cabin on its own.
  const logTrip = ["Walk to the logs", "Pick up logs", "Walk to the cabin", "Deliver materials"];
  // A felled tree is limbed and bucked into two logs, so the cabin's four logs take two trees.
  const tree = ["Walk to the tree", "Fell tree", "Limb and buck"];
  const steps = [
    ...tree,
    "Pick up logs",
    "Walk to the cabin",
    "Deliver materials",
    "Walk to the rock",
    "Work rock with pickaxe",
    "Pick up stone",
    "Walk to the cabin",
    "Deliver materials",
    "Set footings and sills",
    ...logTrip,
    ...tree,
    "Pick up logs",
    "Walk to the cabin",
    "Deliver materials",
    "Raise wall posts",
    ...logTrip,
    "Frame and shingle roof",
    "Daub joints and fit door",
    "Build hearth and chimney",
  ];
  for (const step of steps) {
    await expect(next).toContainText(step);
    await next.click();
  }
  await expect(guide.getByRole("heading")).toHaveText("Cabin complete");
  await expect(next).toBeHidden();
  await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
});

test("interrupt a repeat haul, preserve its load, then finish the cabin in stages", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/?rules=quick");
  await reserveOpen(page);
  await walkTo(page, "I9");
  await fellTree(page);
  // Walking five tiles, felling for 35 minutes and limbing and bucking for 90.
  await expect(page.locator("#clock")).toHaveText("8h 58m");
  // Logs are dragged one at a time, seven tiles at three minutes each, with an empty walk back.
  await action(page, /^Repeat haul · logs to the cabin · 23 min first load, 30 min per repeat$/);
  await expect(page.locator("#cabin-guide")).toBeHidden();
  const pause = page.getByRole("button", { name: "Pause haul" });
  await pause.focus();
  const advanceToLoad = (label: string) =>
    expect
      .poll(
        async () => {
          await page.clock.runFor(400);
          return page.locator("#load").textContent();
        },
        // Each step draws frames; on CI's software WebGL that is slow.
        { intervals: [0], timeout: 60_000 },
      )
      .toContain(label);
  await advanceToLoad("Empty");
  await expect(pause).toBeFocused();
  await advanceToLoad("1 log");
  await action(page, /^Pause haul/);
  await expect(page.locator("#haul")).toContainText("Paused");
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await selectTile(page, "P9");
  await expect(page.locator("#inspect")).toContainText("Delivered · 1 logs, 0 stone");
  await action(page, /^Resume haul/);
  await page.clock.resume();
  await expect(page.locator("#haul")).toContainText("Haul complete", { timeout: 40000 });
  await expect(pause).toBeHidden();
  await expect(page.locator("#inspect")).toContainText("Delivered · 2 logs, 0 stone");
  // The first trip and one repeat: 23 + 30 minutes.
  await expect(page.locator("#clock")).toHaveText("8h 05m");
  await expect(page.getByRole("button", { name: /^Set footings/ })).toBeDisabled();
  await expect(page.locator("#load")).toContainText("Empty");
  // A second tree gives the other two logs.
  await walkTo(page, "O7");
  await fellTree(page);
  for (let log = 0; log < 2; log++) {
    await walkTo(page, "O7");
    await action(page, /^Pick up logs/);
    await walkTo(page, "P9");
    await action(page, /^Deliver materials/);
  }
  await expect(page.locator("#inspect")).toContainText("Delivered · 4 logs, 0 stone");
  await walkTo(page, "J10");
  await action(page, /^Work rock with pickaxe/);
  await action(page, /^Pick up stone/);
  await walkTo(page, "P9");
  await expect(page.locator("#inspect")).toContainText("Blueprint");
  await action(page, /^Deliver materials/);
  await expect(page.locator("#inspect")).toContainText("Outstanding · 0 logs, 0 stone");
  await expect(page.getByRole("button", { name: /Deliver materials/ })).toHaveCount(0);
  await action(page, /^Set footings/);
  await expect(page.locator("#inspect")).toContainText("Sills set");
  await action(page, /^Raise wall posts/);
  await expect(page.locator("#inspect")).toContainText("Wall posts raised");
  await action(page, /^Frame and shingle roof/);
  await expect(page.locator("#inspect")).toContainText("Roof shingled");
  await action(page, /^Daub joints/);
  await expect(page.locator("#inspect")).toContainText("Walls sealed");
  await action(page, /^Build hearth/);
  await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
  await expect(page.getByRole("button", { name: /Split 1 log/ })).toHaveCount(0);
});
