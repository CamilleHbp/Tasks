import { test, expect } from "@playwright/test";

test("a public sync address stays in the form after discovery, sign-in, and reload", async ({page}) => {
  const alias = "https://tasks.example", primary = "https://native.example";
  await page.route("**/.well-known/vervetwodo-sync", route =>
    route.fulfill({json:{syncOrigin: primary, publicOrigin: alias}}));
  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/login") {
      expect(url.searchParams.get("workspace")).toBe(alias);
      return route.fulfill({json:{ok:true, syncOrigin:primary}});
    }
    if (url.pathname === "/api/events") return route.fulfill({contentType:"text/event-stream",body:""});
    return route.fulfill({status:503,json:{error:"offline"}});
  });
  await page.goto("/");
  await page.locator(".sync-pill").click();
  const field = page.getByLabel("Sync URL",{exact:true});
  await expect(field).toHaveValue(alias);
  await page.locator("summary").filter({hasText:"Sync URL"}).click();
  await field.fill(alias + "/");
  await page.getByLabel("camille.studio code",{exact:true}).fill("test-only-code");
  await page.locator("form button.primary").click();
  await page.getByRole("button",{name:"Connection settings"}).click();
  await expect(page.getByLabel("camille.studio code",{exact:true})).toHaveValue("");
  await expect(field).toHaveValue(alias + "/");
  await page.reload();
  await page.locator(".sync-pill").click();
  await page.getByRole("button",{name:"Connection settings"}).click();
  await expect(field).toHaveValue(alias + "/");
});

test("changing sync URL keeps pending edits and saved tasks with their original workspace", async ({page}) => {
  const primary="https://primary.example", secondary="https://secondary.example";
  await page.route("**/.well-known/vervetwodo-sync", route=>route.fulfill({json:{syncOrigin:primary}}));
  await page.route("**/api/**", async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==="/api/login")return route.fulfill({json:{ok:true,syncOrigin:url.searchParams.get("workspace")}});
    if(url.pathname==="/api/logout")return route.fulfill({json:{ok:true}});
    if(url.pathname==="/api/events")return route.fulfill({contentType:"text/event-stream",body:""});
    return route.fulfill({status:503,json:{error:"offline"}});
  });
  await page.goto("/");
  await page.locator(".new-task").click();
  await page.getByLabel("Title",{exact:true}).fill("Private sample on the first server");
  await page.getByRole("button",{name:"Create task",exact:true}).last().click();
  await page.locator(".sync-pill").click();
  const field=page.getByLabel("Sync URL",{exact:true});
  await expect(field).toHaveValue(primary);
  const connect=async(url:string)=>{
    const options=page.getByRole("button",{name:"Connection settings"});
    if(await options.isVisible()) await options.click();
    await page.locator("summary").filter({hasText:"Sync URL"}).click();
    await field.fill(url);
    await page.getByLabel("camille.studio code",{exact:true}).fill("test-only-code");
    await page.locator("form button.primary").click();
    await expect(page.getByRole("button",{name:"Connection settings"})).toHaveAttribute("aria-expanded","false");
  };
  await connect(primary);
  await connect(secondary);
  await page.getByRole("button",{name:"Close",exact:true}).last().click();
  await expect(page.locator(".task-row")).toHaveCount(0);
  await page.reload();
  await page.locator(".sync-pill").click();
  await page.getByRole("button",{name:"Connection settings"}).click();
  await expect(field).toHaveValue(secondary);
  await page.getByRole("button",{name:"Connection settings"}).click();
  await connect(primary);
  await page.getByRole("button",{name:"Close",exact:true}).last().click();
  await expect(page.locator(".task-row")).toContainText("Private sample on the first server");
});

test("sign-in feedback distinguishes a rejected code and masks saved access", async ({page}) => {
  await page.route("**/.well-known/vervetwodo-sync", route => route.fulfill({json:{
    publicOrigin:"https://tasks.camille.studio",syncOrigin:"https://tasks.camille.studio",
    primaryWorkspace:"https://primary.example"
  }}));
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/login") {
      if (route.request().postDataJSON().code !== "sample-valid")
        return route.fulfill({status:401,json:{error:"request_failed"}});
      return route.fulfill({json:{ok:true,syncOrigin:"https://primary.example"}});
    }
    if (path === "/api/events") return route.fulfill({contentType:"text/event-stream",body:""});
    return route.fulfill({json:{state:{records:[]},telemetry:{confirmed:true}}});
  });
  await page.goto("/");
  await page.locator(".sync-pill").click();
  const code = page.getByLabel("camille.studio code",{exact:true});
  const submit = page.locator("form button.primary");
  await code.fill("sample-wrong");
  await submit.click();
  await expect(page.getByRole("status").filter({hasText:"Check your camille.studio code"})).toBeVisible();
  await code.fill("sample-valid");
  await submit.click();
  await expect(page.getByRole("status").filter({hasText:"Up to date"})).toBeVisible();
  await page.getByRole("button",{name:"Connection settings"}).click();
  await expect(code).toHaveValue("");
  await expect(code).toHaveAttribute("placeholder","********");
  await code.fill("sample-replacement");
  await page.locator("summary").filter({hasText:"Sync URL"}).click();
  await page.getByLabel("Sync URL",{exact:true}).fill("https://another.example");
  await expect(code).toHaveValue("");
  await expect(code).toHaveAttribute("placeholder","");
});

test("a check in flight cannot swallow a new edit or clear it on a malformed reply", async ({page}) => {
  let entered!: () => void, release!: () => void;
  const checking = new Promise<void>(resolve => { entered = resolve; });
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const origin = "https://tasks.camille.studio";
  await page.route("**/.well-known/vervetwodo-sync", route => route.fulfill({ json:{syncOrigin:origin} }));
  let uploads = 0;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/login") {
      expect(route.request().postDataJSON().code).toBe("sample");
      return route.fulfill({ json:{ ok:true, syncOrigin:origin } });
    }
    if (path === "/api/check") {
      entered();
      await blocked;
      return route.fulfill({json:{state:{records:[]},telemetry:{confirmed:true}}});
    }
    if (path === "/api/apply") {
      uploads++;
      return route.fulfill({json:{state:{}}});
    }
    if (path === "/api/events") return route.fulfill({contentType:"text/event-stream",body:""});
    return route.fulfill({status:503, json:{}});
  });
  await page.goto("/");
  await page.locator(".sync-pill").click();
  await page.getByLabel("camille.studio code",{exact:true}).fill(" sample ");
  await page.locator("form button.primary").click();
  await checking;
  await page.getByRole("button",{name:"Close",exact:true}).last().click();
  await page.locator(".new-task").click();
  await page.getByLabel("Title",{exact:true}).fill("During the check");
  await page.getByRole("button",{name:"Create task",exact:true}).last().click();
  await expect(page.locator(".task-row")).toContainText("During the check");
  release();
  await expect.poll(() => uploads).toBe(1);
  await expect(page.locator(".task-row")).toContainText("During the check");
  await page.reload();
  await expect.poll(() => uploads).toBe(2);
  await expect(page.locator(".task-row")).toContainText("During the check");
});
