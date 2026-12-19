import { test, expect } from "@playwright/test";
import { initial, newTask, commit, rollover } from "../../src/model";

for (const action of ["Today", "time"]) {
  test(`explicit ${action} puts 14:00 above a 10:00 carryover`, async ({ page }) => {
    const data = initial();
    commit(data, ["Earlier", "Appointment"].map((title, i) => ({
      ...newTask(true), title, dueDate: "2000-01-01",
      dueTime: i === 0 ? "10:00" : action === "Today" ? "14:00" : "11:00",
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
    await page.getByRole("button", { name: "Edit · Due date" }).click();
    if (action === "Today") await page.getByRole("button", { name: "Today", exact: true }).click();
    else await page.locator(".time-input input").first().fill("14");
    await expect(page.locator(".rollover-setting input")).toBeChecked();
    await page.getByRole("button", { name: "Close", exact: true }).last().click();
    await expect(titles.first()).toHaveText("Appointment");
    await page.reload();
    await expect(titles.first()).toHaveText("Appointment");
    await expect(page.locator(".task-row").first()).toContainText("14:00");
    await expect(page.locator(".task-row").last()).toHaveClass(/rollover-boundary/);
  });
}
