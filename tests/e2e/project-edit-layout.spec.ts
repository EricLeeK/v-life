import { expect, test } from "../../playwright-fixture";

for (const width of [390, 1440]) {
  test(`project cards stay in place when edit mode toggles at ${width}px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => localStorage.setItem("vlife-demo-mode", "true"));
    await page.goto("/projects");
    const select = page.locator("#mobile-project");
    await select.locator("option").first().waitFor({ state: "attached" });
    const project = "可微分FEM框架";
    if (await select.isVisible()) await select.selectOption({ label: project });
    else await page.locator(".project-sidebar-item").filter({ hasText: project }).click();

    const cards = page.locator("[data-project-item] .project-work-card");
    await expect(cards.first()).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})));
    });
    const positions = () => cards.evaluateAll(nodes => nodes.map(node => {
      // The item owns the layout box. Only its inner shell rotates.
      const item = node.closest<HTMLElement>("[data-project-item]")!;
      const { x, y, width, height } = item.getBoundingClientRect();
      return { id: item.dataset.projectItem, x, y, width, height };
    }));
    const normal = await positions();
    const toggle = page.locator(".project-mode-toggle");
    for (const editing of [true, false, true, false]) {
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", String(editing));
      expect(await positions()).toEqual(normal);
      const shell = page.locator(".project-card-shell").first();
      await expect(shell).toHaveCSS("animation-name", editing ? "project-edit-wiggle" : "none");
      if (editing) {
        await expect(shell).toHaveCSS("animation-play-state", "running");
        const edit = cards.first().getByRole("button", { name: /编辑|Edit/ });
        const box = await edit.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
      }
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await toggle.click();
    await expect(page.locator(".project-card-shell").first()).toHaveCSS("animation-name", "none");
    expect(await positions()).toEqual(normal);
  });
}
