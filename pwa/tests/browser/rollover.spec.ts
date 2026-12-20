import { test, expect } from "@playwright/test";
import { initial, newTask, commit, rollover } from "../../src/model";

for (const action of ["Today", "time", "title", "checklist", "revert", "view"]) {
  test(`today grouping after ${action}`, async ({ page }) => {
    const data = initial();
    commit(data, ["Earlier", "Appointment"].map((title, i) => ({
      ...newTask(true), title,
      checklist: ["One", "Two", "Three"].map(title => ({ id: crypto.randomUUID(), title, completed: false })),
      dueDate: "2000-01-01",
      dueTime: i === 0 ? "10:00" : action !== "time" ? "14:00" : "11:00",
    })));
    rollover(data);
    data.outbox = [];
    await page.goto("/");
    await page.locator(".new-task").waitFor();
    await page.evaluate(state => new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("vervetwodo-pwa");
      open.onsuccess = () => {
        const tx = open.result.transaction("state", "readwrite");
        tx.objectStore("state").put(state, "data");
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    }), data);
    await page.reload();
    const titles = page.locator(".task-title");
    await expect(titles.first()).toHaveText("Earlier");
    await titles.last().click();
    if (action === "title" || action === "revert") {
      await page.getByRole("button", { name: "Edit · Title" }).click();
      await page.locator(".title-input").fill("Updated");
      if (action === "revert") await page.getByRole("button", { name: "Revert all" }).click();
    } else if (action === "checklist") {
      const steps = page.locator(".step-row .step-check input");
      const labels = () => steps.evaluateAll(nodes => nodes.map(n => n.getAttribute("aria-label")));
      await steps.nth(1).click();
      await steps.first().click();
      await expect.poll(labels).toEqual(["Three", "One", "Two"]);
      await steps.nth(1).click();
      await expect.poll(labels).toEqual(["One", "Three", "Two"]);
    } else if (action !== "view") {
      await page.getByRole("button", { name: "Edit · Due date" }).click();
      if (action === "Today") await page.getByRole("button", { name: "Today", exact: true }).click();
      else await page.locator(".time-input input").first().fill("14");
      await expect(page.locator(".rollover-setting input")).toBeChecked();
    }
    await page.getByRole("button", { name: "Close", exact: true }).last().click();
    if (action === "revert" || action === "view") {
      await page.reload();
      await expect(titles).toHaveText(["Earlier", "Appointment"]);
      await expect(page.locator(".rollover-boundary")).toHaveCount(0);
      return;
    }
    await expect(titles.first()).toHaveText(action === "title" ? "Updated" : "Appointment");
    await page.reload();
    await expect(titles.first()).toHaveText(action === "title" ? "Updated" : "Appointment");
    await expect(page.locator(".task-row").first()).toContainText("14:00");
    await expect(page.locator(".task-row").last()).toHaveCSS("border-top-width", "2px");
    await expect(page.locator(".task-row").last()).toHaveClass(/rollover-boundary/);
    if (action === "checklist") {
      await page.setViewportSize({ width: 390, height: 800 });
      await page.screenshot({ path: "test-results/today-divider.png" });
      await titles.first().click();
      await page.getByRole("checkbox", { name: "Two", exact: true }).click();
      await expect(page.locator(".step-row .step-check input").nth(1)).toHaveAttribute("aria-label", "Two");
    }
  });
}
