import { test, expect } from "@playwright/test";

test("accent follows the saved choice, language and reset", async ({ page }) => {
  await page.goto("/");
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  await settings.click();
  const picker = page.getByLabel("Accent colour", { exact: true });
  await picker.selectOption("lavender");
  const manifest = page.locator('link[rel="manifest"]');
  await expect(manifest).toHaveAttribute("href", "/accents/lavender/manifest.webmanifest");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "lavender");
  await settings.click();
  await expect(picker).toHaveValue("lavender");
  await page.getByLabel("Language", { exact: true }).selectOption("fr");
  await expect(manifest).toHaveAttribute("href", "/accents/lavender/manifest-fr.webmanifest");
  await page.getByLabel("Couleur d’accentuation", { exact: true }).selectOption("default");
  await expect(manifest).toHaveAttribute("href", "/manifest-fr.webmanifest");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/icons/app.svg");
});
