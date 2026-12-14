import { test, expect, type Page } from "@playwright/test";
async function replace(page: Page, text: string) {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(text);
}
const rule = `def navigate():
    if right_clear():
        turn_right()
        move()
    elif front_clear():
        move()
    else:
        turn_left()`;
async function openLevelFour(page: Page, legacy: boolean) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("http://127.0.0.1:4185/");
  await page.getByRole("button", { name: "Got it" }).click();
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Playback speed").press("End");
  await expect(page.locator("small")).toHaveText("Saved");
  await page.evaluate(
    (legacy) =>
      new Promise<void>((resolve, reject) => {
        const db = indexedDB.open("keyval-store");
        db.onsuccess = () => {
          const tx = db.result.transaction("keyval", "readwrite"),
            store = tx.objectStore("keyval"),
            req = store.get("gridpilot1");
          req.onsuccess = () =>
            store.put(
              {
                ...req.result,
                level: 3,
                drafts: { 3: "move()" },
                completed: {
                  2: { best: 10 },
                  ...(legacy
                    ? { 3: { best: 4, solution: "turn_left()" } }
                    : {}),
                },
              },
              "gridpilot1",
            );
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      }),
    legacy,
  );
  await page.reload();
  await expect(page.getByRole("dialog")).toContainText("if / else");
  await btn("Got it").click();
  await expect(page.locator(".rules tbody tr")).toHaveCount(8);
  return btn;
}
test("reaching the level flag unlocks the next level without verification", async ({
  page,
}) => {
  const btn = await openLevelFour(page, false);
  await btn("Campaign").click();
  const next = page.getByRole("button", { name: /05.*Choose/ });
  await expect(next).toBeDisabled();
  await btn("Close").click();
  await replace(page, rule);
  await btn("Run").click();
  await btn("Next level").click();
  await btn("Got it").click();
  await expect(page.locator("h1")).toHaveText("Choose a Direction");
  await expect(page.locator("small")).toHaveText("Saved");
  await page.reload();
  await btn("Campaign").click();
  await expect(next).toBeEnabled();
  await expect(page.locator("dialog")).not.toContainText("Verified");
  await expect(page.getByRole("button", { name: /06.*Fork/ })).toBeDisabled();
});
test("older code remains available without challenge controls", async ({
  page,
}) => {
  const btn = await openLevelFour(page, true);
  await expect(btn("Verify")).toHaveCount(0);
  await expect(page.getByText(/\d+\s*\/\s*5 passed/)).toHaveCount(0);
  await btn("Saved code").click();
  await expect(page.locator("article")).toContainText("move()");
  await btn("Close").click();
  await replace(page, "def navigate():\n    i = 1");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(btn("Run")).toBeDisabled();
});
test("sandbox modes keep separate drafts and step one decision", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4185/");
  await page.getByRole("button", { name: "Got it" }).click();
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await btn("Sandbox").click();
  await btn("Test map").click();
  const mode = page.getByLabel("Programming mode");
  await replace(page, 'print("old")');
  await mode.selectOption("rule");
  await replace(
    page,
    "def navigate():\n    if left_clear():\n        turn_left()\n        move()",
  );
  await btn("Step").click();
  await expect(page.locator(".status")).toHaveText("Paused");
  await expect(page.locator("footer")).toContainText(
    "Moves 1Turns 1Decisions 1",
  );
  await btn("Step").click();
  await expect(page.locator(".status")).toHaveText("Error");
  await expect(page.locator(".output")).toContainText("No action");
  await mode.selectOption("script");
  await expect(page.locator(".cm-content")).toContainText("old");
  await mode.selectOption("rule");
  await expect(page.locator(".cm-content")).toContainText("left_clear");
});
test("new levels, animated pushes and pressure doors", async ({ page }) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const btn = await openLevelFour(page, false);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const db = indexedDB.open("keyval-store");
        db.onsuccess = () => {
          const tx = db.result.transaction("keyval", "readwrite"),
            store = tx.objectStore("keyval"),
            req = store.get("gridpilot1");
          req.onsuccess = () =>
            store.put(
              {
                ...req.result,
                level: 12,
                cleared: { 11: { solution: "", best: 10 } },
              },
              "gridpilot1",
            );
          tx.oncomplete = () => resolve();
        };
      }),
  );
  await page.reload();
  const solve = `def navigate():
    if left_clear():
        turn_left()
        move()
    elif right_clear():
        turn_right()
        move()
    elif front_tile() == "box" or front_clear():
        move()
    elif left_tile() == "box":
        turn_left()
        move()`;
  for (let i = 13; i <= 18; i++) {
    await expect(page.getByRole("dialog")).toHaveAccessibleName(
      new RegExp("Level " + i),
    );
    await btn("Got it").click();
    await replace(page, solve);
    await expect(page.locator("tbody tr")).toHaveCount(216);
    if (i === 16) {
      await page.waitForTimeout(400);
      await page.screenshot({ path: test.info().outputPath("gate.png") });
      await expect(page.locator(".pressure")).toHaveText("Plates 0/1 · Locked");
      for (let j = 0; j < 4; j++) {
        await btn("Step").click();
        await expect(page.locator(".status")).toHaveText("Paused");
      }
      await expect(page.locator(".pressure")).toHaveText("Plates 1/1 · Open");
      await page.screenshot({ path: test.info().outputPath("gate-open.png") });
      await btn("Reset").click();
      await expect(page.locator(".pressure")).toHaveText("Plates 0/1 · Locked");
    }
    await btn("Run").click();
    await expect(page.getByRole("dialog")).toHaveAccessibleName(
      "Level complete",
      { timeout: 9000 },
    );
    if (i < 18) await btn("Next level").click();
    else await expect(btn("Campaign complete")).toBeVisible();
  }
  expect(errors).toEqual([]);
});
test("sandbox box drop, edge failure and reset in script mode", async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("http://127.0.0.1:4185/");
  await btn("Got it").click();
  await btn("Sandbox").click();
  for (const name of ["Box", "Plate", "Door"])
    await expect(btn(name)).toBeVisible();
  await page
    .locator("[type=file]")
    .setInputFiles({
      name: "edge.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          version: 1,
          name: "Edge test",
          rows: ["#####", "#...F", "#..>C", "#...#", "#####"],
        }),
      ),
    });
  await btn("Test map").click();
  await expect(page.locator(".sensors")).toContainText("Box");
  await replace(page, "move()\nprint(front_tile())\nmove()");
  await btn("Run").click();
  await expect(page.locator(".output")).toContainText("Box fell");
  await expect(page.locator(".output")).toContainText("rover fell");
  await expect(page.locator(".status")).toHaveText("Error");
  await btn("Reset").click();
  await expect(page.locator(".sensors")).toContainText("Box");
  await expect(page.locator(".status")).toHaveText("Ready");
});
