import { test, expect } from "@playwright/test";

test("invitation link previews the inviter and tag before accepting", async ({
  page,
}) => {
  const origin = "https://primary.example";
  const code = "example.single-use-secret";
  let accepted = false;
  const pending = ["Garden", "Work"].map((name) => ({
    id: name, name, inviter: { id: "alex", name: "Alex", handle: "alex" },
  }));
  await page.route("**/.well-known/vervetwodo-sync", (r) =>
    r.fulfill({ json: { syncOrigin: origin } }),
  );
  await page.route("**/api/**", async (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === "/api/events")
      return r.fulfill({ contentType: "text/event-stream", body: "" });
    if (path === "/api/login")
      return r.fulfill({ json: { ok: true, syncOrigin: origin } });
    if (path === "/api/sharing") {
      const body = r.request().postDataJSON();
      if (body.action === "preview") {
        expect(body.code).toBe(code);
        return r.fulfill({
          json: {
            id: "invitation",
            name: "Errands",
            inviter: { name: "Alex", handle: "alex" },
          },
        });
      }
      if (body.action === "accept") {
        if (body.code) {
          expect(body.code).toBe(code);
          accepted = true;
        } else {
          expect(body.invitation).toBe(pending[0].id);
          pending.shift();
        }
        return r.fulfill({ json: { ok: true } });
      }
      return r.fulfill({ json: { tags: {}, invitations: pending } });
    }
    return r.fulfill({
      json: { state: { records: [] }, telemetry: { confirmed: true } },
    });
  });
  await page.goto("/#invite=" + code);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Settings" })
    .click();
  await page
    .getByLabel("camille.studio code", { exact: true })
    .fill("sample-account-access");
  await page.locator("form button.primary").click();
  const dialog = page.getByRole("dialog", { name: "Invitations" });
  await expect(dialog).toContainText("Errands");
  await expect(dialog).toContainText("Alex (@alex)");
  expect(accepted).toBe(false);
  await dialog.getByRole("button", { name: "Accept invitation" }).click();
  await expect(dialog).toContainText("Invitation accepted");
  expect(accepted).toBe(true);
  await dialog.getByRole("button", { name: "Close" }).first().click();
  await page.getByRole("navigation").getByRole("button", { name: "Tags", exact: true }).click();
  for (const [label, count] of [["2 pending invitations", "2"], ["1 pending invitation", "1"]]) {
    const button = page.getByRole("button", { name: label, exact: true });
    await expect(button).toHaveText(count);
    await button.click();
    await dialog.getByRole("button", { name: "Accept invitation" }).first().click();
    await expect(dialog).toContainText("Invitation accepted");
    await dialog.getByRole("button", { name: "Close" }).first().click();
  }
  await expect(page.getByRole("button", { name: "Invitations", exact: true })).toHaveText("");
});

test("join a live workspace invitation and edit its shared task", async ({
  page,
}) => {
  const origin = process.env.TASKS_FIXTURE_URL;
  test.skip(!origin, "requires the isolated sharing fixture");
  await page.goto(origin + "/#invite=" + process.env.TASKS_FIXTURE_INVITATION);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Settings" })
    .click();
  await page.locator("summary").filter({ hasText: "Sync URL" }).click();
  await page
    .getByLabel("Sync URL", { exact: true })
    .fill("https://tasks.example");
  await page
    .getByLabel("camille.studio code", { exact: true })
    .fill(process.env.TASKS_FIXTURE_ACCESS!);
  await page.locator("form button.primary").click();
  const invitation = page.getByRole("dialog", { name: "Invitations" });
  await expect(invitation).toContainText("Garden");
  await expect(invitation).toContainText("Alex (@alex)");
  await invitation.getByRole("button", { name: "Accept invitation" }).click();
  await expect(invitation).toContainText("Invitation accepted");
  await invitation.getByRole("button", { name: "Close" }).first().click();
  await page.getByRole("combobox", { name: "Status" }).selectOption("all");
  await expect(page.locator(".task-row")).toHaveCount(1, { timeout: 25000 });
  await expect(page.locator(".task-row")).toContainText("Blue paint");
  await expect(
    page.getByRole("button", { name: "Private", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Reopen task: Blue paint", exact: true })
    .click();
  await expect(page.locator(".task-row")).not.toHaveClass(/completed/);
  await expect(page.locator(".sync-pill")).toContainText("Up to date");

  await page.getByRole("button",{name:"New tag",exact:true}).first().click();
  const editor=page.getByRole("dialog",{name:"New tag"});
  await editor.getByLabel("Name",{exact:true}).fill("Planning");
  const input=editor.getByRole("textbox",{name:"Share with (optional)"});
  for (const [prefix,handle] of [["@SA","sam"],["le","lee"]]) {
    await input.fill(prefix);
    await editor.getByRole("button",{name:new RegExp("@"+handle+"$","i")}).click();
  }
  await editor.getByRole("button",{name:"Remove @lee"}).click();
  await input.fill("lee");
  await editor.getByRole("button",{name:"Add recipient"}).click();
  page.once("dialog", dialog=>dialog.dismiss());
  await editor.getByRole("button",{name:"Save",exact:true}).click();
  await expect(editor).toBeVisible();
  page.once("dialog", async dialog=>{
    expect(dialog.message()).toContain("@sam");
    expect(dialog.message()).toContain("@lee");
    await dialog.accept();
  });
  await editor.getByRole("button",{name:"Save",exact:true}).click();
  await expect(editor).toBeHidden({timeout:20000});
});
