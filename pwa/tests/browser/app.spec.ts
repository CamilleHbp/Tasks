import { test, expect } from "@playwright/test";
test('desktop collections, favorites, filtering, dark appearance and keyboard navigation',async({page})=>{
 await page.goto('/');await create(page,'Review the garden plan');await create(page,'Book the weekend train');await create(page,'Finish the reading notes');
 await page.locator('.favorite').first().click();await page.getByRole('button',{name:'Favorites',exact:true}).click();await expect(page.locator('.task-row')).toHaveCount(1);
 await page.getByRole('button',{name:'My collection',exact:true}).click();await page.getByRole('button',{name:'View options',exact:true}).click();await page.getByLabel('Dates',{exact:true}).selectOption('noDate');await page.getByRole('button',{name:'Done',exact:true}).click();await expect(page.locator('.task-row')).toHaveCount(3);
 await page.getByLabel('Search tasks',{exact:true}).fill('garden');await expect(page.locator('.task-row')).toHaveCount(1);await page.getByLabel('Search tasks',{exact:true}).fill('');
 await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByLabel('Appearance',{exact:true}).selectOption('dark');await page.getByRole('button',{name:'Done',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');await page.screenshot({path:'test-results/desktop-dark.png',fullPage:true});
 await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByLabel('Appearance',{exact:true}).selectOption('light');await page.getByRole('button',{name:'Done',exact:true}).click();await page.screenshot({path:'test-results/desktop.png',fullPage:true});
 await page.keyboard.press('Control+n');await expect(page.getByRole('dialog',{name:'New task',exact:true})).toBeVisible();await page.getByLabel('Title',{exact:true}).fill('Draft');await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Discard',exact:true}).last().click();await expect(page.getByRole('dialog')).toHaveCount(0);
});
async function create(page: any, title: string) {
  await page.locator(".new-task").click();
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Create task", exact: true }).last().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
test("create, markdown, checklist, metadata, recurrence, undo and offline reload", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.locator(".new-task").click();
  await page.getByLabel("Title", { exact: true }).fill("plan the weekend");
  await page.getByRole("button", { name: "Add notes" }).click();
  await page
    .getByLabel("Notes", { exact: true })
    .fill("**Trail map**\n<script>alert(1)</script>");
  await page.getByLabel("Notes", { exact: true }).press("Enter");
  await expect(page.locator(".notes-preview strong")).toHaveText("Trail map");
  await expect(page.locator(".task-layout")).toBeFocused();
  await page.locator(".notes-field").screenshot({path:"test-results/notes-preview-desktop.png"});
  await page.locator(".notes-preview strong").click();
  await page.locator(".notes-field").screenshot({path:"test-results/notes-edit-desktop.png"});
  const entry = page.getByRole("textbox", {name:"Add a step"});
  await entry.fill("Pack water");
  await expect(page.locator(".notes-preview strong")).toHaveText("Trail map");
  await entry.press("Enter");
  await expect(entry).toBeFocused();
  await expect(entry).toHaveValue("");
  await page.locator(".step-composer").screenshot({path:"test-results/checklist-input-desktop.png"});
  await page.getByLabel("Due date", { exact: true }).fill("2026-11-07");
  await page.getByRole("switch", { name: "Repeat" }).check();
  await page.getByRole("radio", { name: "High", exact: true }).click();
  await page.getByRole("button", { name: "Create task", exact: true }).last().click();
  await page.locator(".task-title").filter({hasText:"Plan the weekend"}).click();
  await expect(page.locator(".markdown strong")).toHaveText("Trail map");
  await expect(page.locator(".markdown script")).toHaveCount(0);
  await page.getByRole("button", { name: "Close", exact: true }).last().click();
  await page
    .getByRole("button", {
      name: "Complete task: Plan the weekend",
      exact: true,
    })
    .click();
  await expect(page.locator(".task-row")).toHaveCount(1);
  await expect(page.locator(".metadata")).toContainText("Nov 14");
  await page.getByRole("button", { name: "Undo completion" }).click();
  await expect(page.locator(".metadata")).toContainText("Nov 7");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByText("Plan the weekend", { exact: true }),
  ).toBeVisible();
  await create(page, "Offline task");
  await page.reload();
  await expect(page.getByText("Offline task", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test("task tag choices stay alphabetical when selected", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Zulu", "école", "apple"]) {
    await page.getByRole("button", { name: "New tag", exact: true }).click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Save", exact: true }).click();
  }
  await create(page, "Ordered choices");
  await page.getByText("Ordered choices", { exact: true }).click();
  await page.getByRole("button", { name: "Edit · Tags", exact: true }).click();
  const choices = page.getByRole("dialog").locator(".chips button");
  await expect(choices).toContainText(["apple", "école", "Zulu"]);
  await choices.last().click();
  await expect(choices).toContainText(["apple", "école", "Zulu"]);
});
test("hidden tags stay available outside Tasks", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New tag", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Shared planning");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const agenda = page.getByRole("button", { name: /^Tasks/ });
  const tag = page.locator("nav").getByRole("button", { name: /^Shared planning/ });
  const tags = page.getByRole("button", { name: "Tags", exact: true });

  await tag.click();
  await create(page, "Review the shared plan");
  await agenda.click();
  await create(page, "Call the dentist");
  await expect(page.getByText("Review the shared plan", { exact: true })).toBeVisible();

  await tags.click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const hide = page.getByRole("checkbox", { name: "Hide from Tasks" });
  await hide.check();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(hide).not.toBeChecked();
  await hide.check();
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(agenda).toHaveText(/Tasks1/);
  await page.reload();
  await expect(agenda).toHaveText(/Tasks1/);
  await expect(page.getByText("Review the shared plan", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Call the dentist", { exact: true })).toBeVisible();
  await tag.click();
  await expect(page.getByText("Review the shared plan", { exact: true })).toBeVisible();
  await create(page, "Add the new dates");
  await expect(page.getByText("Add the new dates", { exact: true })).toBeVisible();

  await tags.click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(hide).toBeChecked();
  await hide.uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await agenda.click();
  await expect(page.locator(".task-row")).toHaveCount(3);
});
test("tags, edit rejection after another tab, and French preferences", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New tag", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Projects");
  await page.getByRole("button", { name: "Work", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await create(page, "Shared draft");
  await page.getByText("Shared draft", { exact: true }).click();
  await page.getByRole("button", { name: "Edit · Title", exact: true }).click();
  const other = await context.newPage();
  await other.goto("/");
  await other.getByText("Shared draft", { exact: true }).click();
  await other.getByRole("button", { name: "Edit · Title", exact: true }).click();
  await other.getByLabel("Title", { exact: true }).fill("écrire ailleurs");
  await expect(other.locator(".task-title")).toHaveText("Écrire ailleurs");
  await page.getByLabel("Title", { exact: true }).fill("Unsaved draft");
  await expect(page.getByRole("alert")).toContainText(
    "changed while you were editing",
  );
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Unsaved draft",
  );
  await page.getByRole("button", { name: "Close", exact: true }).last().click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Language", { exact: true }).selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { name: "Tâches", exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Réglages", exact: true }),
  ).toBeVisible();
});
test("backup export/import, bulk editing and deletion undo", async ({
  page,
}) => {
  await page.goto("/");
  await create(page, "First");
  await create(page, "Second");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByRole("button", { name: "Select all", exact: true }).click();
  await page
    .getByRole("button", { name: "Edit selected tasks", exact: true })
    .click();
  await page.getByRole("radio", { name: "Urgent", exact: true }).click();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.locator(".metadata").first()).toContainText("Urgent");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.locator(".task-row")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo last task change" }).click();
  await expect(page.locator(".task-row")).toHaveCount(2);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save backup…" }).click();
  const download = await event;
  await download.saveAs("test-results/backup.json");
  await page
    .locator("input[type=file]")
    .setInputFiles("test-results/backup.json");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".task-row")).toHaveCount(4);
});
test("mobile layout and installable manifest", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Tasks", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const manifest = await (
    await page.request.get("/manifest.webmanifest")
  ).json();
  for (const icon of manifest.icons) {
    expect((await page.request.get(icon.src)).status()).toBe(200);
  }
  await page.locator(".mobile-add").click();
  await page.getByLabel("Title", { exact: true }).fill("Mobile task");
  await page.getByRole("button", {name: "Create task", exact:true}).last().click();
  await expect(page.locator(".task-title")).toHaveText("Mobile task");
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
});
function fakePlatform(platform: string, userAgent: string, mobile = false, platformVersion = "15.0.0") {
  return ({ platform, userAgent, mobile, platformVersion }: any) => {
    Object.defineProperty(navigator, "userAgent", { get: () => userAgent });
    Object.defineProperty(navigator, "userAgentData", {
      get: () => ({ platform, mobile, getHighEntropyValues: async () => ({ platformVersion }) }),
    });
  };
}
const widgetCases = [
  ["macOS", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "Download for macOS", "macos-universal.zip"],
  ["Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Download for Windows 11", "windows-x64.exe"],
] as const;
for (const [platform, userAgent, label, file] of widgetCases) {
  test(`offers the ${platform} widget companion and remembers its installation`, async ({ page }) => {
    await page.addInitScript(fakePlatform(platform, userAgent), { platform, userAgent, mobile: false, platformVersion: "15.0.0" });
    await page.goto("/");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Desktop widget", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", new RegExp(`/vervetwodo-widgets/latest/${file}$`));
    await page.goto("/?widget=1&new=1");
    await expect(page.getByRole("dialog", { name: "New task", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole("button", { name: "Cancel", exact: true }).or(page.getByRole("button", { name: "Close", exact: true })).first().click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByText("Tasks Widgets is installed.", { exact: false })).toBeVisible();
  });
}
test("offers a one-command macOS install", async ({ page, context }) => {
  const userAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(fakePlatform("macOS", userAgent), { platform: "macOS", userAgent, mobile: false, platformVersion: "15.0.0" });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const command = "curl -fsSL https://tasks.camille.studio/install-widgets-macos.sh | sh";
  await expect(page.getByText(command, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Copy command", exact: true }).click();
  await expect(page.getByText("Command copied. Paste it in Terminal.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(command);
});
test("opens widget links delivered by the protocol handler", async ({ page }) => {
  await page.goto("/?protocol=" + encodeURIComponent("web+vervetwodo://add"));
  await expect(page.getByRole("dialog", { name: "New task", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.protocol_handlers).toEqual([{ protocol: "web+vervetwodo", url: "/?protocol=%s" }]);
});
test("serves the macOS install script", async ({ request }) => {
  const script = await (await request.get("/install-widgets-macos.sh")).text();
  expect(script.startsWith("#!/bin/sh")).toBe(true);
  expect(script).toContain("/api/v1/vervetwodo-widgets.json");
});
test("offers no widget companion on phones", async ({ page }) => {
  const userAgent = "Mozilla/5.0 (Linux; Android 15) Mobile";
  await page.addInitScript(fakePlatform("Android", userAgent, true), { platform: "Android", userAgent, mobile: true, platformVersion: "15.0.0" });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "About", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Desktop widget", exact: true })).toHaveCount(0);
});

test("edit individual fields on a phone and keep their values after reopening", async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto("/");
  await page.locator(".mobile-add").click();
  await page.getByLabel("Title", {exact:true}).fill("Plan the route");
  await page.getByRole("button", {name:"Create task", exact:true}).last().click();
  await page.locator(".task-title").filter({hasText:"Plan the route"}).click();
  const dialog = page.getByRole("dialog", {name:"Task details"});
  await dialog.getByRole("button", {name:"Edit · Title"}).click();
  await expect(dialog.getByLabel("Title", {exact:true})).toBeFocused();
  await dialog.getByLabel("Title", {exact:true}).fill("Walk the coast");
  await dialog.getByRole("button", {name:"Add notes"}).click();
  await dialog.getByLabel("Notes", {exact:true}).fill("Bring the **map**.");
  await dialog.getByRole("radio", {name:"High",exact:true}).click();
  await expect(dialog.locator(".markdown strong")).toHaveText("map");
  const step = dialog.getByRole("textbox", {name:"Add a step"});
  await step.fill("Pack water");
  await step.press("Enter");
  await expect(step).toBeFocused();
  await expect(step).toHaveValue("");
  await dialog.locator(".step-composer").screenshot({path:"test-results/checklist-input-phone.png"});
  await step.fill("Pack lunch");
  await step.press("Enter");
  await expect(dialog.getByRole("checkbox",{name:"Pack lunch"})).toBeVisible();
  await expect(step).toBeFocused();
  await step.fill("Discard me");
  await step.press("Escape");
  await expect(step).toHaveValue("");
  await expect(step).not.toBeFocused();
  await expect(dialog.getByRole("checkbox",{name:"Discard me"})).toHaveCount(0);
  await dialog.getByRole("checkbox", {name:"Pack water"}).click();
  await expect(dialog.getByRole("checkbox", {name:"Pack water"})).toBeChecked();
  await dialog.getByRole("button", {name:"Edit · Due date"}).click();
  await dialog.getByLabel("Due date", {exact:true}).fill("2027-01-09");
  await expect(dialog.getByRole("button", {name:"Save", exact:true})).toHaveCount(0);
  await dialog.getByLabel("Due date", {exact:true}).press("Enter");
  await expect(dialog.getByRole("button", {name:"Revert all"})).toBeEnabled();
  await dialog.getByRole("button", {name:"Close", exact:true}).last().click();
  await page.reload();
  await page.getByText("Walk the coast", {exact:true}).click();
  await expect(dialog.getByRole("radio", {name:"High",exact:true})).toBeChecked();
  await expect(dialog.getByRole("checkbox", {name:"Pack water"})).toBeChecked();
  await expect(dialog.getByRole("button", {name:"Edit · Due date"})).toContainText("Jan 9, 2027");
  await expect(dialog.locator(".markdown strong")).toHaveText("map");
  await page.screenshot({path: "test-results/task-inline-mobile.png"});
});

test("Escape dismisses one dialog at a time in fullscreen", async ({ page }) => {
  await page.goto("/");
  await page.locator(".new-task").evaluate(button => {
    button.addEventListener("click", () => document.documentElement.requestFullscreen(), { once: true });
  });
  await page.locator(".new-task").click();
  const task = page.getByRole("dialog", { name: "New task", exact: true });
  await task.getByLabel("Title", { exact: true }).fill("Keep the draft");
  await page.keyboard.press("Escape");
  await expect(task.getByLabel("Title", {exact:true})).toHaveValue("");
  await task.getByLabel("Title", {exact:true}).fill("Keep the draft");
  await task.getByRole("button", {name:"Add notes"}).click();
  await task.getByLabel("Notes",{exact:true}).fill("Keep these notes");
  await task.getByLabel("Title",{exact:true}).fill("");
  await task.getByRole("button",{name:"Close",exact:true}).last().click();
  const discard = page.getByRole("dialog", { name: "Discard this draft?" });
  await expect(discard).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(discard).toHaveCount(0);
  await expect(task).toBeVisible();
  await expect(task.locator(".notes-preview")).toContainText("Keep these notes");
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await task.getByRole("button",{name:"Cancel"}).click();
  await page.getByRole("button",{name:"Discard",exact:true}).click();
  await expect(task).toHaveCount(0);
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
});

test("Markdown task items use checkboxes as their only marker", async ({ page }) => {
  await page.goto("/");
  await page.locator(".new-task").click();
  await page.getByLabel("Title", { exact: true }).fill("Packing");
  await page.getByRole("button", { name: "Add notes" }).click();
  const notes = page.getByLabel("Notes", { exact: true });
  await notes.fill("- [ ] Pack\n\n- [x] Book\n\n- Ordinary bullet\n  - [ ] Nested task");
  await notes.press("Enter");
  for (const selector of [".notes-preview .markdown", ".inline-markdown"]) {
    const items = page.locator(selector).locator("li");
    await expect(items).toHaveCount(4);
    for (const index of [0, 1, 3]) {
      await expect(items.nth(index)).toHaveCSS("list-style-type", "none");
      await expect(items.nth(index).getByRole("checkbox")).toBeVisible();
    }
    await expect(items.nth(1).getByRole("checkbox")).toBeChecked();
    await expect(items.nth(2)).toHaveCSS("list-style-type", "disc");
    if (selector.startsWith(".notes-preview")) {
      await page.getByRole("button", { name: "Create task", exact: true }).last().click();
      await page.locator(".task-title").filter({hasText:"Packing"}).click();
    }
  }
});

test("title and time autosave, Escape restores the current input and Revert all lasts one opening", async ({page}) => {
  await page.goto("/");
  await create(page,"Book tickets");
  await page.getByText("Book tickets",{exact:true}).click();
  const task = page.getByRole("dialog",{name:"Task details"});
  const title = task.getByLabel("Title",{exact:true});
  const save = task.locator("footer").getByRole("button",{name:"Save"});
  await task.getByRole("button",{name:"Edit · Title"}).click();
  await title.fill("Book train tickets");
  await title.press("Enter");
  await expect(task.getByRole("heading",{name:"Book train tickets"})).toBeVisible();

  await expect(page.locator(".task-title")).toHaveText("Book train tickets");
  await expect(save).toHaveCount(0);

  await task.getByRole("button",{name:"Edit · Due date"}).click();
  await task.getByLabel("Due date",{exact:true}).fill("2027-01-11");
  await task.getByRole("switch",{name:"Set a time"}).check();
  const minute = task.getByLabel("Time (24-hour), Minute");
  await minute.fill("25");
  await minute.press("Escape");
  await expect(task.getByRole("button",{name:"Edit · Due date"})).toContainText("09:00");
  await task.getByRole("button",{name:"Edit · Due date"}).click();
  await minute.fill("45");
  await minute.press("Enter");
  await expect(save).toHaveCount(0);
  await expect(task.getByRole("button",{name:"Edit · Due date"})).toContainText("09:45");
  await expect(page.locator(".metadata")).toContainText("09:45");
  await task.getByRole("button",{name:"Revert all"}).click();
  await expect(page.locator(".task-title")).toHaveText("Book tickets");
  await expect(page.locator(".metadata")).not.toContainText("09:45");
  await task.getByRole("button",{name:"Edit · Title"}).click();
  await title.fill("Buy tickets");
  await task.getByRole("button",{name:"Close",exact:true}).last().click();
  await page.reload();
  await page.locator(".task-title").filter({hasText:"Buy tickets"}).click();
  await expect(task.getByRole("button",{name:"Revert all"})).toBeDisabled();
});

test("cancelling a draft creates nothing and explicit creation saves one task", async ({page}) => {
  await page.goto("/");
  await page.locator(".new-task").click();
  const dialog = page.getByRole("dialog");
  const title = dialog.getByLabel("Title", {exact:true});
  await title.fill("First idea");
  await expect(page.locator(".task-row")).toHaveCount(0);
  await dialog.getByRole("button", {name:"Cancel"}).click();
  await page.getByRole("button",{name:"Discard",exact:true}).click();
  await page.locator(".new-task").click();
  await expect(page.locator(".task-row")).toHaveCount(0);
  await expect(title).toHaveValue("");
  await title.pressSequentially("Another idea");
  await dialog.getByRole("textbox", {name:"Add a step"}).fill("Call the shop");
  await dialog.getByRole("button", {name:"Create task", exact:true}).dblclick();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".task-title")).toHaveText("Another idea");
  await page.locator(".task-title").click();
  await expect(dialog.getByRole("checkbox", {name:"Call the shop"})).toHaveCount(1);
  await expect(dialog.getByRole("button", {name:"Revert all"})).toBeDisabled();
});
