import { forwardRef, useEffect, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { motionTokens } from "@/lib/motion-tokens";
import { KubaiGlyph, type KubaiName } from "./KubaiGlyph";
import { PrunableBlock, type ArmedPruneTarget } from "./PrunableBlock";
import { ShareCardFooter } from "./ShareCardFooter";
import { ShareScheduleCalendar } from "./ShareScheduleCalendar";
import { ShareThoughtsBody } from "./ShareThoughtsBody";
import {
  type CaloriesCardModel,
  type FinanceCardModel,
  type ProjectsCardModel,
  type ScheduleCardModel,
  type ShareBgTheme,
  type ShareModuleId,
  type ShareQrMode,
  type SubsCardModel,
  type ThoughtsCardModel,
  type TodoCardModel,
  type WeightCardModel,
} from "./shareModels";
import "./share-card.css";

export interface ShareCardDataBundle {
  dateDisplay: string;
  todo: TodoCardModel;
  finance: FinanceCardModel;
  calories: CaloriesCardModel;
  schedule: ScheduleCardModel;
  weight: WeightCardModel;
  projects: ProjectsCardModel;
  subs: SubsCardModel;
  thoughts: ThoughtsCardModel;
}

export interface ShareCardRendererProps {
  moduleId: ShareModuleId;
  direction?: -1 | 0 | 1;
  bgTheme: ShareBgTheme;
  qrMode: ShareQrMode;
  prunedIds: Set<string>;
  hideInlineAmounts: boolean;
  interactive?: boolean;
  compact?: boolean;
  armedPruneId?: string | null;
  onArmedPruneChange?: (target: ArmedPruneTarget | null) => void;
  onPruneItem?: (id: string, label: string) => void;
  data: ShareCardDataBundle;
  zh: boolean;
}

function TileBox({
  name,
  color,
  bg,
  size = 19,
}: {
  name: KubaiName;
  color: string;
  bg: string;
  size?: number;
}) {
  return (
    <div
      style={{
        width: 30,
        height: 30,
        borderRadius: 9,
        background: bg,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <KubaiGlyph name={name} size={size} color={color} />
    </div>
  );
}

function InlineBare({ name, color }: { name: KubaiName; color: string }) {
  return (
    <span className="vlife-share-inline-ico">
      <KubaiGlyph name={name} size={19} color={color} />
    </span>
  );
}

function WeightTrendSvg({ points }: { points: Array<{ date: string; weight: number }> }) {
  if (points.length < 2) {
    return (
      <div className="py-6 text-center text-xs text-[#6B7280]">
        记录两次以上体重后即可生成趋势曲线
      </div>
    );
  }
  const vals = points.map((p) => p.weight);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(0.5, max - min);
  const w = 420;
  const h = 116;
  const padX = 18;
  const padY = 18;

  const coords = points.map((p, idx) => {
    const x = padX + (idx / (points.length - 1)) * (w - padX * 2);
    const y = padY + (1 - (p.weight - min) / span) * (h - padY * 2 - 8);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const linePath = coords.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x} ${pt.y}`).join(" ");
  const areaPath = `${linePath} L${coords[coords.length - 1].x} ${h - 6} L${coords[0].x} ${h - 6} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={114} style={{ display: "block" }}>
      <defs>
        <linearGradient id="vlifeWtArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4F6BF6" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#4F6BF6" stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <line x1="12" y1="26" x2="408" y2="26" stroke="#F1F3F7" strokeWidth="1" />
      <line x1="12" y1="60" x2="408" y2="60" stroke="#F1F3F7" strokeWidth="1" />
      <line x1="12" y1="94" x2="408" y2="94" stroke="#F1F3F7" strokeWidth="1" />
      <path d={areaPath} fill="url(#vlifeWtArea)" />
      <path d={linePath} fill="none" stroke="#4F6BF6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={coords[0].x} cy={coords[0].y} r="4" fill="#fff" stroke="#4F6BF6" strokeWidth="2.5" />
      <circle cx={last.x} cy={last.y} r="5" fill="#4F6BF6" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

export const ShareCardRenderer = forwardRef<HTMLDivElement, ShareCardRendererProps>(
  function ShareCardRenderer(
    {
      moduleId,
      direction = 0,
      bgTheme,
      qrMode,
      prunedIds,
      hideInlineAmounts,
      interactive = false,
      compact = false,
      armedPruneId,
      onArmedPruneChange,
      onPruneItem,
      data,
      zh,
    },
    ref,
  ) {
    const reduced = useReducedMotion();
    const isOff = (id: string) => prunedIds.has(id);

    const [internalArmed, setInternalArmed] = useState<ArmedPruneTarget | null>(null);
    const isControlledArmed = armedPruneId !== undefined;
    const activeArmedId = interactive ? (isControlledArmed ? armedPruneId : internalArmed?.id ?? null) : null;

    const setArmedTarget = (next: ArmedPruneTarget | null) => {
      if (!isControlledArmed) setInternalArmed(next);
      onArmedPruneChange?.(next);
    };

    useEffect(() => {
      if (!interactive) setInternalArmed(null);
    }, [interactive, moduleId]);

    const handlePruneAction = (id: string, label: string) => {
      if (!interactive || !onPruneItem) return;
      if (activeArmedId === id) {
        setArmedTarget(null);
        onPruneItem(id, label);
      } else {
        setArmedTarget({ id, label });
      }
    };

    const pruneProps = {
      interactive,
      armedId: activeArmedId,
      onPruneAction: handlePruneAction,
      zh,
    };

    const isWideSchedule =
      moduleId === "schedule" && data.schedule.isMultiDay && Boolean(data.schedule.calendar);
    const frameMinWidth =
      isWideSchedule && data.schedule.calendar
        ? data.schedule.calendar.recommendedWidthPx
        : undefined;

    const headerMeta: Record<ShareModuleId, { idx: string; title: string; sub: string; footerLabel: string }> = {
      todo: {
        idx: "01",
        title: zh ? "今日待办复盘" : "Today's Todo",
        sub: `${data.dateDisplay} · ${zh ? "聚焦执行清单" : "Focused execution"}`,
        footerLabel: zh ? "V-Life 今日待办" : "V-Life Todo",
      },
      finance: {
        idx: "02",
        title: `${data.finance.rangeLabel}${zh ? "收支账单" : " Spending"}`,
        sub: `${data.finance.rangeSpanLabel} · ${zh ? "理性消费 · 分类占比" : "Spending breakdown"}`,
        footerLabel: zh ? "V-Life 财务记账" : "V-Life Finance",
      },
      calories: {
        idx: "03",
        title: `${data.calories.rangeLabel}${zh ? "热量与饮食" : " Calories"}`,
        sub: `${data.calories.rangeSpanLabel} · ${zh ? "热量收支与餐次节奏" : "Intake & balance"}`,
        footerLabel: zh ? "V-Life 热量记录" : "V-Life Calories",
      },
      schedule: {
        idx: "04",
        title: `${data.schedule.rangeLabel}${zh ? "日程日历" : " Schedule"}`,
        sub: `${data.schedule.rangeSpanLabel} · ${zh ? "时间块与精力分配" : "Calendar time blocks"}`,
        footerLabel: zh ? "V-Life 日程安排" : "V-Life Schedule",
      },
      weight: {
        idx: "05",
        title: zh ? "减脂趋势复盘" : "Weight Trend",
        sub: zh ? "拒绝焦虑波动 · 看清长期下降曲线" : "Long-term body rhythm",
        footerLabel: zh ? "V-Life 减脂记录" : "V-Life Weight",
      },
      projects: {
        idx: "06",
        title: zh ? "项目推进战报" : "Project Pulse",
        sub: zh ? "把一个想法，拆成可完成的事" : "Build one layer at a time",
        footerLabel: zh ? "V-Life 项目管理" : "V-Life Projects",
      },
      subs: {
        idx: "07",
        title: zh ? "数字订阅清单" : "Subscriptions",
        sub: zh ? "清点固定开支 · 留下真正高频的工具" : "Active tools & renewals",
        footerLabel: zh ? "V-Life 订阅管理" : "V-Life Subscriptions",
      },
      thoughts: {
        idx: "08",
        title: zh ? "灵感与学习摘录" : "Thoughts & Notes",
        sub: zh ? "留住每天真正击中自己的一个念头" : "Captured thoughts & notes",
        footerLabel: zh ? "V-Life 随想笔记" : "V-Life Thoughts",
      },
    };

    const meta = headerMeta[moduleId];
    const slideOffset = reduced || direction === 0 ? 0 : direction * 18;

    return (
      <div
        ref={ref}
        className={`vlife-share-frame theme-${bgTheme} ${compact ? "is-compact" : ""} ${isWideSchedule ? "is-multi-schedule" : ""}`}
        style={frameMinWidth ? { minWidth: `${frameMinWidth}px` } : undefined}
        onClick={() => {
          if (interactive && activeArmedId) setArmedTarget(null);
        }}
      >
        <article className={`vlife-share-card ${interactive ? "is-interactive" : ""}`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={moduleId}
              initial={reduced ? { opacity: 1 } : { opacity: 0, x: slideOffset }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -slideOffset, transition: motionTokens.transition.exit }}
              transition={reduced ? { duration: 0 } : motionTokens.transition.enter}
            >
              {/* Header */}
              <div className="vlife-share-header">
                <div className="vlife-share-wordmark">
                  Vlife<span className="vlife-share-wordmark-dot" aria-hidden="true">.</span>
                </div>
                <div className="vlife-share-title-group">
                  <div className="vlife-share-title">{meta.title}</div>
                  <div className="vlife-share-subtitle">{meta.sub}</div>
                </div>
              </div>

              {/* Rich Inline Lead */}
              {moduleId === "todo" && (
                <p className="vlife-share-lead">
                  今日共推进 <InlineBare name="list-checks" color="#4F6BF6" />
                  <strong>{data.todo.completed} / {data.todo.total} 项待办</strong>，预计专注投入{" "}
                  <InlineBare name="clock" color="#EA580C" />
                  <strong>{data.todo.estimatedLabel}</strong>
                  {data.todo.streak > 0 ? <>，连续打卡 <strong>{data.todo.streak} 天</strong></> : null}
                </p>
              )}
              {moduleId === "finance" && (
                <p className="vlife-share-lead">
                  {data.finance.rangeLabel}共记录 <InlineBare name="receipt" color="#EA580C" />
                  <strong>{data.finance.recordCount} 笔消费</strong>，
                  {data.finance.categories[0] ? <>「<strong>{data.finance.categories[0].name}</strong>」占比最高，</> : null}
                  月度预算结余 <InlineBare name="wallet" color="#16A34A" />
                  <strong>{data.finance.budgetRemainingPct}% 安全水位</strong>
                </p>
              )}
              {moduleId === "calories" && (
                <p className="vlife-share-lead">
                  {data.calories.rangeLabel}净摄入 <InlineBare name="flame" color="#EF4D45" />
                  <strong>{data.calories.net.toLocaleString()} kcal</strong>，
                  {data.calories.diffFromTarget >= 0
                    ? <>低于目标上限 <strong>{data.calories.diffFromTarget.toLocaleString()} kcal</strong></>
                    : <>超出目标 <strong>{Math.abs(data.calories.diffFromTarget).toLocaleString()} kcal</strong></>}
                  ，运动消耗 <InlineBare name="dumbbell" color="#4F6BF6" />
                  <strong>{data.calories.exercise} kcal</strong>
                </p>
              )}
              {moduleId === "schedule" && (
                <p className="vlife-share-lead">
                  {data.schedule.rangeLabel}共安排 <InlineBare name="calendar" color="#1D9BF0" />
                  <strong>{data.schedule.totalEvents} 个日程事件</strong>，累计计划时长{" "}
                  <InlineBare name="clock" color="#EA580C" />
                  <strong>{data.schedule.totalHours}h</strong>
                </p>
              )}
              {moduleId === "weight" && (
                <p className="vlife-share-lead">
                  近期体重变化 <InlineBare name="trending-down" color="#16A34A" />
                  <strong>
                    {data.weight.delta !== null
                      ? `${data.weight.delta > 0 ? "+" : ""}${data.weight.delta} kg`
                      : "持续记录中"}
                  </strong>
                  {data.weight.progressPct !== null ? (
                    <>
                      ，距目标已完成 <InlineBare name="target" color="#4F6BF6" />
                      <strong>{data.weight.progressPct}% 进度</strong>
                    </>
                  ) : null}
                </p>
              )}
              {moduleId === "projects" && (
                <p className="vlife-share-lead">
                  项目 <InlineBare name="kanban" color="#7C3AED" />
                  <strong>{data.projects.projectName}</strong> 加权进度已达{" "}
                  <strong>{data.projects.progress}%</strong>，累计推进{" "}
                  <InlineBare name="flag" color="#16A34A" />
                  <strong>{data.projects.doneCount} 项完成</strong>
                </p>
              )}
              {moduleId === "subs" && (
                <p className="vlife-share-lead">
                  当前保持 <InlineBare name="package" color="#4F6BF6" />
                  <strong>{data.subs.activeCount} 项活跃订阅</strong>，自动折算月均{" "}
                  <InlineBare name="wallet" color="#EA580C" />
                  <strong>¥{data.subs.monthlyCny} / 月</strong>
                </p>
              )}
              {moduleId === "thoughts" && !isOff("th-totals") && (
                <PrunableBlock
                  id="th-totals"
                  label={zh ? "学习笔记与随想总数" : "Total notes & thoughts"}
                  pruned={false}
                  {...pruneProps}
                  className="vlife-share-lead"
                >
                  {zh ? "累计记录" : "Recorded in total"}{" "}
                  <span className="vlife-share-nowrap">
                    <InlineBare name="book-open" color="#7C3AED" />
                    <strong>{data.thoughts.noteCount ?? "—"} {zh ? "篇学习笔记" : "learning notes"}</strong>
                  </span>
                  {zh ? "，" : ", "}
                  <span className="vlife-share-nowrap">
                    <InlineBare name="lightbulb" color="#EA580C" />
                    <strong>{data.thoughts.thoughtCount ?? "—"} {zh ? "条随想" : "thoughts"}</strong>
                  </span>
                </PrunableBlock>
              )}

              <div className="vlife-share-dotted" />

              {/* Body with LayoutGroup for silky smooth item pruning reflow */}
              <LayoutGroup id={`share-body-${moduleId}`}>
                <div className="vlife-share-body">
                  {/* 01 TODO */}
                  {moduleId === "todo" && (
                    <AnimatePresence mode="popLayout">
                      {!isOff("todo-kpis") && (
                        <PrunableBlock
                          key="todo-kpis"
                          id="todo-kpis"
                          label={zh ? "核心指标三联卡" : "KPI strip"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-bento-3"
                        >
                          <div className="vlife-share-tile tint-blue" data-share-match={`${data.todo.pct}%|已完成`}>
                            <span className="vlife-share-kpi-label">完成率</span>
                            <div className="vlife-share-kpi-val is-blue">{data.todo.pct}<small>%</small></div>
                            <span className="vlife-share-kpi-sub">{data.todo.completed}/{data.todo.total} 项</span>
                          </div>
                          <div className="vlife-share-tile">
                            <span className="vlife-share-kpi-label">项目联动</span>
                            <div className="vlife-share-kpi-val">{data.todo.projectCount}<small>张卡</small></div>
                            <span className="vlife-share-kpi-sub">跨页排期任务</span>
                          </div>
                          <div className="vlife-share-tile tint-green">
                            <span className="vlife-share-kpi-label">连续打卡</span>
                            <div className="vlife-share-kpi-val is-green">{data.todo.streak}<small>天</small></div>
                            <span className="vlife-share-kpi-sub">习惯积累</span>
                          </div>
                        </PrunableBlock>
                      )}

                      {!isOff("todo-list") && (
                        <PrunableBlock
                          key="todo-list"
                          id="todo-list"
                          label={zh ? "清单完成明细" : "Task breakdown"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-mock"
                        >
                          <div className="vlife-share-mock-bar sky">
                            <span className="inline-flex items-center gap-1.5">
                              <KubaiGlyph name="clipboard-check" size={15} color="#1D6AE5" /> 清单完成明细
                            </span>
                            <span style={{ fontSize: 10.5, color: "#6B7280" }}>今日重点</span>
                          </div>
                          <div className="vlife-share-mock-content">
                            <AnimatePresence mode="popLayout">
                              {data.todo.items.length === 0 ? (
                                <div className="py-3 text-center text-xs text-[#6B7280]">今日暂无待办记录</div>
                              ) : (
                                data.todo.items.map((item) =>
                                  !isOff(item.id) ? (
                                    <PrunableBlock
                                      key={item.id}
                                      id={item.id}
                                      label={item.title}
                                      shareMatch={item.title}
                                      pruned={false}
                                      {...pruneProps}
                                      className={`vlife-share-row ${item.done ? "is-done" : ""}`}
                                    >
                                      <span className="vlife-share-row-left">
                                        <KubaiGlyph
                                          name={item.done ? "circle-check" : "circle-dot"}
                                          size={16}
                                          color={item.done ? "#16A34A" : "#EA580C"}
                                        />
                                        <span className="vlife-share-row-title">{item.title}</span>
                                      </span>
                                      <span className={`vlife-share-chip ${item.tone}`}>{item.tag}</span>
                                    </PrunableBlock>
                                  ) : null,
                                )
                              )}
                            </AnimatePresence>
                          </div>
                        </PrunableBlock>
                      )}

                      {!isOff("todo-footer-bar") && (
                        <PrunableBlock
                          key="todo-footer-bar"
                          id="todo-footer-bar"
                          label={zh ? "专注估算与连击摘要" : "Summary bar"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-pair"
                        >
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="flame" size={16} color="#EF4D45" /> 专注估算：<strong>{data.todo.estimatedLabel}</strong>
                          </span>
                          <span className="vlife-share-pair-div" />
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="sparkles" size={16} color="#4F6BF6" /> 完成度：<strong>{data.todo.pct}%</strong>
                          </span>
                        </PrunableBlock>
                      )}
                    </AnimatePresence>
                  )}

                  {/* 02 FINANCE */}
                  {moduleId === "finance" && (
                    <AnimatePresence mode="popLayout">
                      {!isOff("fin-totals") && (
                        <PrunableBlock
                          key="fin-totals"
                          id="fin-totals"
                          label={zh ? "总支出与月预算金额卡" : "Totals"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-bento-2"
                        >
                          <div className="vlife-share-tile tint-blue" data-share-match="本月支出|支出|¥">
                            <span className="vlife-share-kpi-label">{data.finance.rangeLabel}总支出</span>
                            <div className="vlife-share-kpi-val is-blue">¥ {data.finance.totalCny.toFixed(0)}</div>
                            <span className="vlife-share-kpi-sub">共 {data.finance.recordCount} 笔记录</span>
                          </div>
                          <div className="vlife-share-tile tint-green">
                            <span className="vlife-share-kpi-label">月度预算剩余</span>
                            <div className="vlife-share-kpi-val is-green">¥ {data.finance.budgetRemaining.toFixed(0)}</div>
                            <span className="vlife-share-kpi-sub">占月预算 {data.finance.budgetRemainingPct}%</span>
                          </div>
                        </PrunableBlock>
                      )}

                      {!isOff("fin-cats") && (
                        <PrunableBlock
                          key="fin-cats"
                          id="fin-cats"
                          label={zh ? "支出分类占比条" : "Categories"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-tile"
                          style={{ gap: 10 }}
                        >
                          <div className="flex items-center justify-between">
                            <strong style={{ fontSize: 13.5 }}>支出分类占比</strong>
                            <span className="vlife-share-chip blue">消费结构分布</span>
                          </div>
                          {data.finance.categories.length === 0 ? (
                            <div className="py-2 text-xs text-[#6B7280]">该周期暂无消费记录</div>
                          ) : (
                            data.finance.categories.map((cat) =>
                              !isOff(cat.id) ? (
                                <PrunableBlock
                                  key={cat.id}
                                  id={cat.id}
                                  label={`${cat.name} (${cat.pct}%)`}
                                  shareMatch={cat.name}
                                  pruned={false}
                                  {...pruneProps}
                                  className="vlife-share-prunable-inline"
                                  style={{ display: "flex", flexDirection: "column", gap: 4 }}
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11.8px] font-bold">
                                    <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap">
                                      <KubaiGlyph name={cat.icon} size={14} color={cat.color} />
                                      <span className="truncate">{cat.name}</span>
                                    </span>
                                    <span className="vlife-share-nowrap tabular-nums">
                                      {cat.pct}%
                                      {!hideInlineAmounts ? ` · ¥${cat.amount.toFixed(0)}` : ""}
                                    </span>
                                  </div>
                                  <div className="h-[9px] overflow-hidden rounded-full bg-[#E5E7EB]">
                                    <div
                                      style={{
                                        width: `${cat.pct}%`,
                                        height: "100%",
                                        borderRadius: 999,
                                        background: cat.color,
                                        transition: reduced ? "none" : "width 320ms cubic-bezier(0.22, 1, 0.36, 1)",
                                      }}
                                    />
                                  </div>
                                </PrunableBlock>
                              ) : null,
                            )
                          )}
                        </PrunableBlock>
                      )}

                      {!isOff("fin-records") && (
                        <PrunableBlock
                          key="fin-records"
                          id="fin-records"
                          label={zh ? "最大单笔消费明细" : "Top expenses"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-mock"
                        >
                          <div className="vlife-share-mock-bar orange">
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              <KubaiGlyph name="trending-down" size={15} color="#C2410C" /> 大额单笔记录
                            </span>
                            <span className="vlife-share-nowrap" style={{ fontSize: 10.5, color: "#6B7280" }}>自动折算 CNY</span>
                          </div>
                          <div className="vlife-share-mock-content">
                            {data.finance.topTx.length === 0 ? (
                              <div className="py-2 text-center text-xs text-[#6B7280]">暂无单笔支出</div>
                            ) : (
                              data.finance.topTx.map((tx) =>
                                !isOff(tx.id) ? (
                                  <PrunableBlock
                                    key={tx.id}
                                    id={tx.id}
                                    label={tx.name}
                                    shareMatch={tx.name}
                                    pruned={false}
                                    {...pruneProps}
                                    className="vlife-share-row"
                                  >
                                    <span className="vlife-share-row-left">
                                      <KubaiGlyph name="wallet" size={15} color="#EA580C" />
                                      <span className="vlife-share-row-title">{tx.name}</span>
                                    </span>
                                    <span className="vlife-share-nowrap font-bold tabular-nums text-[12.5px] text-[#EF4D45]">
                                      -¥{tx.amount.toFixed(1)}
                                    </span>
                                  </PrunableBlock>
                                ) : null,
                              )
                            )}
                          </div>
                        </PrunableBlock>
                      )}
                    </AnimatePresence>
                  )}

                  {/* 03 CALORIES */}
                  {moduleId === "calories" && (
                    <AnimatePresence mode="popLayout">
                      {!isOff("cal-macros") && (
                        <PrunableBlock
                          key="cal-macros"
                          id="cal-macros"
                          label={zh ? "三餐分布汇总卡" : "Meal breakdown"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-bento-3"
                        >
                          {data.calories.mealStats.map((s) => (
                            <div
                              key={s.id}
                              className={`vlife-share-tile ${s.tint === "orange" ? "tint-orange" : s.tint === "green" ? "tint-green" : ""}`}
                            >
                              <span className="vlife-share-kpi-label">{s.label}</span>
                              <div className={`vlife-share-kpi-val ${s.tint === "green" ? "is-green" : ""}`}>
                                {s.cal}<small>kcal</small>
                              </div>
                              <span className="vlife-share-kpi-sub">占摄入 {s.pct}%</span>
                            </div>
                          ))}
                        </PrunableBlock>
                      )}

                      <div className="vlife-share-bento-2-wide-left">
                        {!isOff("cal-meals") && (
                          <PrunableBlock
                            key="cal-meals"
                            id="cal-meals"
                            label={zh ? "饮食明细记录" : "Meals"}
                            pruned={false}
                            {...pruneProps}
                            className="vlife-share-mock"
                          >
                            <div className="vlife-share-mock-bar green">
                              <span className="inline-flex items-center gap-1.5">
                                <KubaiGlyph name="utensils" size={15} color="#15803D" /> 今日饮食明细
                              </span>
                              <span style={{ fontSize: 10.5, color: "#6B7280" }}>kcal</span>
                            </div>
                            <div className="vlife-share-mock-content">
                              {data.calories.meals.length === 0 ? (
                                <div className="py-4 text-center text-xs text-[#6B7280]">今日尚未记录饮食</div>
                              ) : (
                                data.calories.meals.map((m) =>
                                  !isOff(m.id) ? (
                                    <PrunableBlock
                                      key={m.id}
                                      id={m.id}
                                      label={`${m.name} (${m.cal} kcal)`}
                                      shareMatch={m.name}
                                      pruned={false}
                                      {...pruneProps}
                                      className="vlife-share-row"
                                    >
                                      <span className="vlife-share-row-left">
                                        <KubaiGlyph name={m.icon} size={15} color={m.color} />
                                        <span className="vlife-share-row-title">{m.name}</span>
                                      </span>
                                      <span className="vlife-share-nowrap font-extrabold tabular-nums text-[12px]">{m.cal}</span>
                                    </PrunableBlock>
                                  ) : null,
                                )
                              )}
                            </div>
                          </PrunableBlock>
                        )}

                        {!isOff("cal-chart") && (
                          <PrunableBlock
                            key="cal-chart"
                            id="cal-chart"
                            label={zh ? "近 5 日摄入柱状图" : "5-day chart"}
                            pruned={false}
                            {...pruneProps}
                            className="vlife-share-mock"
                          >
                            <div className="vlife-share-mock-bar">
                              <span className="inline-flex items-center gap-1.5">
                                <KubaiGlyph name="flame" size={15} color="#4F6BF6" /> 近 5 日净摄入
                              </span>
                              <span style={{ fontSize: 10.5, color: "#6B7280" }}>kcal</span>
                            </div>
                            <div style={{ padding: "10px 8px 8px" }}>
                              {(() => {
                                const maxCal = Math.max(1200, ...data.calories.chartDays.map((d) => d.cal));
                                return (
                                  <>
                                    <div
                                      style={{
                                        height: 106,
                                        display: "flex",
                                        alignItems: "flex-end",
                                        justifyContent: "space-around",
                                        padding: "14px 4px 0",
                                        borderBottom: "1px solid #ECEFF4",
                                      }}
                                    >
                                      {data.calories.chartDays.map((d, i) => {
                                        const barH = Math.max(8, Math.round((d.cal / maxCal) * 76));
                                        return (
                                          <div key={i} className="flex flex-col items-center gap-1" style={{ width: 34 }}>
                                            <span className="text-[9.5px] font-extrabold tabular-nums text-[#4B5563]">
                                              {d.cal}
                                            </span>
                                            <div
                                              style={{
                                                width: 18,
                                                height: barH,
                                                borderRadius: "5px 5px 0 0",
                                                background: d.isToday
                                                  ? "linear-gradient(180deg, #5270F7 0%, #3E5CE8 100%)"
                                                  : "#CBD5E1",
                                              }}
                                            />
                                          </div>
                                        );
                                      })}
                                    </div>
                                    <div className="flex justify-around pt-1 text-[10px] font-bold text-[#6B7280]">
                                      {data.calories.chartDays.map((d, i) => (
                                        <span key={i}>{d.label}</span>
                                      ))}
                                    </div>
                                  </>
                                );
                              })()}
                            </div>
                          </PrunableBlock>
                        )}
                      </div>

                      {!isOff("cal-footer-bar") && (
                        <PrunableBlock
                          key="cal-footer-bar"
                          id="cal-footer-bar"
                          label={zh ? "运动消耗与目标摘要条" : "Target strip"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-pair"
                        >
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="dumbbell" size={16} color="#4F6BF6" /> 运动消耗：<strong>{data.calories.exercise} kcal</strong>
                          </span>
                          <span className="vlife-share-pair-div" />
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="target" size={16} color="#16A34A" /> 目标预算：<strong>{data.calories.target} kcal</strong>
                          </span>
                        </PrunableBlock>
                      )}
                    </AnimatePresence>
                  )}

                  {/* 04 SCHEDULE */}
                  {moduleId === "schedule" && (
                    <AnimatePresence mode="popLayout">
                      {!isOff("sch-timeline") && (
                        <PrunableBlock
                          key="sch-timeline"
                          id="sch-timeline"
                          label={data.schedule.isMultiDay ? (zh ? "多日日历视图网格" : "Calendar grid") : (zh ? "日程时间块列表" : "Timeline")}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-prunable-cal flex flex-col gap-2"
                        >
                          {data.schedule.isMultiDay && data.schedule.calendar ? (
                            <ShareScheduleCalendar
                              calendar={data.schedule.calendar}
                              prunedIds={prunedIds}
                              interactive={interactive}
                              armedId={activeArmedId}
                              onPruneAction={handlePruneAction}
                              zh={zh}
                            />
                          ) : data.schedule.blocks.length === 0 ? (
                            <div className="vlife-share-tile text-center text-xs text-[#6B7280]">该时段暂无日程安排</div>
                          ) : (
                            data.schedule.blocks.map((b) =>
                              !isOff(b.id) ? (
                                <PrunableBlock
                                  key={b.id}
                                  id={b.id}
                                  label={`${b.time} ${b.title}`}
                                  shareMatch={b.title}
                                  pruned={false}
                                  {...pruneProps}
                                  style={{
                                    display: "grid",
                                    gridTemplateColumns: "52px 4px 1fr auto",
                                    alignItems: "center",
                                    gap: 9,
                                    background: "#FAFBFD",
                                    border: "1px solid #EEF0F5",
                                    borderRadius: 12,
                                    padding: "8px 10px",
                                  }}
                                >
                                  <span className="font-extrabold tabular-nums text-[11.5px] text-[#6B7280]">{b.time}</span>
                                  <span style={{ width: 4, height: 26, borderRadius: 99, background: b.color }} />
                                  <div className="min-w-0">
                                    <div className="truncate text-[12.2px] font-extrabold text-[#111827]">{b.title}</div>
                                    <div className="text-[10.5px] text-[#6B7280]">{b.spanLabel}</div>
                                  </div>
                                  <span className={`vlife-share-chip ${b.tone}`}>{b.tag}</span>
                                </PrunableBlock>
                              ) : null,
                            )
                          )}
                        </PrunableBlock>
                      )}

                      {!isOff("sch-stats") && (
                        <PrunableBlock
                          key="sch-stats"
                          id="sch-stats"
                          label={zh ? "三类耗时统计卡" : "Time summary"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-bento-3"
                        >
                          {data.schedule.buckets.map((bk, idx) => (
                            <div
                              key={idx}
                              className={`vlife-share-tile ${bk.tint === "blue" ? "tint-blue" : bk.tint === "green" ? "tint-green" : "tint-orange"}`}
                            >
                              <span className="vlife-share-kpi-label">{bk.label}</span>
                              <div className={`vlife-share-kpi-val ${bk.tint === "blue" ? "is-blue" : bk.tint === "green" ? "is-green" : ""}`}>
                                {bk.hours}<small>h</small>
                              </div>
                            </div>
                          ))}
                        </PrunableBlock>
                      )}
                    </AnimatePresence>
                  )}

                  {/* 05 WEIGHT */}
                  {moduleId === "weight" && (
                    <AnimatePresence mode="popLayout">
                      {!isOff("wt-abs") && (
                        <PrunableBlock
                          key="wt-abs"
                          id="wt-abs"
                          label={zh ? "当前体重与目标体重（绝对值）" : "Current & target kg"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-bento-2"
                        >
                          <div className="vlife-share-tile tint-green" data-share-match="当前体重|kg">
                            <span className="vlife-share-kpi-label">当前体重</span>
                            <div className="vlife-share-kpi-val is-green">
                              {data.weight.latestWeight !== null ? data.weight.latestWeight.toFixed(1) : "—"}
                              <small>kg</small>
                            </div>
                            <span className="vlife-share-kpi-sub">累计记录 {data.weight.recordDays} 次</span>
                          </div>
                          <div className="vlife-share-tile">
                            <span className="vlife-share-kpi-label">阶段目标</span>
                            <div className="vlife-share-kpi-val">
                              {data.weight.targetWeight !== null ? data.weight.targetWeight.toFixed(1) : "—"}
                              <small>kg</small>
                            </div>
                            <span className="vlife-share-kpi-sub">
                              {data.weight.latestWeight !== null && data.weight.targetWeight !== null
                                ? `距离目标 ${Math.max(0, Number((data.weight.latestWeight - data.weight.targetWeight).toFixed(1)))} kg`
                                : "设置页可配置目标"}
                            </span>
                          </div>
                        </PrunableBlock>
                      )}

                      {!isOff("wt-curve") && (
                        <PrunableBlock
                          key="wt-curve"
                          id="wt-curve"
                          label={zh ? "近期体重变化曲线" : "Trend curve"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-mock"
                        >
                          <div className="vlife-share-mock-bar">
                            <span className="inline-flex items-center gap-1.5">
                              <KubaiGlyph name="scale" size={15} color="#0D9488" /> 近期体重趋势曲线
                            </span>
                            <span className="vlife-share-chip green">稳步记录</span>
                          </div>
                          <div style={{ padding: "10px 12px 8px" }}>
                            <WeightTrendSvg points={data.weight.points} />
                          </div>
                        </PrunableBlock>
                      )}

                      {!isOff("wt-meta") && (
                        <PrunableBlock
                          key="wt-meta"
                          id="wt-meta"
                          label={zh ? "腰围与连续记录摘要条" : "Waist & streak"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-pair"
                        >
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="heart-pulse" size={16} color="#EF4D45" /> 最新腰围：
                            <strong>{data.weight.latestWaist !== null ? `${data.weight.latestWaist} cm` : "未记录"}</strong>
                          </span>
                          <span className="vlife-share-pair-div" />
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="trophy" size={16} color="#D97706" /> 累计称重：<strong>{data.weight.recordDays} 次</strong>
                          </span>
                        </PrunableBlock>
                      )}
                    </AnimatePresence>
                  )}

                  {/* 06 PROJECTS */}
                  {moduleId === "projects" && (
                    <AnimatePresence mode="popLayout">
                      {!isOff("proj-summary") && (
                        <PrunableBlock
                          key="proj-summary"
                          id="proj-summary"
                          label={zh ? "项目进度与状态分布条" : "Progress bar"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-tile tint-blue"
                          style={{ gap: 10 }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TileBox name="kanban" color="#4F6BF6" bg="#E5ECFF" />
                              <div className="min-w-0">
                                <div
                                  data-share-match={data.projects.projectName}
                                  className="truncate text-[14.5px] font-extrabold text-[#111827]"
                                >
                                  {data.projects.projectName}
                                </div>
                                <div className="text-[11px] text-[#6B7280]">{data.projects.daysLeftLabel}</div>
                              </div>
                            </div>
                            <div className="vlife-share-kpi-val is-blue">{data.projects.progress}<small>%</small></div>
                          </div>
                          <div className="flex gap-1" style={{ height: 8 }}>
                            <span style={{ flex: Math.max(0.2, data.projects.doneCount), background: "#16A34A", borderRadius: 99 }} />
                            <span style={{ flex: Math.max(0.2, data.projects.inProgressCount), background: "#4F6BF6", borderRadius: 99 }} />
                            <span style={{ flex: Math.max(0.2, data.projects.todoCount), background: "#CBD5E1", borderRadius: 99 }} />
                          </div>
                          <div className="flex justify-between text-[10.8px] font-bold text-[#6B7280]">
                            <span>已完成 {data.projects.doneCount} 项</span>
                            <span>推进中 {data.projects.inProgressCount} 项</span>
                            <span>待办 {data.projects.todoCount} 项</span>
                          </div>
                        </PrunableBlock>
                      )}

                      {!isOff("proj-nodes") && (
                        <PrunableBlock
                          key="proj-nodes"
                          id="proj-nodes"
                          label={zh ? "关键节点与任务列表" : "Deliverables"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-mock"
                        >
                          <div className="vlife-share-mock-bar">
                            <span className="inline-flex items-center gap-1.5">
                              <KubaiGlyph name="flag" size={15} color="#16A34A" /> 阶段交付节点
                            </span>
                            <span style={{ fontSize: 10.5, color: "#6B7280" }}>按权重核算</span>
                          </div>
                          <div className="vlife-share-mock-content">
                            {data.projects.items.map((item) =>
                              !isOff(item.id) ? (
                                <PrunableBlock
                                  key={item.id}
                                  id={item.id}
                                  label={item.title}
                                  shareMatch={item.title}
                                  pruned={false}
                                  {...pruneProps}
                                  className={`vlife-share-row ${item.done ? "is-done" : ""}`}
                                >
                                  <span className="vlife-share-row-left">
                                    <KubaiGlyph
                                      name={item.done ? "circle-check" : "circle-dot"}
                                      size={16}
                                      color={item.done ? "#16A34A" : "#4F6BF6"}
                                    />
                                    <span className="vlife-share-row-title">{item.title}</span>
                                  </span>
                                  <span className={`vlife-share-chip ${item.tone}`}>{item.badge}</span>
                                </PrunableBlock>
                              ) : null,
                            )}
                          </div>
                        </PrunableBlock>
                      )}

                      {!isOff("proj-habit") && (
                        <PrunableBlock
                          key="proj-habit"
                          id="proj-habit"
                          label={zh ? "项目习惯与状态条" : "Habits strip"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-pair"
                        >
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="repeat" size={16} color="#7C3AED" /> 项目习惯：<strong>{data.projects.habitCount} 项独立打卡</strong>
                          </span>
                          <span className="vlife-share-pair-div" />
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="calendar-check" size={16} color="#16A34A" /> 稳步推进中
                          </span>
                        </PrunableBlock>
                      )}
                    </AnimatePresence>
                  )}

                  {/* 07 SUBSCRIPTIONS */}
                  {moduleId === "subs" && (
                    <AnimatePresence mode="popLayout">
                      <div className="vlife-share-bento-2">
                        {data.subs.items.length === 0 ? (
                          <div className="vlife-share-tile col-span-2 text-center text-xs text-[#6B7280]">
                            暂无活跃订阅记录
                          </div>
                        ) : (
                          data.subs.items.map((item) =>
                            !isOff(item.id) ? (
                              <PrunableBlock
                                key={item.id}
                                id={item.id}
                                label={`${item.name} (${item.amountLabel})`}
                                shareMatch={item.name}
                                pruned={false}
                                {...pruneProps}
                                className="vlife-share-tile"
                              >
                                <div className="flex items-center justify-between">
                                  <TileBox
                                    name={item.icon}
                                    color={item.tone === "green" ? "#16A34A" : item.tone === "purple" ? "#7C3AED" : "#4F6BF6"}
                                    bg={item.tone === "green" ? "#E4F8EC" : item.tone === "purple" ? "#F0E8FF" : "#E6F0FF"}
                                  />
                                  <span className={`vlife-share-chip ${item.tone}`}>{item.category}</span>
                                </div>
                                <div className="truncate text-[13.5px] font-extrabold text-[#111827]">{item.name}</div>
                                <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#6B7280]">
                                  <span className="whitespace-nowrap">{item.cycleLabel}</span>
                                  <strong className="vlife-share-nowrap font-extrabold text-[#111827]">{item.amountLabel}</strong>
                                </div>
                              </PrunableBlock>
                            ) : null,
                          )
                        )}
                      </div>

                      {!isOff("sub-total-bar") && (
                        <PrunableBlock
                          key="sub-total-bar"
                          id="sub-total-bar"
                          label={zh ? "最近续费与年化总计条" : "Annual total bar"}
                          pruned={false}
                          {...pruneProps}
                          className="vlife-share-pair"
                        >
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="alarm-clock" size={16} color="#EF4D45" /> 最近续费：
                            <strong>{data.subs.nextDueDays !== null ? `${data.subs.nextDueDays} 天后` : "无近期扣款"}</strong>
                          </span>
                          <span className="vlife-share-pair-div" />
                          <span className="vlife-share-pair-item">
                            <KubaiGlyph name="trending-up" size={16} color="#4F6BF6" /> 年化总计：<strong>¥{data.subs.annualCny.toLocaleString()}</strong>
                          </span>
                        </PrunableBlock>
                      )}
                    </AnimatePresence>
                  )}

                  {moduleId === "thoughts" && (
                    <ShareThoughtsBody thoughts={data.thoughts} prunedIds={prunedIds} pruneProps={pruneProps} zh={zh} />
                  )}
                </div>
              </LayoutGroup>

              <ShareCardFooter page={meta.idx} label={meta.footerLabel} date={data.dateDisplay} qrMode={qrMode} />
            </motion.div>
          </AnimatePresence>
        </article>
      </div>
    );
  },
);
