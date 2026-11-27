import { loadEnv } from "vite";
import type { Page } from "@playwright/test";
import { expect, test } from "../../playwright-fixture";

// Exercise the real authenticated pages without writing to a live account.
const backend = new URL(loadEnv("test", process.cwd()).VITE_SUPABASE_URL);
const storageKey = "sb-" + backend.hostname.split(".")[0] + "-auth-token";

async function signInFixture(page: Page) {
  const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated" };
  const session = { access_token: "fixture-token", refresh_token: "fixture-refresh", token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: storageKey, value: session });
  return user;
}

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });

test("mobile backup import can stop after the current row and recover only failed rows", async ({ page }) => {
  const user = await signInFixture(page);
  let release!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const writes: string[] = [];
  let retry = false;
  await page.route(backend.origin + "/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/auth/v1/user") { await route.fulfill({ json: user }); return; }
    if (path === "/rest/v1/settings") {
      await route.fulfill({ json: [{ id: "s1", user_id: user.id, day_start_hour: 0 }] }); return;
    }
    if (path === "/rest/v1/todos" && request.method() === "POST") {
      const { id } = request.postDataJSON();
      writes.push(id);
      if (id === "b" && !retry) {
        await paused;
        await route.fulfill({ status: 503, json: { message: "Temporary failure" } });
      } else await route.fulfill({ status: 201, body: "" });
      return;
    }
    if (path === "/rest/v1/todos" && new URL(request.url()).searchParams.has("id")) {
      await route.fulfill({ json: [] }); return;
    }
    await route.fulfill({ json: [] });
  });
  await page.goto("/settings");
  const fileInput = page.locator('input[type="file"][accept*="json"]');
  await fileInput.waitFor({ state: "attached" });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8,
  });
  await fileInput.setInputFiles({
    name: "tasks.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ todos: ["a", "b", "c"].map(id => ({ id, title: id })) })),
  });
  await expect.poll(() => [...writes]).toEqual(["a", "b"]);
  await page.getByRole("button", { name: "停止后续导入" }).click();
  await page.locator('a[href="/"]:visible').first().click();
  await expect(page).toHaveURL(/\/$/);
  release();
  await page.getByRole("button", { name: /tasks.json · 导入已取消/ }).click();
  await expect(page.getByText(/tasks.json · 导入已取消/)).toBeVisible();
  await expect(page.getByText(/已处理 2\/3 · 成功 1 · 失败 1/)).toBeVisible();
  retry = true;
  await page.getByRole("button", { name: "重试失败记录" }).click();
  await expect.poll(() => [...writes]).toEqual(["a", "b", "b"]);
  await expect(page.getByRole("complementary", { name: "导入通知" })).toContainText("成功 2 · 失败 0");
});

test("expired recovery link opens the request form in dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/reset-password#error=access_denied&error_code=otp_expired");
  await expect(page.getByRole("alert")).toContainText("重新申请");
  const retry = page.getByRole("button", { name: "重新申请重置邮件" });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "发送重置邮件" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("a failed permanent delete stays on its row and is retryable with the keyboard", async ({ page }) => {
  const user = await signInFixture(page);
  const row = { id: "milk", user_id: user.id, name: "牛奶", category: "乳制品", notes: null };
  let reply!: () => void;
  const pending = new Promise<void>(resolve => { reply = resolve; });
  let attempts = 0;
  let removed = false;
  await page.route(backend.origin + "/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/rest/v1/pantry_items") {
      if (route.request().method() === "DELETE") {
        attempts++;
        if (attempts === 1) {
          await pending;
          await route.abort("internetdisconnected");
        } else {
          removed = true;
          await route.fulfill({ json: { id: row.id } });
        }
        return;
      }
      await route.fulfill({ json: removed ? [] : [row] });
      return;
    }
    if (path === "/auth/v1/user") { await route.fulfill({ json: user }); return; }
    if (path === "/rest/v1/settings") { await route.fulfill({ json: [{ id: "s1", user_id: user.id }] }); return; }
    await route.fulfill({ json: [] });
  });
  await page.goto("/pantry");
  const button = page.getByRole("button", { name: "删除食材" });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Enter");
  await expect(page.getByText("牛奶", { exact: true })).toBeVisible();
  await expect.poll(() => attempts).toBe(1);
  reply();
  await expect(page.getByRole("alert").filter({ hasText: "删除失败" })).toBeVisible();
  const retry = page.getByRole("button", { name: "重试", exact: true });
  await expect(retry).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("牛奶", { exact: true })).toHaveCount(0);
  expect(attempts).toBe(2);
});

test("today keeps its add action usable while a slow task list fails and retries", async ({ page }) => {
  const user = await signInFixture(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let fail = true;
  await page.route(backend.origin + "/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/rest/v1/daily_tasks" && url.searchParams.get("task_date")?.startsWith("eq.")) {
      await gate;
      if (fail) { await route.fulfill({ status: 403, json: { message: "Could not load tasks" } }); return; }
    }
    if (url.pathname === "/rest/v1/settings") { await route.fulfill({ json: [{id:"settings", user_id:user.id}] }); return; }
    await route.fulfill({ json: url.pathname === "/auth/v1/user" ? user : [] });
  });
  await page.goto("/today", { waitUntil: "domcontentloaded" });
  await page.getByRole("region", {name:"今日概览"}).waitFor();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.emulateNetworkConditions", { offline:false, latency:150, downloadThroughput:1_600_000/8, uploadThroughput:750_000/8 });
  const overview = page.getByRole("region", {name:"今日概览"});
  await expect(overview).toContainText("—");
  await expect(overview.getByRole("button")).toBeEnabled();
  await expect(page.getByText("今天的留白，由你安排")).toHaveCount(0);
  release();
  const retry = page.getByRole("alert").getByRole("button", { name:"重新加载" });
  await expect(retry).toBeVisible({ timeout:15000 });
  fail = false;
  await retry.click();
  await expect(page.getByText("今天的留白，由你安排")).toBeVisible();
});

test("downloads a completed nine-table backup after leaving settings", async ({page})=>{
  const user=await signInFixture(page);
  let finish!:()=>void;
  const gate=new Promise<void>(resolve=>{finish=resolve;});
  await page.route(backend.origin+"/**",async route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith("/pantry_items") && url.searchParams.get("order")==="id.asc") await gate;
    const data=url.pathname.endsWith("/settings")?[{id:"s",user_id:user.id}]:url.pathname.endsWith("/auth/v1/user")?user:[];
    await route.fulfill({json:data});
  });
  await page.goto("/settings");
  await page.getByRole("button",{name:/导出备份/}).click();
  const notice=page.getByRole("complementary",{name:"导出通知"});
  await expect(notice).toBeVisible();
  await page.locator('a[href="/"]:visible').first().click();
  await expect(page).toHaveURL(/\/$/);
  finish();
  await expect(notice).toContainText("9/9");
  const file=page.waitForEvent("download");
  await notice.getByRole("button",{name:/备份已就绪/}).click();
  expect((await file).suggestedFilename()).toMatch(/^v-life-backup-.*\.json$/);
  await expect(notice).toHaveCount(0);
});
