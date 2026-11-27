import { test, expect } from "../../playwright-fixture";

test("the chat lens bends the wallpaper at the rim and leaves its centre flat", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("vlife-demo-mode", "true"));
  await page.route("**/functions/v1/ai-chat", route => route.fulfill({
    json: { result: { summary: "这段文字撑开气泡，以便分别检查边缘和中央。".repeat(10) } },
    headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
  }));
  await page.goto("/projects");
  await page.locator(".ai-assistant-fab").click();
  const input = page.locator(".cirrus-input");
  await input.fill("检查折射边缘");
  await input.press("Enter");
  const lens = page.locator('[data-chat-role="assistant"] .cirrus-glass');
  await expect(lens).toHaveAttribute("data-glass-lens", "on");

  // The filter can parse successfully while a blended sibling hides its backdrop.
  // Compare painted pixels in two regions on the same stationary striped scene.
  await page.addStyleTag({ content: `
    .cirrus-sky { background: repeating-linear-gradient(45deg, #086baa 0 9px, #c2b096 9px 18px); }
    .cirrus-bubble-content { visibility: hidden; }
    .cirrus-exit-typing { visibility: hidden; }
  ` });
  const box = (await lens.boundingBox())!;
  const x = Math.floor(box.x + box.width / 2);
  const rim = { x, y: Math.ceil(box.y + 3), width: 30, height: 15 };
  const centre = { x, y: Math.floor(box.y + box.height / 2), width: 30, height: 15 };
  const rimWithLens = await page.screenshot({ clip: rim });
  const centreWithLens = await page.screenshot({ clip: centre });
  await lens.evaluate(el => el.style.setProperty("backdrop-filter", "var(--glass-filter-base)"));
  expect((await page.screenshot({ clip: rim })).equals(rimWithLens)).toBe(false);
  expect((await page.screenshot({ clip: centre })).equals(centreWithLens)).toBe(true);
});
