import { test, expect } from "@playwright/test";

for (const width of [1100, 360]) {
  test(`long checklist stays reachable and reorders at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 620 });
    await page.goto("/");
    await page.locator(width < 600 ? ".mobile-add" : ".new-task").click();
    await page.getByLabel("Title", { exact: true }).fill("Trip");
    const entry = page.getByRole("textbox", { name: "Add a step" });
    await entry.click();
    for (let i = 1; i <= 25; i++) {
      await page.keyboard.type("Stop " + i);
      await page.keyboard.press("Enter");
      await expect(entry).toBeFocused();
      await expect(entry).toHaveValue("");
    }
    await page.locator("[data-step]").last().press("Enter");
    await expect(entry).toBeFocused();
    await expect(entry).toBeInViewport({ ratio: 1 });
    const pane = page.locator(".modal-content");
    await expect.poll(() => pane.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
    await pane.evaluate(el => el.scrollTop = el.scrollHeight);
    const grips = page.locator(".step-grip");
    await grips.nth(23).scrollIntoViewIfNeeded();
    await page.screenshot({path:`test-results/steps-${width}.png`});
    await grips.nth(23).dragTo(grips.nth(22));
    await expect(grips.nth(22)).toHaveAccessibleName(/Stop 24$/);
    await grips.nth(22).press("ArrowUp");
    await expect(grips.nth(21)).toHaveAccessibleName(/Stop 24$/);
    await grips.nth(21).click();
    await page.getByRole("button", {name:"Move down", exact:true}).click();
    await expect(grips.nth(22)).toHaveAccessibleName(/Stop 24$/);
    await page.getByRole("button", {name:"Create task",exact:true}).last().click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await page.locator(".task-title").filter({hasText:"Trip"}).click();
    await expect(grips.nth(22)).toHaveAccessibleName(/Stop 24$/);
    await entry.click();
    for (const text of ["Museum", "Hotel"]) {
      await page.keyboard.type(text);
      await page.keyboard.press("Enter");
      await expect(entry).toBeFocused();
      await expect(entry).toHaveValue("");
    }
    await expect(grips.last()).toHaveAccessibleName(/Hotel$/);
  });
}
