import { test, expect } from "@playwright/test";
import { resolve } from "node:path";

test("task and checklist images persist independently and can be removed", async ({ page }) => {
  await page.goto("/");
  await page.locator(".new-task").click();
  await page.getByLabel("Title", { exact: true }).fill("Garden plan");
  const entry = page.getByRole("textbox", { name: "Add a step" });
  await entry.fill("Check the planting bed");
  await entry.press("Enter");
  for (const owner of ["Garden plan", "Check the planting bed"]) {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Add image · " + owner, exact: true }).click();
    await (await chooser).setFiles(resolve("public/category-icons/work.png"));
    await expect(page.getByRole("img", { name: "Image 1 · " + owner })).toBeVisible();
  }
  await page.getByRole("button", { name: "Create task", exact: true }).last().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await page.locator(".task-title").filter({ hasText: "Garden plan" }).click();
  await expect(page.locator(".task-thumbnail")).toHaveCount(2);
  await page.getByRole("button", { name: "Image 1 · Check the planting bed" }).click();
  await expect(page.locator(".task-image-preview")).toBeVisible();
  await page.getByRole("button", { name: "Remove image" }).click();
  await expect(page.getByRole("img", { name: "Image 1 · Garden plan" })).toBeVisible();
  await expect(page.locator(".task-thumbnail")).toHaveCount(1);
  await page.screenshot({path: "test-results/task-images.png"});
});

test("uses a real WebP encoder when the browser canvas only exports PNG", async ({ page }) => {
  await page.addInitScript(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      return encode.call(this, callback, "image/png");
    };
  });
  await page.goto("/");
  await page.locator(".new-task").click();
  await page.getByLabel("Title", { exact: true }).fill("Packing list");
  await page.locator('input[type="file"][accept="image/*"]').setInputFiles(resolve("public/category-icons/work.png"));
  const preview = page.locator(".task-thumbnail img");
  await expect(preview).toBeVisible();
  expect(await preview.evaluate(img => {
    const binary = atob((img as HTMLImageElement).src.split(",")[1]);
    return [binary.slice(0, 4), binary.slice(8, 12), binary.length <= 90000];
  })).toEqual(["RIFF", "WEBP", true]);
});
