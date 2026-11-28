import { expect, test } from "@playwright/test";

test("reveals the selected record across modules, dates and nested views", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.addInitScript(() =>
    localStorage.setItem("vlife-demo-mode", "true"),
  );
  await page.goto("/");
  for (const [query, name, path] of [
    ["整理实验数据", "整理实验数据", "/todos"],
    ["习惯打卡", "晨间冥想", "/todos"],
    ["项目习惯打卡", ".*", "/projects"],
    ["四月房租", "四月房租", "/finance"],
    ["提交实验报告", "提交实验报告", "/goals"],
    ["JanSport", "书包", "/belongings"],
    ["HHKB", "键盘", "/belongings"],
    ["AI 工作台", "AI 工作台", "/belongings"],
    ["大米", "大米", "/pantry"],
    ["撰写第一篇文章", "撰写第一篇文章", "/projects"],
    ["任务分解和通信协议", "AI Agent框架思考", "/thoughts"],
    ["初始测量", "初始测量", "/weight-loss"],
    ["高等数学 I", "高等数学 I", "/schedule"],
    ["多维张量情形", "反向传播与链式法则", "/learning-notes"],
  ]) {
    await page.getByRole("button", { name: "全局搜索" }).click();
    await page.getByRole("combobox", { name: "全局搜索" }).fill(query);
    await page
      .getByRole("option", { name: new RegExp(name) })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(path + "\\?focus="));
    const id = new URL(page.url()).searchParams.get("focus");
    await expect(
      page.locator(`[data-search-id="${id}"].search-arrival`),
    ).toBeVisible();
    await expect(page.locator(`[data-search-id="${id}"].search-arrival`)).toHaveCSS("animation-iteration-count","2");
  }
});
