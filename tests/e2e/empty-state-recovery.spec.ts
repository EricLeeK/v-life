import { loadEnv } from "vite";
import type { Page, Route } from "@playwright/test";
import { expect, test } from "../../playwright-fixture";

const backend = new URL(loadEnv("test", process.cwd()).VITE_SUPABASE_URL);
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated" };
const rawError = "ECONNRESET from test fixture";
const today = new Date();
const event = {
  id: "test-event", title: "日程恢复后的事件", importance: "普通", status: "planned",
  start_time: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 9).toISOString(),
  end_time: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 10).toISOString(),
};

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function useFixture(page: Page, handle?: (route: Route, url: URL) => Promise<boolean>) {
  await page.addInitScript(({ key, user }) => {
    localStorage.setItem(key, JSON.stringify({
      access_token: "fixture-token", refresh_token: "fixture-refresh", token_type: "bearer",
      expires_at: Math.floor(Date.now() / 1000) + 3600, user,
    }));
  }, { key: "sb-" + backend.hostname.split(".")[0] + "-auth-token", user });
  await page.route(backend.origin + "/**", async route => {
    const url = new URL(route.request().url());
    if (await handle?.(route, url)) return;
    if (url.pathname === "/auth/v1/user") await route.fulfill({ json: user });
    else if (url.pathname === "/rest/v1/settings") await route.fulfill({ json: [{ id: "settings", user_id: user.id, show_goals_in_schedule: false }] });
    else if (url.pathname === "/rest/v1/todos") await route.fulfill({ json: [{ id: "todo", title: "写测试", category: "学习", is_completed: false }] });
    else await route.fulfill({ json: [] });
  });
}

test.use({ serviceWorkers: "block" });

for (const [type, goal, otherGoal] of [
  ["week", "周目标", "月目标"],
  ["month", "月目标", "年目标"],
  ["year", "年目标", "周目标"],
] as const) {
  test(`${type} goals distinguish loading, failure, retry, and a successful empty read`, async ({ page }) => {
    const pending = gate();
    const retrying = gate();
    let recovered = false;
    await useFixture(page, async (route, url) => {
      if (url.pathname !== "/rest/v1/goals" || url.searchParams.get("type") !== `eq.${type}`) return false;
      if (recovered) {
        await retrying.promise;
        await route.fulfill({ json: [] });
      } else {
        await pending.promise;
        await route.fulfill({ status: 403, json: { message: rawError } });
      }
      return true;
    });
    await page.goto("/goals");
    const column = page.locator("section").filter({ has: page.getByRole("heading", { name: goal, exact: true }) });
    await expect(column.getByRole("status", { name: `正在读取${goal}` })).toBeVisible();
    await expect(column.getByText("暂无目标", { exact: true })).toHaveCount(0);
    const otherColumn = page.locator("section").filter({ has: page.getByRole("heading", { name: otherGoal, exact: true }) });
    await expect(otherColumn.getByText("暂无目标", { exact: true })).toBeVisible();
    const input = column.getByRole("textbox");
    const inputHeight = (await input.boundingBox())?.y;
    pending.resolve();
    const failure = column.getByRole("alert");
    await expect(failure).toContainText(`${goal}暂时无法读取`, { timeout: 15_000 });
    await expect(failure).not.toContainText(rawError);
    await expect(input).toBeEnabled();
    expect((await input.boundingBox())?.y).toBe(inputHeight);
    await column.getByRole("button", { name: "全部" }).click();
    await expect(failure).toBeVisible();
    recovered = true;
    const retry = failure.getByRole("button", { name: "重试", exact: true });
    await retry.click();
    await expect(retry).toHaveAttribute("aria-busy", "true");
    retrying.resolve();
    await expect(column.getByText("暂无历史目标")).toBeVisible();
    await expect(failure).toHaveCount(0);
  });
}

test("calendar skeleton, recoverable failure and events share the same narrow dark region", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  const pending = gate();
  const retrying = gate();
  let recovered = false;
  await useFixture(page, async (route, url) => {
    if (url.pathname !== "/rest/v1/schedule_events") return false;
    if (recovered) {
      await retrying.promise;
      await route.fulfill({ json: [event] });
    } else {
      await pending.promise;
      await route.fulfill({ status: 403, json: { message: rawError } });
    }
    return true;
  });
  await page.goto("/schedule");
  const panel = page.getByRole("region", { name: "日程内容" });
  const toolbar = page.getByRole("group", { name: "日程视图" });
  const loading = panel.getByRole("status", { name: "正在读取日程" });
  await expect(loading).toBeVisible();
  const bounds = await panel.boundingBox();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByRole("button", { name: "新建", exact: true })).toBeEnabled();
  pending.resolve();
  const failure = panel.getByRole("alert");
  await expect(failure).toContainText("当前日程暂时无法读取", { timeout: 15_000 });
  await expect(failure).not.toContainText(rawError);
  await expect(panel.getByRole("region", { name: /^Schedule for / })).toHaveCount(0);
  expect(await panel.boundingBox()).toEqual(bounds);
  await expect(toolbar).toBeVisible();
  await expect(failure.locator("[data-empty-state]")).toHaveCSS("transform", "none");
  recovered = true;
  const retry = failure.getByRole("button", { name: "重试", exact: true });
  await retry.focus();
  await retry.press("Enter");
  await expect(retry).toHaveAttribute("aria-busy", "true");
  retrying.resolve();
  await expect(panel.getByText(event.title)).toBeVisible();
  await expect(failure).toHaveCount(0);
  expect(await panel.boundingBox()).toEqual(bounds);
});

test("an offline calendar range offers recovery and a confirmed empty month stays usable", async ({ page, context }) => {
  await useFixture(page);
  await page.goto("/schedule");
  const panel = page.getByRole("region", { name: "日程内容" });
  await expect(panel.getByRole("region", { name: /^Schedule for / }).first()).toBeVisible();
  await context.setOffline(true);
  try {
    await page.getByRole("button", { name: "月", exact: true }).click();
    const failure = panel.getByRole("alert");
    await expect(failure).toContainText("当前离线");
    await expect(failure.getByRole("button", { name: "重试" })).toBeEnabled();
  } finally {
    await context.setOffline(false);
  }
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /^\d{4}-\d{2}-\d{2}$/ }).first()).toBeVisible();
});

test("history shows loading and retry before reporting a genuinely empty history", async ({ page }) => {
  const pending = gate();
  let recovered = false;
  await useFixture(page, async (route, url) => {
    if (url.pathname !== "/rest/v1/ai_sessions") return false;
    await pending.promise;
    if (recovered) await route.fulfill({ json: [] });
    else await route.fulfill({ status: 403, json: { message: rawError } });
    return true;
  });
  await page.goto("/goals");
  await page.getByRole("button", { name: /打开 AI 助手/ }).click();
  await page.getByRole("button", { name: "历史会话" }).click();
  await expect(page.getByRole("status", { name: "正在读取历史会话" })).toBeVisible();
  await expect(page.getByText("暂无历史会话")).toHaveCount(0);
  pending.resolve();
  const alert = page.getByRole("alert").filter({ hasText: "历史会话暂时无法读取" });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await expect(alert).not.toContainText(rawError);
  recovered = true;
  await alert.getByRole("button", { name: "重试" }).click();
  await expect(page.getByText("暂无历史会话")).toBeVisible();
  await expect(alert).toHaveCount(0);
});

test("all three search menus announce zero results and preserve the input", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await useFixture(page);
  async function noResults(inputName: string | RegExp, expected: string, partial: string) {
    const input = page.getByRole("combobox", { name: inputName });
    const emptyRow = page.locator('[data-empty-state="menu"]').filter({ hasText: expected });
    await input.fill("zz找不到");
    await expect(emptyRow).toBeVisible();
    await expect(page.locator('[aria-live="polite"]').filter({ hasText: expected })).toHaveCount(1);
    await expect(input).toHaveValue("zz找不到");
    await expect(input).toBeFocused();
    await input.fill(partial);
    await expect(input).toHaveValue(partial);
    await expect(emptyRow).toHaveCount(0);
    await expect(page.getByRole("option").filter({ hasText: partial }).first()).toBeVisible();
  }
  await page.goto("/goals");
  await expect(page.getByRole("button", { name: /全局搜索|Global search/ })).toBeVisible();
  await page.keyboard.press("Control+k");
  await noResults("全局搜索", "没有找到「zz找不到」", "记账");
  await page.getByRole("combobox", { name: "全局搜索" }).press("Enter");
  await expect(page).toHaveURL(/\/finance$/);
  await page.getByRole("button", { name: "记一笔", exact: true }).first().click();
  await noResults(/分类/, "没有与「zz找不到」匹配的分类", "餐饮");
  await page.goto("/schedule?new=1");
  await noResults("从代办仓库选择", "没有与「zz找不到」匹配的任务", "写测试");
});

test("missing pages use the selected language, focus the home action, and link home", async ({ page }) => {
  await useFixture(page);
  await page.goto("/empty-state-test-missing");
  await expect(page.getByRole("heading", { name: "找不到这个页面", level: 1 })).toBeVisible();
  const home = page.getByRole("link", { name: "返回首页" });
  await expect(home).toBeFocused();
  await home.press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await page.evaluate(() => localStorage.setItem("vlife-lang", "en"));
  await page.goto("/empty-state-test-missing");
  await expect(page.getByRole("heading", { name: "Page not found", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to home" })).toBeFocused();
});

test("a long English search on a phone stays on one row and clears by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("vlife-lang", "en"));
  await useFixture(page);
  await page.goto("/goals");
  await expect(page.getByRole("button", { name: /全局搜索|Global search/ })).toBeVisible();
  await page.keyboard.press("Control+k");
  const input = page.getByRole("combobox", { name: "Global search" });
  const query = "unknown-function-".repeat(25);
  await input.fill(query);
  const line = page.locator('[data-empty-state="menu"] p');
  await expect(line).toHaveText(`No results for “${query}”`);
  await expect(line).toHaveCSS("white-space", "nowrap");
  expect(await line.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
  await input.press("Escape");
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(page.getByRole("option", { name: "Dashboard" })).toBeVisible();
});

test("a logged-out protected page still leads to sign-in", async ({ page }) => {
  await page.goto("/goals");
  await expect(page).toHaveURL(/\/auth$/);
  await expect(page.getByRole("button", { name: "登录", exact: true }).first()).toBeVisible();
});

test("global search opens the matching message in its saved AI conversation", async ({ page }) => {
  await useFixture(page, async (route, url) => {
    if (url.pathname === "/rest/v1/ai_sessions") {
      await route.fulfill({ json: [{ id: "saved-session", title: "本周回顾" }] });
    } else if (url.pathname === "/rest/v1/ai_messages") {
      await route.fulfill({ json: [{ id: "saved-message", session_id: "saved-session", role: "user", content: "聊聊周末徒步", created_at: today.toISOString() }] });
    } else return false;
    return true;
  });
  await page.goto("/goals");
  await expect(page.getByRole("button", { name: /全局搜索|Global search/ })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "全局搜索" }).fill("周末徒步");
  await page.getByRole("option", { name: /聊聊周末徒步/ }).click();
  await expect(page.locator('[data-chat-row="saved-message"].search-arrival')).toBeVisible();
});

test("searching an archived subtask opens its archive filter once and releases it for subsequent actions", async ({ page }) => {
  let parentArchived = true;
  await useFixture(page, async (route, url) => {
    if (url.pathname !== "/rest/v1/todos") return false;
    const base = { category: "工作", importance: "普通", is_completed: false };
    if (route.request().method() === "PATCH" && url.searchParams.get("id") === "eq.parent") {
      parentArchived = route.request().postDataJSON().is_archived;
      await route.fulfill({ json: { ...base, id: "parent", title: "去年项目", is_archived: parentArchived } });
      return true;
    }
    await route.fulfill({ json: [
      { ...base, id: "active", title: "本周任务", is_archived: false },
      { ...base, id: "parent", title: "去年项目", is_archived: parentArchived },
      { ...base, id: "child", title: "历史验收清单", parent_id: "parent", is_archived: false },
    ] });
    return true;
  });
  await page.addInitScript(() => {
    const reveal = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function(options) {
      if (this.dataset.searchId === "child") {
        const root = document.documentElement;
        root.dataset.childReveals = String(Number(root.dataset.childReveals || 0) + 1);
      }
      return reveal.call(this, options);
    };
  });
  const search = async (title: string) => {
    await page.getByRole("button", { name: "全局搜索" }).click();
    await page.getByRole("combobox", { name: "全局搜索" }).fill(title);
    await page.getByRole("option", { name: new RegExp(title) }).click();
  };
  await page.goto("/goals");
  await search("历史验收清单");
  await expect(page.locator('[data-search-id="child"].search-arrival')).toBeInViewport();
  await expect(page.locator('[data-search-id="child"]')).toBeFocused();
  const archive = page.getByRole("button", { name: "Remove 归档状态: 已归档" });
  await expect(archive).toBeVisible();
  await expect(page.locator('[data-search-id="active"]')).toHaveCount(0);
  await archive.click();
  await expect(page.locator('[data-search-id="child"]')).toHaveCount(0);
  await expect(page.locator('[data-search-id="active"]')).toBeVisible();
  await search("去年项目");
  await expect(page.locator('[data-search-id="parent"].search-arrival')).toBeInViewport();
  await expect(archive).toBeVisible();
  await page.locator('[data-search-id="parent"]').getByRole("button", { name: "任务操作菜单" }).click();
  await page.getByRole("menuitem", { name: "取消归档" }).click();
  await expect(page.locator('[data-search-id="parent"]')).toHaveCount(0);
  await archive.click();
  await expect(page.locator('[data-search-id="parent"]')).toBeVisible();
  expect(parentArchived).toBe(false);
  await search("本周任务");
  await expect(page.locator('[data-search-id="active"].search-arrival')).toBeInViewport();
  await expect(archive).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-child-reveals", "1");
});

test("opens the archived project group on search and lets the user leave it", async ({ page }) => {
  await useFixture(page, async (route, url) => {
    if (url.pathname !== "/rest/v1/projects") return false;
    await route.fulfill({ json: [
      { id: "current-project", name: "当前项目", status: "active", progress: 0 },
      { id: "old-project", name: "历史项目", status: "archived", progress: 100 },
    ] });
    return true;
  });
  await page.goto("/goals");
  await page.getByRole("button", { name: "全局搜索" }).click();
  await page.getByRole("combobox", { name: "全局搜索" }).fill("历史项目");
  await page.getByRole("option", { name: /历史项目/ }).click();
  await expect(page.locator('[data-search-id="old-project"].search-arrival')).toBeVisible();
  const archivedGroup = page.getByRole("button", { name: /已完成 \/ 归档/ });
  await expect(archivedGroup).toHaveAttribute("aria-expanded", "true");
  await archivedGroup.click();
  await page.locator(".project-sidebar-item").filter({ hasText: "当前项目" }).click();
  await expect(page.locator('[data-search-id="current-project"]')).toBeVisible();
  await expect(archivedGroup).toHaveAttribute("aria-expanded", "false");
});
