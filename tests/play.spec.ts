import { test, expect } from "@playwright/test";
test("game", async ({ page }) => {
  page.on("pageerror", (err) => console.log(err.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("http://127.0.0.1:4185/");
  await page.getByRole("button", { name: "Got it" }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: test.info().outputPath("initial.png") });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await btn("Step").click();
  await expect(page.locator("footer")).toContainText("Moves 1");
  await btn("Reset").click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(
    "def travel(n):\n    for i in range(n):\n        move()\ntravel(3)\nturn_left()\ntravel(4)\nturn_right()\ntravel(3)",
  );
  await page.getByLabel("Playback speed").press("End");
  await btn("Run").click();
  await btn("Next level").click({ timeout: 8000 });
  await btn("Got it").click();
  await expect(page.locator("h1")).toHaveText("Around the Bend");
  await expect(page.locator("small")).toHaveText("Saved");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Around the Bend");
  await btn("Sandbox").click();
  await page.getByLabel("Map name").fill("My challenge");
  await page.locator(".grid button").nth(32).click();
  await expect(page.locator(".grid button").nth(32)).toHaveClass(/tilewall/);
  await btn("Undo").click();
  await expect(page.locator(".grid button").nth(32)).not.toHaveClass(
    /tilewall/,
  );
  await btn("Redo").click();
  await btn("Test map").click();
  await expect(page.locator("h1")).toHaveText("My challenge");
  await btn("Edit map").click();
  const download = page.waitForEvent("download");
  await btn("Export map").click();
  const path = await (await download).path();
  await page.locator("[type=file]").setInputFiles(path);
  await expect(page.getByLabel("My maps").locator("option")).toHaveCount(2);
  await btn("Duplicate").click();
  await expect(page.getByLabel("Map name")).toHaveValue("My challenge copy");
});
test("interruption and restrictions", async ({ page }) => {
  await page.goto("http://127.0.0.1:4185/");
  await page.getByRole("button", { name: "Got it" }).click();
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const code = async (s: string) => {
    await page.locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.insertText(s);
    await expect(page.locator(".cm-content")).toContainText(s.split("\n")[0]);
  };
  await btn("Run").click();
  await expect(page.locator("footer")).toContainText("Moves 1");
  await btn("Pause").click();
  await btn("Reset").click();
  await page.waitForTimeout(700);
  await expect(page.locator("footer")).toContainText("Moves 0");
  await btn("Run").click();
  await code("move()\nimport os");
  await expect(page.locator(".status")).toHaveText("Ready");
  await btn("Run").click();
  await expect(page.locator(".bad")).toContainText("Line 2");
  await expect(page.locator("footer")).toContainText("Moves 0");
  await code("while True:\n    x = 1");
  await btn("Run").click();
  await expect(page.locator(".bad")).toContainText("Instruction limit", {
    timeout: 9000,
  });
  await btn("Sandbox").click();
  await page.locator("[type=file]").setInputFiles({
    name: "map.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":1,"code":"move()"}'),
  });
  await expect(page.getByRole("alert")).toContainText("Invalid map");
});
test("tutorial opens once, can be reopened, and never edits code", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("http://127.0.0.1:4185/");
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("turn_right()");
  await page.screenshot({ path: test.info().outputPath("lesson.png") });
  await modal.getByText("Two tiles").click();
  await expect(modal).toContainText("Take another look");
  await modal.getByText("One tile", { exact: true }).click();
  await expect(modal).toContainText("Correct!");
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(page.locator("small")).toHaveText("Saved");
  await page.reload();
  await page.getByRole("button", { name: "Tutorial" }).click();
  await expect(modal).toBeVisible();
  await modal.getByText("Got it").click();
  await expect(page.locator(".cm-content")).toContainText("move()");
});
