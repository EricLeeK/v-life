import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LangProvider } from "@/contexts/LanguageContext";
import { ShareCardRenderer, type ShareCardDataBundle } from "./ShareCardRenderer";
import { ShareCardStudio } from "./ShareCardStudio";
import { copyShareCardPng, exportShareCardPng } from "./shareExport";
import {
  buildCaloriesModel,
  buildFinanceModel,
  buildProjectsModel,
  buildScheduleModel,
  buildSubsModel,
  buildThoughtsModel,
  buildTodoModel,
  buildWeightModel,
  SHARE_MODULES,
  type ShareModuleId,
} from "./shareModels";

vi.mock("./shareExport", () => ({
  ensureShareFontsLoaded: vi.fn().mockResolvedValue(undefined),
  exportShareCardPng: vi.fn().mockResolvedValue(undefined),
  copyShareCardPng: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("./ShareQrBadge", () => ({
  ShareQrBadge: () => <svg data-testid="mock-qr" />,
}));

const mockUseShareModuleData = vi.fn();
vi.mock("./useShareModuleData", () => ({
  useShareModuleData: (...args: unknown[]) => mockUseShareModuleData(...args),
}));

function makeEvent(
  id: string,
  date: string,
  startHHMM: string,
  endHHMM: string,
  title: string,
  extra?: { color?: string | null; importance?: string | null; project_task_id?: string | null },
) {
  return {
    id,
    title,
    start_time: `${date}T${startHHMM}:00`,
    end_time: `${date}T${endHHMM}:00`,
    importance: extra?.importance ?? "普通",
    color: extra?.color ?? null,
    project_task_id: extra?.project_task_id ?? null,
    status: "未开始",
  };
}

function makeFixtureBundle(): ShareCardDataBundle {
  const todayStr = "2026-12-03";
  const events = [
    makeEvent("e1", "2026-12-01", "09:00", "10:30", "高等数学精讲"),
    makeEvent("e2", "2026-12-01", "10:30", "11:00", "站会同步"),
    makeEvent("e3", "2026-12-01", "14:00", "16:00", "算法代码评审"),
    makeEvent("e4", "2026-12-02", "09:30", "11:00", "论文精读研讨"),
    makeEvent("e5", "2026-12-02", "10:00", "11:30", "并行实验排查"),
    makeEvent("e6", "2026-12-03", "18:00", "19:30", "户外慢跑 5km"),
    makeEvent("e7", "2026-12-04", "08:30", "10:00", "产品设计走查"),
    makeEvent("e8", "2026-12-05", "13:00", "15:00", "系统架构联调"),
    makeEvent("e9", "2026-12-06", "10:00", "12:00", "美术馆特展"),
    makeEvent("e10", "2026-12-07", "20:00", "21:30", "整理下周待办"),
    makeEvent("e11", "2026-12-03", "09:00", "10:00", "周会汇报"),
    makeEvent("e12", "2026-12-04", "14:00", "15:30", "CUDA 算子压测"),
  ];

  return {
    dateDisplay: "2026.12.03",
    todo: buildTodoModel({
      todayTasks: [
        { id: "t1", is_completed: true, todos: { title: "提交周报", category: "工作", importance: "normal" } },
        { id: "t2", is_completed: false, todos: { title: "预约牙医", category: "生活", importance: "urgent" } },
      ],
      projectTasks: [],
      streak: 5,
      zh: true,
    }),
    finance: buildFinanceModel({
      records: [
        { id: "f1", date: todayStr, name: "超市采购", category: "餐饮", amount_cny: 120 },
        { id: "f2", date: todayStr, name: "地铁充值", category: "交通", amount_cny: 50 },
      ],
      monthRecords: [],
      dateWindow: { start: todayStr, end: todayStr },
      todayStr,
      budget: 3000,
      zh: true,
    }),
    calories: buildCaloriesModel({
      records: [
        { id: "c1", date: todayStr, food_name: "燕麦牛奶", calories: 340, meal_type: "breakfast" },
        { id: "c2", date: todayStr, food_name: "鸡胸肉沙拉", calories: 520, meal_type: "lunch" },
      ],
      dateWindow: { start: todayStr, end: todayStr },
      todayStr,
      target: 1800,
      zh: true,
    }),
    schedule: buildScheduleModel({
      events,
      dateWindow: { start: "2026-12-01", end: "2026-12-07" },
      todayStr,
      zh: true,
    }),
    weight: buildWeightModel({
      weights: [
        { date: "2026-12-01", weight: 71.2 },
        { date: "2026-12-03", weight: 70.6 },
      ],
      measurements: [{ date: "2026-12-03", waist: 79 }],
      targetWeight: 68,
      dateWindow: { start: "2026-12-01", end: "2026-12-03" },
      todayStr,
      zh: true,
    }),
    projects: buildProjectsModel({
      projects: [{ id: "p1", name: "V-Life 迭代", status: "active" }],
      tasks: [
        { id: "pt1", title: "优化分享卡", status: "done", weight: 1 },
        { id: "pt2", title: "完善单元测试", status: "in_progress", weight: 1 },
      ],
      zh: true,
    }),
    subs: buildSubsModel({
      subscriptions: [
        { id: "s1", name: "GitHub Pro", category: "开发", billing_cycle: "monthly", amount_cny: 28, status: "active" },
      ],
      todayStr,
      zh: true,
    }),
    thoughts: buildThoughtsModel({
      thoughts: [
        { id: "th1", title: "卡片可读性", content: "宁可留足空间，也不要牺牲信息可读性。", tag: "设计", created_at: "2026-12-03T10:00:00Z" },
      ],
      noteCount: 0,
      zh: true,
    }),
  };
}

describe("buildScheduleModel multi-day readability", () => {
  it("scales width and height dynamically with day span and density without falsely splitting back-to-back 30-min events", () => {
    const dense7Day = buildScheduleModel({
      events: [
        makeEvent("a1", "2026-12-01", "09:00", "09:30", "晨会"),
        makeEvent("a2", "2026-12-01", "09:30", "10:00", "需求对齐"),
        makeEvent("a3", "2026-12-01", "10:00", "11:30", "核心开发"),
        makeEvent("a4", "2026-12-01", "14:00", "16:00", "架构评审"),
        makeEvent("a5", "2026-12-01", "14:30", "15:30", "并行排查"),
        makeEvent("a6", "2026-12-02", "20:00", "21:30", "复盘整理"),
        ...Array.from({ length: 8 }, (_, idx) =>
          makeEvent(`extra-${idx}`, `2026-12-0${(idx % 5) + 3}`, "11:00", "12:00", `事项 ${idx + 1}`),
        ),
      ],
      dateWindow: { start: "2026-12-01", end: "2026-12-07" },
      todayStr: "2026-12-03",
      zh: true,
    });

    const compact3Day = buildScheduleModel({
      events: [
        makeEvent("b1", "2026-12-01", "10:00", "11:30", "阅读"),
        makeEvent("b2", "2026-12-02", "14:00", "15:30", "写作"),
      ],
      dateWindow: { start: "2026-12-01", end: "2026-12-03" },
      todayStr: "2026-12-03",
      zh: true,
    });

    expect(dense7Day.calendar).toBeDefined();
    expect(compact3Day.calendar).toBeDefined();
    expect(dense7Day.calendar!.recommendedWidthPx).toBeGreaterThan(compact3Day.calendar!.recommendedWidthPx);
    expect(dense7Day.calendar!.recommendedWidthPx).toBeGreaterThanOrEqual(900);
    expect(dense7Day.calendar!.gridHeightPx).toBeGreaterThan(500);
    expect(dense7Day.calendar!.startHour).toBe(9);
    expect(dense7Day.calendar!.endHour).toBe(22);

    const day1Events = dense7Day.calendar!.days[0].events;
    const morning1 = day1Events.find((e) => e.id === "sch-a1")!;
    const morning2 = day1Events.find((e) => e.id === "sch-a2")!;
    expect(morning1.overlapCols).toBe(1);
    expect(morning2.overlapCols).toBe(1);
    expect(morning1.widthPct).toBe(100);
    expect(morning2.widthPct).toBe(100);

    const overlap1 = day1Events.find((e) => e.id === "sch-a4")!;
    const overlap2 = day1Events.find((e) => e.id === "sch-a5")!;
    expect(overlap1.overlapCols).toBe(2);
    expect(overlap2.overlapCols).toBe(2);

    // Every unique event in the multi-day grid is exposed in sidebar prune options (no 10-item cap)
    const eventOptions = dense7Day.options.filter((o) => o.group === "日程事件");
    expect(eventOptions).toHaveLength(14);
  });

  it("preserves native schedule event colors and classifies focus, health, and routine hours accurately", () => {
    const model = buildScheduleModel({
      events: [
        makeEvent("c1", "2026-12-01", "09:00", "11:00", "课程学习", { color: "hsl(var(--sched-coral))" }),
        makeEvent("c2", "2026-12-01", "14:00", "15:00", "力量训练", { color: "hsl(var(--sched-mint))" }),
        makeEvent("c3", "2026-12-02", "18:00", "20:00", "朋友聚餐", { color: "#8b7bb8" }),
        makeEvent("c4", "2026-12-02", "10:00", "11:30", "紧急节点", { importance: "紧急" }),
      ],
      dateWindow: { start: "2026-12-01", end: "2026-12-02" },
      todayStr: "2026-12-01",
      zh: true,
    });

    const d1 = model.calendar!.days[0].events;
    const d2 = model.calendar!.days[1].events;

    expect(d1.find((e) => e.id === "sch-c1")!.barColor).toBe("#E55865");
    expect(d1.find((e) => e.id === "sch-c2")!.barColor).toBe("#32B394");
    expect(d2.find((e) => e.id === "sch-c3")!.barColor).toBe("#8b7bb8");
    expect(d2.find((e) => e.id === "sch-c4")!.barColor).toBe("#E55865");

    expect(model.totalHours).toBe(6.5);
    expect(model.buckets).toEqual([
      { label: "深度专注", hours: 2, tint: "blue" },
      { label: "运动健康", hours: 1, tint: "green" },
      { label: "事务安排", hours: 3.5, tint: "orange" },
    ]);
  });
});

describe("Universal two-step armed red-X deletion across all share cards", () => {
  const sampleBlockByModule: Record<ShareModuleId, string> = {
    todo: "todo-kpis",
    finance: "fin-totals",
    calories: "cal-macros",
    schedule: "sch-e1",
    weight: "wt-abs",
    projects: "proj-summary",
    subs: "sub-total-bar",
    thoughts: "th-hero",
  };

  it.each(SHARE_MODULES.map((m) => [m.id, sampleBlockByModule[m.id], m.indexStr] as const))(
    "arms red with corner-to-corner X on first click and deletes on second click for %s card (%s)",
    (moduleId, targetPruneId, page) => {
      const onPruneItem = vi.fn();
      const { container } = render(
        <ShareCardRenderer
          moduleId={moduleId}
          bgTheme="dot"
          qrMode="corner"
          prunedIds={new Set()}
          hideInlineAmounts={false}
          interactive
          onPruneItem={onPruneItem}
          data={makeFixtureBundle()}
          zh
        />,
      );

      expect(container.querySelector(".vlife-share-wordmark")).toHaveTextContent("Vlife.");
      expect(container.querySelector(".vlife-share-footer-left strong")).toHaveTextContent(`${page} / 08`);

      const block = container.querySelector<HTMLElement>(`[data-prune-id="${targetPruneId}"]`);
      expect(block).toBeTruthy();

      // 1st click: arms red with corner-to-corner X, does NOT delete yet
      fireEvent.click(block!);
      expect(onPruneItem).not.toHaveBeenCalled();
      expect(block).toHaveAttribute("data-prune-armed", "true");

      const overlay = block!.querySelector<HTMLElement>(".vlife-share-armed-overlay");
      expect(overlay).toBeTruthy();
      expect(overlay).toHaveAttribute("data-share-exclude", "true");

      const svg = overlay!.querySelector("svg.vlife-share-armed-x");
      expect(svg).toBeTruthy();
      expect(svg).toHaveAttribute("viewBox", "0 0 100 100");
      expect(svg).toHaveAttribute("preserveAspectRatio", "none");

      const lines = Array.from(svg!.querySelectorAll("line.vlife-share-armed-x-line"));
      expect(lines).toHaveLength(2);
      expect(lines[0]).toHaveAttribute("x1", "0");
      expect(lines[0]).toHaveAttribute("y1", "0");
      expect(lines[0]).toHaveAttribute("x2", "100");
      expect(lines[0]).toHaveAttribute("y2", "100");
      expect(lines[1]).toHaveAttribute("x1", "100");
      expect(lines[1]).toHaveAttribute("y1", "0");
      expect(lines[1]).toHaveAttribute("x2", "0");
      expect(lines[1]).toHaveAttribute("y2", "100");

      // 2nd click on the armed block confirms deletion
      fireEvent.click(overlay!);
      expect(onPruneItem).toHaveBeenCalledTimes(1);
      expect(onPruneItem).toHaveBeenCalledWith(targetPruneId, expect.any(String));
    },
  );

  it("switches armed block when clicking another block, and cancels when clicking blank card header", () => {
    const onPruneItem = vi.fn();
    const { container } = render(
      <ShareCardRenderer
        moduleId="todo"
        bgTheme="dot"
        qrMode="corner"
        prunedIds={new Set()}
        hideInlineAmounts={false}
        interactive
        onPruneItem={onPruneItem}
        data={makeFixtureBundle()}
        zh
      />,
    );

    const kpis = container.querySelector<HTMLElement>('[data-prune-id="todo-kpis"]')!;
    const item1 = container.querySelector<HTMLElement>('[data-prune-id="todo-d-t1"]')!;
    const parentList = container.querySelector<HTMLElement>('[data-prune-id="todo-list"]')!;
    const header = container.querySelector<HTMLElement>(".vlife-share-header")!;

    // Clicking nested child row arms ONLY the child, not parent
    fireEvent.click(item1);
    expect(item1).toHaveAttribute("data-prune-armed", "true");
    expect(parentList).not.toHaveAttribute("data-prune-armed");
    expect(onPruneItem).not.toHaveBeenCalled();

    // Clicking another block switches armed state without deleting either
    fireEvent.click(kpis);
    expect(item1).not.toHaveAttribute("data-prune-armed");
    expect(kpis).toHaveAttribute("data-prune-armed", "true");
    expect(onPruneItem).not.toHaveBeenCalled();

    // Clicking blank header cancels armed state
    fireEvent.click(header);
    expect(kpis).not.toHaveAttribute("data-prune-armed");
    expect(onPruneItem).not.toHaveBeenCalled();
  });

  it("cancels armed state on Escape inside ShareCardStudio without pruning and confirms deletion on second click", async () => {
    const bundle = makeFixtureBundle();
    mockUseShareModuleData.mockReturnValue({ ...bundle, todayStr: "2026-12-03" });

    const { container } = render(
      <LangProvider>
        <ShareCardStudio initialModule="todo" compact />
      </LangProvider>,
    );

    const kpis = container.querySelector<HTMLElement>('[data-prune-id="todo-kpis"]');
    expect(kpis).toBeTruthy();

    fireEvent.click(kpis!);
    expect(kpis).toHaveAttribute("data-prune-armed", "true");
    expect(screen.getByRole("status")).toHaveTextContent(/已标红/);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(kpis).not.toHaveAttribute("data-prune-armed");

    // Arm again and click second time to actually remove from DOM
    fireEvent.click(kpis!);
    expect(kpis).toHaveAttribute("data-prune-armed", "true");
    const overlay = kpis!.querySelector<HTMLElement>(".vlife-share-armed-overlay");
    expect(overlay).toBeTruthy();
    fireEvent.click(overlay!);

    const sidebarToggle = screen.getByRole("button", { name: /核心指标三联卡/ });
    expect(sidebarToggle).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => {
      expect(container.querySelector('[data-prune-id="todo-kpis"]')).toBeNull();
    });
  });

  it("reports expanded preferredCardWidth for multi-day schedules in ShareCardStudio", () => {
    const bundle = makeFixtureBundle();
    mockUseShareModuleData.mockReturnValue({ ...bundle, todayStr: "2026-12-03" });
    const onWidth = vi.fn();

    render(
      <LangProvider>
        <ShareCardStudio
          initialModule="schedule"
          compact
          onPreferredCardWidthChange={onWidth}
        />
      </LangProvider>,
    );

    expect(onWidth).toHaveBeenCalledWith(bundle.schedule.calendar!.recommendedWidthPx);
    expect(bundle.schedule.calendar!.recommendedWidthPx).toBeGreaterThanOrEqual(900);
  });
});

describe("Share card statistics and QR privacy", () => {
  it("counts the displayed selection and stops counting when the excerpt is hidden", () => {
    mockUseShareModuleData.mockReturnValue({
      ...makeFixtureBundle(),
      thoughts: buildThoughtsModel({
        thoughts: [
          { id: "new", title: "最新记录", content: "字🙂 空", created_at: "2026-12-04" },
          { id: "old", title: "旧记录", content: "两 字", created_at: "2026-12-03" },
        ],
        noteCount: 4,
        zh: true,
      }),
    });
    const { container } = render(<LangProvider><ShareCardStudio initialModule="thoughts" compact /></LangProvider>);
    expect(screen.getByText("4 篇学习笔记")).toBeInTheDocument();
    expect(screen.getByText("2 条随想")).toBeInTheDocument();
    expect(screen.getByText("3 个字符")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^精选随想摘录卡/ }));
    expect(screen.getByText("0 个字符")).toBeInTheDocument();
    expect(screen.getByText("随想摘录已隐藏。")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^学习笔记与随想总数/ }));
    expect(screen.queryByText("4 篇学习笔记")).toBeNull();
    expect(container.querySelector(".vlife-share-hero")).toBeInTheDocument();
  });

  it("represents an empty account without inventing a quote", () => {
    const thoughts = buildThoughtsModel({ thoughts: [], noteCount: 0, zh: true });
    render(
      <ShareCardRenderer
        moduleId="thoughts" bgTheme="dot" qrMode="off" prunedIds={new Set()}
        hideInlineAmounts={false} data={{ ...makeFixtureBundle(), thoughts }} zh
      />,
    );
    expect(screen.getByText("0 条随想")).toBeInTheDocument();
    expect(screen.getByText("0 篇学习笔记")).toBeInTheDocument();
    expect(screen.getByText("暂无可分享的随想摘录")).toBeInTheDocument();
    expect(screen.getByText("0 个字符")).toBeInTheDocument();
  });

  it("keeps the QR mounted for reversals and sends the selected endpoint to both export paths", async () => {
    mockUseShareModuleData.mockReturnValue({ ...makeFixtureBundle(), todayStr: "2026-12-04" });
    const { container } = render(<LangProvider><ShareCardStudio initialModule="todo" compact /></LangProvider>);
    const frame = container.querySelector(".vlife-share-frame");
    const qr = container.querySelector('[data-share-qr="corner"]');
    const date = container.querySelector('[data-share-qr="off"]');

    fireEvent.click(screen.getByRole("button", { name: "不加二维码" }));
    expect(qr).toHaveAttribute("aria-hidden", "true");
    expect(date).toHaveAttribute("aria-hidden", "false");
    fireEvent.click(screen.getByRole("button", { name: "保存高清 PNG" }));
    await waitFor(() => expect(exportShareCardPng).toHaveBeenCalledWith(frame, "vlife-todo-2026-12-04.png", "off"));
    expect((await screen.findByText("高清 PNG 已保存")).closest('[role="status"]')).toBeInTheDocument();

    await waitFor(() => expect(screen.getByRole("button", { name: "复制图片" })).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(screen.getByRole("button", { name: "角落微码" }));
    expect(qr).toHaveAttribute("aria-hidden", "false");
    expect(date).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(screen.getByRole("button", { name: "复制图片" }));
    await waitFor(() => expect(copyShareCardPng).toHaveBeenCalledWith(frame, "corner"));
    expect((await screen.findByText("图片已复制到剪贴板")).closest('[role="status"]')).toBeInTheDocument();
  });
});
