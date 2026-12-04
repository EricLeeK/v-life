import {
  addDays,
  eachDayOfInterval,
  format,
  isBefore,
  isEqual,
  parseISO,
  startOfWeek,
  subDays,
} from "date-fns";
import { zhCN } from "date-fns/locale";
import type { KubaiName } from "./KubaiGlyph";

export type ShareModuleId =
  | "todo"
  | "finance"
  | "calories"
  | "schedule"
  | "weight"
  | "projects"
  | "subs"
  | "thoughts";

export interface ShareDateWindow {
  start: string; // yyyy-MM-dd
  end: string; // yyyy-MM-dd
}

export type ShareBgTheme = "dot" | "warm" | "mint";
export type ShareQrMode = "corner" | "off";

export const OFFICIAL_SITE_URL = "https://shenghuo.homes";
export const OFFICIAL_SITE_HOST = "shenghuo.homes";
export const MAX_SHARE_RANGE_DAYS = 7;

export interface ShareModuleMeta {
  id: ShareModuleId;
  indexStr: string;
  labelZh: string;
  labelEn: string;
  icon: KubaiName;
  color: string;
  supportsDateRange: boolean;
}

export const SHARE_MODULES: readonly ShareModuleMeta[] = [
  { id: "todo", indexStr: "01", labelZh: "今日待办", labelEn: "Today's Todo", icon: "list-checks", color: "#4F6BF6", supportsDateRange: false },
  { id: "finance", indexStr: "02", labelZh: "财务记账", labelEn: "Finance", icon: "wallet", color: "#EA580C", supportsDateRange: true },
  { id: "calories", indexStr: "03", labelZh: "热量饮食", labelEn: "Calories", icon: "flame", color: "#16A34A", supportsDateRange: true },
  { id: "schedule", indexStr: "04", labelZh: "日程时间", labelEn: "Schedule", icon: "calendar", color: "#1D9BF0", supportsDateRange: true },
  { id: "weight", indexStr: "05", labelZh: "减脂趋势", labelEn: "Weight Loss", icon: "scale", color: "#0D9488", supportsDateRange: true },
  { id: "projects", indexStr: "06", labelZh: "项目推进", labelEn: "Projects", icon: "kanban", color: "#7C3AED", supportsDateRange: false },
  { id: "subs", indexStr: "07", labelZh: "订阅清单", labelEn: "Subscriptions", icon: "receipt", color: "#4F6BF6", supportsDateRange: false },
  { id: "thoughts", indexStr: "08", labelZh: "随想笔记", labelEn: "Thoughts", icon: "quote", color: "#EF4D45", supportsDateRange: false },
] as const;

export interface PruneOption {
  id: string;
  group: string;
  label: string;
}

export interface TodoCardModel {
  completed: number;
  total: number;
  pct: number;
  projectCount: number;
  streak: number;
  estimatedLabel: string;
  items: Array<{ id: string; title: string; done: boolean; tag: string; tone: "blue" | "purple" | "green" | "orange" }>;
  options: PruneOption[];
}

export interface FinanceCardModel {
  rangeLabel: string;
  rangeSpanLabel: string;
  totalCny: number;
  recordCount: number;
  budget: number;
  budgetRemaining: number;
  budgetRemainingPct: number;
  categories: Array<{ id: string; name: string; pct: number; amount: number; color: string; icon: KubaiName }>;
  topTx: Array<{ id: string; name: string; category: string; amount: number }>;
  options: PruneOption[];
}

export interface CaloriesCardModel {
  rangeLabel: string;
  rangeSpanLabel: string;
  intake: number;
  exercise: number;
  net: number;
  target: number;
  diffFromTarget: number;
  mealStats: Array<{ id: string; label: string; cal: number; pct: number; tint: "orange" | "green" | "neutral" }>;
  meals: Array<{ id: string; name: string; cal: number; type: string; icon: KubaiName; color: string }>;
  chartDays: Array<{ label: string; cal: number; isToday: boolean }>;
  options: PruneOption[];
}

export interface ScheduleCalendarEventItem {
  id: string;
  title: string;
  timeLabel: string;
  endLabel: string;
  timeRangeLabel: string;
  durationMin: number;
  topPct: number;
  heightPct: number;
  topPx: number;
  heightPx: number;
  leftPct: number;
  widthPct: number;
  overlapCols: number;
  zOrder: number;
  barColor: string;
  bg: string;
  border: string;
  textColor: string;
  done: boolean;
}

export interface ScheduleCardModel {
  rangeLabel: string;
  rangeSpanLabel: string;
  isMultiDay: boolean;
  totalEvents: number;
  totalHours: number;
  blocks: Array<{ id: string; time: string; title: string; spanLabel: string; tag: string; color: string; tone: "blue" | "purple" | "green" | "orange" }>;
  calendar?: {
    startHour: number;
    endHour: number;
    pxPerHour: number;
    gridHeightPx: number;
    recommendedWidthPx: number;
    maxOverlapCols: number;
    ticks: Array<{ label: string; topPct: number; topPx: number; major: boolean }>;
    days: Array<{
      dateStr: string;
      weekday: string;
      dayNum: string;
      monthPrefix?: string;
      isToday: boolean;
      events: ScheduleCalendarEventItem[];
    }>;
  };
  buckets: Array<{ label: string; hours: number; tint: "blue" | "green" | "orange" }>;
  options: PruneOption[];
}

export interface WeightCardModel {
  rangeLabel: string;
  latestWeight: number | null;
  targetWeight: number | null;
  delta: number | null;
  progressPct: number | null;
  points: Array<{ date: string; weight: number }>;
  latestWaist: number | null;
  recordDays: number;
  options: PruneOption[];
}

export interface ProjectsCardModel {
  projectName: string;
  progress: number;
  daysLeftLabel: string;
  doneCount: number;
  inProgressCount: number;
  todoCount: number;
  habitCount: number;
  items: Array<{ id: string; title: string; done: boolean; badge: string; tone: "green" | "blue" | "orange" }>;
  options: PruneOption[];
}

export interface SubsCardModel {
  activeCount: number;
  monthlyCny: number;
  annualCny: number;
  nextDueDays: number | null;
  items: Array<{ id: string; name: string; category: string; cycleLabel: string; amountLabel: string; icon: KubaiName; tone: "blue" | "green" | "purple" | "orange" }>;
  options: PruneOption[];
}

export interface ThoughtsCardModel {
  selectedId: string | null;
  thoughtCount: number | null;
  noteCount: number | null;
  featuredTitle: string;
  featuredBody: string;
  featuredTag: string;
  featuredDate: string;
  allThoughts: Array<{ id: string; title: string; snippet: string; date: string }>;
  options: PruneOption[];
}

export function clampDateWindow(win: ShareDateWindow): { start: string; end: string; days: Date[] } {
  let s = parseISO(win.start);
  let e = parseISO(win.end);
  if (Number.isNaN(s.getTime())) s = new Date();
  if (Number.isNaN(e.getTime())) e = s;
  if (e < s) {
    const tmp = s;
    s = e;
    e = tmp;
  }
  const list = eachDayOfInterval({ start: s, end: e });
  const capped = list.slice(0, MAX_SHARE_RANGE_DAYS);
  const startStr = format(capped[0], "yyyy-MM-dd");
  const endStr = format(capped[capped.length - 1], "yyyy-MM-dd");
  return { start: startStr, end: endStr, days: capped };
}

export function describeDateWindow(win: ShareDateWindow, todayStr: string, zh: boolean): {
  titleWord: string;
  spanLabel: string;
  dayCount: number;
  start: string;
  end: string;
  days: Date[];
} {
  const { start, end, days } = clampDateWindow(win);
  const dayCount = days.length;
  const today = parseISO(todayStr);
  const weekStartStr = format(startOfWeek(today, { weekStartsOn: 1 }), "yyyy-MM-dd");
  const weekEndStr = format(addDays(startOfWeek(today, { weekStartsOn: 1 }), 6), "yyyy-MM-dd");

  if (dayCount === 1) {
    const isToday = start === todayStr;
    const shortDate = start.replace(/-/g, ".");
    return {
      titleWord: isToday ? (zh ? "今日" : "Today") : start.slice(5).replace("-", "/"),
      spanLabel: isToday ? `${shortDate}` : shortDate,
      dayCount,
      start,
      end,
      days,
    };
  }

  const spanLabel = `${start.slice(5).replace("-", ".")} – ${end.slice(5).replace("-", ".")}`;
  const isThisWeek = start === weekStartStr && end === weekEndStr;
  const titleWord = isThisWeek
    ? zh
      ? "本周"
      : "This Week"
    : zh
      ? `${dayCount} 日`
      : `${dayCount}-Day`;

  return { titleWord, spanLabel, dayCount, start, end, days };
}

const CAT_ICONS: Record<string, KubaiName> = {
  "餐饮": "utensils",
  "日用": "shopping-bag",
  "交通": "bus",
  "住房": "home",
  "通讯/订阅": "smartphone",
  "医疗": "heart-pulse",
  "服饰": "hanger",
  "娱乐": "gamepad",
  "学习": "book-open",
  "电子": "monitor",
  "大额": "gem",
  "税费": "file-text",
  "其他": "package",
};

const CAT_COLORS = ["#4F6BF6", "#7C3AED", "#0D9488", "#EA580C", "#94A3B8"];

export function buildTodoModel(params: {
  todayTasks: any[];
  projectTasks: any[];
  streak: number;
  zh: boolean;
}): TodoCardModel {
  const dailyItems = params.todayTasks.map((t: any, i: number) => ({
    id: `todo-d-${t.id || i}`,
    title: t.todos?.title || t.title || (params.zh ? "待办事项" : "Task"),
    done: Boolean(t.is_completed),
    tag: t.todos?.category || (params.zh ? "今日" : "Today"),
    tone: (t.is_completed ? "green" : t.todos?.importance === "urgent" ? "orange" : "blue") as "green" | "orange" | "blue",
  }));
  const projItems = params.projectTasks.map((t: any, i: number) => ({
    id: `todo-p-${t.id || i}`,
    title: t.title || (params.zh ? "项目任务" : "Project task"),
    done: t.status === "done",
    tag: t.projects?.name || (params.zh ? "项目" : "Project"),
    tone: "purple" as const,
  }));
  const all = [...dailyItems, ...projItems];
  const completed = all.filter((x) => x.done).length;
  const total = all.length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const visible = all.slice(0, 5);
  const totalMin =
    params.projectTasks.reduce((s: number, t: any) => s + (Number(t.estimated_minutes) || 25), 0) +
    params.todayTasks.length * 25;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  const estimatedLabel = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

  return {
    completed,
    total,
    pct,
    projectCount: params.projectTasks.length,
    streak: params.streak,
    estimatedLabel,
    items: visible,
    options: [
      { id: "todo-kpis", group: params.zh ? "区块" : "Sections", label: params.zh ? "核心指标三联卡" : "KPI summary strip" },
      { id: "todo-list", group: params.zh ? "区块" : "Sections", label: params.zh ? "清单完成明细" : "Task breakdown" },
      { id: "todo-footer-bar", group: params.zh ? "区块" : "Sections", label: params.zh ? "专注估算与连击摘要" : "Focus summary bar" },
      ...visible.map((item) => ({
        id: item.id,
        group: params.zh ? "子项目" : "Items",
        label: item.title,
      })),
    ],
  };
}

export function buildFinanceModel(params: {
  records: any[];
  monthRecords: any[];
  dateWindow: ShareDateWindow;
  todayStr: string;
  budget: number;
  zh: boolean;
}): FinanceCardModel {
  const win = describeDateWindow(params.dateWindow, params.todayStr, params.zh);
  const scoped = params.records.filter((r) => {
    const d = String(r.date || "").slice(0, 10);
    return d >= win.start && d <= win.end;
  });

  const totalCny = scoped.reduce((s, r) => s + Number(r.amount_cny || 0), 0);
  const refMonthPrefix = win.end.slice(0, 7);
  const monthPool = params.monthRecords.length > 0 ? params.monthRecords : params.records;
  const monthTotal = monthPool
    .filter((r) => String(r.date || "").startsWith(refMonthPrefix))
    .reduce((s, r) => s + Number(r.amount_cny || 0), 0);
  const budgetRemaining = Math.max(0, params.budget - monthTotal);
  const budgetRemainingPct = params.budget > 0 ? Math.max(0, Math.round((budgetRemaining / params.budget) * 100)) : 0;

  const byCat = new Map<string, number>();
  scoped.forEach((r) => {
    const cat = r.category || "其他";
    byCat.set(cat, (byCat.get(cat) || 0) + Number(r.amount_cny || 0));
  });

  const categories = Array.from(byCat.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, amount], idx) => ({
      id: `fin-cat-${idx + 1}`,
      name,
      amount,
      pct: totalCny > 0 ? Math.max(1, Math.round((amount / totalCny) * 100)) : 0,
      color: CAT_COLORS[idx % CAT_COLORS.length],
      icon: CAT_ICONS[name] || "package",
    }));

  const topTx = [...scoped]
    .sort((a, b) => Number(b.amount_cny || 0) - Number(a.amount_cny || 0))
    .slice(0, 3)
    .map((r, idx) => ({
      id: `fin-tx-${r.id || idx}`,
      name: r.name || (params.zh ? "消费" : "Expense"),
      category: r.category || "其他",
      amount: Number(r.amount_cny || 0),
    }));

  return {
    rangeLabel: win.titleWord,
    rangeSpanLabel: win.spanLabel,
    totalCny,
    recordCount: scoped.length,
    budget: params.budget,
    budgetRemaining,
    budgetRemainingPct,
    categories,
    topTx,
    options: [
      { id: "fin-totals", group: params.zh ? "隐私与区块" : "Privacy & Sections", label: params.zh ? "总支出与月预算金额卡" : "Total & budget cards" },
      { id: "fin-cats", group: params.zh ? "隐私与区块" : "Privacy & Sections", label: params.zh ? "支出分类占比条" : "Category breakdown" },
      { id: "fin-records", group: params.zh ? "隐私与区块" : "Privacy & Sections", label: params.zh ? "最大单笔消费明细" : "Top expenses" },
      ...categories.map((c) => ({ id: c.id, group: params.zh ? "子项目" : "Items", label: `${c.name} (${c.pct}%)` })),
      ...topTx.map((tx) => ({ id: tx.id, group: params.zh ? "子项目" : "Items", label: tx.name })),
    ],
  };
}

export function buildCaloriesModel(params: {
  records: any[];
  dateWindow: ShareDateWindow;
  todayStr: string;
  target: number;
  zh: boolean;
}): CaloriesCardModel {
  const win = describeDateWindow(params.dateWindow, params.todayStr, params.zh);
  const scoped = params.records.filter((r) => {
    const d = String(r.date || "").slice(0, 10);
    return d >= win.start && d <= win.end;
  });

  const intake = scoped.filter((r) => r.meal_type !== "exercise").reduce((s, r) => s + Number(r.calories || 0), 0);
  const exercise = scoped.filter((r) => r.meal_type === "exercise").reduce((s, r) => s + Number(r.calories || 0), 0);
  const net = intake - exercise;
  const daysCount = Math.max(1, win.dayCount);
  const targetTotal = params.target * daysCount;
  const diffFromTarget = targetTotal - net;

  const byMeal = (type: string) =>
    scoped.filter((r) => r.meal_type === type).reduce((s, r) => s + Number(r.calories || 0), 0);
  const mealStats = [
    { id: "cal-s-1", label: params.zh ? "早餐" : "Breakfast", cal: byMeal("breakfast"), pct: intake > 0 ? Math.round((byMeal("breakfast") / intake) * 100) : 0, tint: "orange" as const },
    { id: "cal-s-2", label: params.zh ? "午餐" : "Lunch", cal: byMeal("lunch"), pct: intake > 0 ? Math.round((byMeal("lunch") / intake) * 100) : 0, tint: "green" as const },
    { id: "cal-s-3", label: params.zh ? "晚餐+加餐" : "Dinner+", cal: byMeal("dinner") + byMeal("snack"), pct: intake > 0 ? Math.round(((byMeal("dinner") + byMeal("snack")) / intake) * 100) : 0, tint: "neutral" as const },
  ];

  const mealMeta: Record<string, { icon: KubaiName; color: string }> = {
    breakfast: { icon: "coffee", color: "#EA580C" },
    lunch: { icon: "utensils", color: "#16A34A" },
    dinner: { icon: "leaf", color: "#0D9488" },
    snack: { icon: "cookie", color: "#D97706" },
    exercise: { icon: "dumbbell", color: "#4F6BF6" },
  };

  const rangeMeals = scoped
    .filter((r) => r.meal_type !== "exercise")
    .slice(0, 4)
    .map((r, idx) => {
      const m = mealMeta[r.meal_type] || mealMeta.lunch;
      return {
        id: `cal-meal-${r.id || idx}`,
        name: r.food_name || (params.zh ? "饮食记录" : "Meal"),
        cal: Number(r.calories || 0),
        type: r.meal_type,
        icon: m.icon,
        color: m.color,
      };
    });

  const endDateObj = parseISO(win.end);
  const chartDates = win.dayCount >= 3
    ? win.days
    : Array.from({ length: 5 }, (_, idx) => subDays(endDateObj, 4 - idx));

  const chartDays = chartDates.map((dateObj) => {
    const d = format(dateObj, "yyyy-MM-dd");
    const dayRecs = params.records.filter((r) => r.date === d);
    const dayNet =
      dayRecs.filter((r) => r.meal_type !== "exercise").reduce((s, r) => s + Number(r.calories || 0), 0) -
      dayRecs.filter((r) => r.meal_type === "exercise").reduce((s, r) => s + Number(r.calories || 0), 0);
    return {
      label: d === params.todayStr ? (params.zh ? "今" : "Now") : d.slice(8),
      cal: dayNet,
      isToday: d === params.todayStr,
    };
  });

  return {
    rangeLabel: win.titleWord,
    rangeSpanLabel: win.spanLabel,
    intake,
    exercise,
    net,
    target: targetTotal,
    diffFromTarget,
    mealStats,
    meals: rangeMeals,
    chartDays,
    options: [
      { id: "cal-macros", group: params.zh ? "区块" : "Sections", label: params.zh ? "三餐分布汇总卡" : "Meal breakdown KPIs" },
      { id: "cal-meals", group: params.zh ? "区块" : "Sections", label: params.zh ? "饮食明细记录" : "Meal log list" },
      { id: "cal-chart", group: params.zh ? "区块" : "Sections", label: params.zh ? "近期摄入柱状图" : "Intake trend chart" },
      { id: "cal-footer-bar", group: params.zh ? "区块" : "Sections", label: params.zh ? "运动消耗与目标摘要条" : "Exercise & target bar" },
      ...rangeMeals.map((m) => ({ id: m.id, group: params.zh ? "子项目" : "Items", label: `${m.name} (${m.cal} kcal)` })),
    ],
  };
}

type ScheduleTone = "blue" | "purple" | "green" | "orange";

interface ResolvedSchedulePalette {
  tone: ScheduleTone;
  barColor: string;
  bg: string;
  border: string;
  textColor: string;
}

const IMPORTANCE_FALLBACK_COLORS: Record<string, string> = {
  "紧急": "hsl(var(--sched-coral))",
  "重要": "hsl(var(--sched-peach))",
  "普通": "hsl(var(--sched-sky))",
  "低": "hsl(var(--sched-stone))",
};

// Light-paper editorial counterparts of V-Life's --sched-* & --cat-* palette
const SCHEDULE_TOKEN_PALETTES: Record<string, ResolvedSchedulePalette> = {
  "--sched-sky": { tone: "blue", barColor: "#3D9BE9", bg: "#EEF7FE", border: "#CAE4FA", textColor: "#145388" },
  "--sched-mint": { tone: "green", barColor: "#32B394", bg: "#EDFBF7", border: "#BCECE0", textColor: "#115E4D" },
  "--sched-sage": { tone: "green", barColor: "#40B66B", bg: "#EEFBF3", border: "#C2EED3", textColor: "#166534" },
  "--sched-lavender": { tone: "purple", barColor: "#8568DF", bg: "#F4F1FE", border: "#DCD3FB", textColor: "#4C1D95" },
  "--sched-peach": { tone: "orange", barColor: "#EC843B", bg: "#FFF5ED", border: "#FDDCC2", textColor: "#9A3412" },
  "--sched-butter": { tone: "orange", barColor: "#E0A419", bg: "#FFF9EA", border: "#F8E3A3", textColor: "#854D0E" },
  "--sched-coral": { tone: "orange", barColor: "#E55865", bg: "#FFF1F2", border: "#FECDD3", textColor: "#9F1239" },
  "--sched-stone": { tone: "purple", barColor: "#7C8494", bg: "#F4F5F8", border: "#DFE3EA", textColor: "#374151" },
  "--cat-sky": { tone: "blue", barColor: "#3D9BE9", bg: "#EEF7FE", border: "#CAE4FA", textColor: "#145388" },
  "--cat-blue": { tone: "blue", barColor: "#3B82F6", bg: "#EFF6FF", border: "#BFDBFE", textColor: "#1E40AF" },
  "--cat-teal": { tone: "green", barColor: "#14B8A6", bg: "#F0FDFA", border: "#B7EFE7", textColor: "#115E59" },
  "--cat-green": { tone: "green", barColor: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0", textColor: "#166534" },
  "--cat-purple": { tone: "purple", barColor: "#7C3AED", bg: "#F5F3FF", border: "#DDD6FE", textColor: "#5B21B6" },
  "--cat-orange": { tone: "orange", barColor: "#EA580C", bg: "#FFF7ED", border: "#FED7AA", textColor: "#9A3412" },
  "--cat-yellow": { tone: "orange", barColor: "#D97706", bg: "#FFFBEB", border: "#FDE68A", textColor: "#92400E" },
  "--cat-red": { tone: "orange", barColor: "#DC2626", bg: "#FEF2F2", border: "#FECACA", textColor: "#991B1B" },
  "--muted-foreground": { tone: "purple", barColor: "#7C8494", bg: "#F4F5F8", border: "#DFE3EA", textColor: "#374151" },
};

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function mixWithWhite(rgb: [number, number, number], weight: number): string {
  const r = rgb[0] * weight + 255 * (1 - weight);
  const g = rgb[1] * weight + 255 * (1 - weight);
  const b = rgb[2] * weight + 255 * (1 - weight);
  return rgbToHex(r, g, b);
}

function darkenForText(rgb: [number, number, number]): string {
  const r = rgb[0] * 0.48;
  const g = rgb[1] * 0.48;
  const b = rgb[2] * 0.48;
  return rgbToHex(r, g, b);
}

function inferToneFromRgb([r, g, b]: [number, number, number]): ScheduleTone {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 22) return "purple";
  if (g >= r && g >= b) return "green";
  if (r > g && r > b) return "orange";
  if (b >= r && r > g * 0.9) return "purple";
  return "blue";
}

function classifyScheduleStyle(event: {
  color?: string | null;
  importance?: string | null;
}): ResolvedSchedulePalette {
  const raw = String(
    event.color || IMPORTANCE_FALLBACK_COLORS[event.importance || "普通"] || "hsl(var(--sched-sky))",
  ).trim();

  const tokenMatch = raw.match(/var\((--[a-z-]+)\)/i);
  if (tokenMatch) {
    const hit = SCHEDULE_TOKEN_PALETTES[tokenMatch[1]];
    if (hit) return hit;
  }

  if (raw.startsWith("#")) {
    const rgb = parseHexToRgb(raw);
    if (rgb) {
      return {
        tone: inferToneFromRgb(rgb),
        barColor: rgbToHex(rgb[0], rgb[1], rgb[2]),
        bg: mixWithWhite(rgb, 0.14),
        border: mixWithWhite(rgb, 0.28),
        textColor: darkenForText(rgb),
      };
    }
  }

  const rgbMatch = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const rgb: [number, number, number] = [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
    return {
      tone: inferToneFromRgb(rgb),
      barColor: rgbToHex(rgb[0], rgb[1], rgb[2]),
      bg: mixWithWhite(rgb, 0.14),
      border: mixWithWhite(rgb, 0.28),
      textColor: darkenForText(rgb),
    };
  }

  return SCHEDULE_TOKEN_PALETTES["--sched-sky"];
}

function classifyScheduleBucket(
  event: { title?: string | null; project_task_id?: string | null; color?: string | null; importance?: string | null },
  style: ResolvedSchedulePalette,
): "focus" | "health" | "life" {
  const title = String(event.title || "");
  if (/跑|健身|运动|锻炼|冥想|瑜伽|游泳|骑行|拉伸|散步|徒步|球|体育|体检|看病|就医|睡眠|午休|gym|run|workout|yoga|swim|walk|sleep|health/i.test(title)) {
    return "health";
  }
  if (/聚餐|吃饭|聚会|买菜|采购|购物|快递|洗|打扫|家务|通勤|出行|电影|旅行|约会|理发|看牙|牙医|缴费|报销|dinner|lunch|grocery|shop|movie|travel/i.test(title)) {
    return "life";
  }
  if (
    Boolean(event.project_task_id) ||
    /论文|读|书|学|课|复习|背|考|代码|开发|编程|设计|实验|调研|项目|作业|报告|汇报|答辩|算法|模型|数学|英语|口语|写作|文档|联调|压测|复盘|研讨|组会|评审|study|code|dev|design|read|write|research|review|lab|class|exam|project/i.test(title)
  ) {
    return "focus";
  }
  if (style.tone === "green") return "health";
  if (style.tone === "blue" || style.tone === "purple") return "focus";
  return "life";
}

function clipEventDates(event: { start_time: string; end_time: string }, day: Date) {
  const eventStart = new Date(event.start_time);
  const eventEnd = new Date(event.end_time);
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const startDate = isBefore(eventStart, dayStart) ? dayStart : eventStart;
  const endDate = isBefore(dayEnd, eventEnd) ? dayEnd : eventEnd;
  const safeEndDate =
    isBefore(endDate, startDate) || isEqual(endDate, startDate)
      ? new Date(startDate.getTime() + 15 * 60_000)
      : endDate;
  return { startDate, safeEndDate };
}

export function buildScheduleModel(params: {
  events: any[];
  dateWindow: ShareDateWindow;
  todayStr: string;
  zh: boolean;
}): ScheduleCardModel {
  const win = describeDateWindow(params.dateWindow, params.todayStr, params.zh);
  const rangeStartMs = new Date(win.days[0].getFullYear(), win.days[0].getMonth(), win.days[0].getDate(), 0, 0, 0, 0).getTime();
  const rangeEndMs = new Date(
    win.days[win.days.length - 1].getFullYear(),
    win.days[win.days.length - 1].getMonth(),
    win.days[win.days.length - 1].getDate() + 1,
    0,
    0,
    0,
    0,
  ).getTime();

  const scoped = params.events
    .filter((e) => {
      const s = new Date(e.start_time).getTime();
      const end = new Date(e.end_time).getTime();
      return s < rangeEndMs && end > rangeStartMs;
    })
    .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)));

  let totalHours = 0;
  let focusHours = 0;
  let healthHours = 0;
  let lifeHours = 0;

  scoped.forEach((e) => {
    const clippedStart = Math.max(rangeStartMs, new Date(e.start_time).getTime());
    const clippedEnd = Math.min(rangeEndMs, new Date(e.end_time).getTime());
    const durH = Math.max(0, (clippedEnd - clippedStart) / 3_600_000);
    totalHours += durH;
    const style = classifyScheduleStyle(e);
    const bucket = classifyScheduleBucket(e, style);
    if (bucket === "health") healthHours += durH;
    else if (bucket === "focus") focusHours += durH;
    else lifeHours += durH;
  });

  const blocks = scoped.slice(0, 4).map((e, idx) => {
    const start = new Date(e.start_time);
    const end = new Date(e.end_time);
    const durH = Math.max(0.25, (end.getTime() - start.getTime()) / 3_600_000);
    const style = classifyScheduleStyle(e);
    const tag = style.tone === "green"
      ? (params.zh ? "健康运动" : "Health")
      : style.tone === "blue"
        ? (params.zh ? "深度专注" : "Focus")
        : style.tone === "orange"
          ? (params.zh ? "重要节点" : "Priority")
          : (params.zh ? "日常推进" : "Routine");

    return {
      id: `sch-${e.id || idx}`,
      time: format(start, "HH:mm"),
      title: String(e.title || (params.zh ? "日程安排" : "Event")),
      spanLabel: `${format(start, "HH:mm")} – ${format(end, "HH:mm")} · ${durH.toFixed(1)}h`,
      tag,
      color: style.barColor,
      tone: style.tone,
    };
  });

  const isMultiDay = win.dayCount > 1;
  let calendar: ScheduleCardModel["calendar"] = undefined;
  const calendarItemOptions: PruneOption[] = [];

  if (isMultiDay) {
    let hasAnyEvent = false;
    let earliestHour = 24;
    let latestHour = 0;
    let maxEventsInDay = 0;
    let shortEventCount = 0;
    let hasVeryShortEvents = false;

    const perDayRaw = win.days.map((day) => {
      const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const dayEvents = scoped.filter((e) => {
        const s = new Date(e.start_time);
        const end = new Date(e.end_time);
        return s < dayEnd && end > dayStart;
      });
      maxEventsInDay = Math.max(maxEventsInDay, dayEvents.length);
      dayEvents.forEach((e) => {
        const { startDate, safeEndDate } = clipEventDates(e, day);
        hasAnyEvent = true;
        const evStartMin = startDate.getHours() * 60 + startDate.getMinutes();
        const evEndMin =
          safeEndDate.getDate() !== day.getDate()
            ? 24 * 60
            : safeEndDate.getHours() * 60 + safeEndDate.getMinutes();
        const durMin = Math.max(15, evEndMin - evStartMin);
        if (durMin <= 35) hasVeryShortEvents = true;
        if (durMin <= 45) shortEventCount += 1;
        earliestHour = Math.min(earliestHour, Math.floor(evStartMin / 60));
        latestHour = Math.max(latestHour, Math.ceil(evEndMin / 60));
      });
      return { day, dayEvents };
    });

    let startHour = hasAnyEvent ? Math.max(0, Math.min(earliestHour, 22)) : 9;
    const endHour = hasAnyEvent ? Math.min(24, Math.max(latestHour, startHour + 6)) : 18;
    if (endHour - startHour < 6) {
      startHour = Math.max(0, endHour - 6);
    }
    const spanHours = endHour - startHour;
    const totalMinutes = spanHours * 60;

    // Pass 1: cluster overlaps using true event durations so back-to-back short events do not falsely split columns
    let maxOverlapCols = 1;
    type DraftScheduleEvent = {
      id?: string;
      title?: string;
      start_time: string;
      end_time: string;
      importance?: string;
      status?: string;
    };
    type LaidOutDraft = {
      event: DraftScheduleEvent;
      startDate: Date;
      safeEndDate: Date;
      isEndMidnight: boolean;
      startMin: number;
      endMin: number;
      durationMin: number;
      col: number;
      totalCols: number;
    };

    const perDayDrafts = perDayRaw.map(({ day, dayEvents }) => {
      const items = dayEvents.map((event) => {
        const { startDate, safeEndDate } = clipEventDates(event, day);
        const isEndMidnight = safeEndDate.getDate() !== day.getDate();
        const rawStartMin = startDate.getHours() * 60 + startDate.getMinutes() - startHour * 60;
        const rawEndMin =
          (isEndMidnight ? 24 * 60 : safeEndDate.getHours() * 60 + safeEndDate.getMinutes()) -
          startHour * 60;
        const startMin = Math.max(0, Math.min(totalMinutes - 15, rawStartMin));
        const endMin = Math.max(startMin + 15, Math.min(totalMinutes, rawEndMin));
        const durationMin = Math.max(15, Math.round(rawEndMin - rawStartMin));
        return { event, startDate, safeEndDate, isEndMidnight, startMin, endMin, durationMin, col: 0 };
      });

      items.sort((a, b) => a.startMin - b.startMin || b.endMin - b.startMin - (a.endMin - a.startMin));

      const laidOut: LaidOutDraft[] = [];
      let cluster: typeof items = [];
      let clusterMaxEnd = -1;

      const flush = () => {
        if (cluster.length === 0) return;
        const colEnds: number[] = [];
        for (const it of cluster) {
          let col = colEnds.findIndex((endY) => endY <= it.startMin + 1);
          if (col === -1) {
            col = colEnds.length;
            colEnds.push(it.endMin);
          } else {
            colEnds[col] = it.endMin;
          }
          it.col = col;
        }
        const totalCols = Math.max(1, colEnds.length);
        maxOverlapCols = Math.max(maxOverlapCols, totalCols);
        for (const it of cluster) {
          laidOut.push({ ...it, totalCols });
        }
        cluster = [];
        clusterMaxEnd = -1;
      };

      for (const it of items) {
        if (cluster.length === 0 || it.startMin < clusterMaxEnd - 1) {
          cluster.push(it);
          clusterMaxEnd = Math.max(clusterMaxEnd, it.endMin);
        } else {
          flush();
          cluster.push(it);
          clusterMaxEnd = it.endMin;
        }
      }
      flush();

      return { day, laidOut };
    });

    // Adaptive vertical scale & canvas width so dense multi-day schedules stay compact yet genuinely legible
    let pxPerHour = spanHours <= 10 ? 48 : spanHours <= 14 ? 44 : spanHours <= 18 ? 40 : 36;
    if (hasVeryShortEvents) {
      pxPerHour = Math.max(pxPerHour, 50);
    } else if (shortEventCount >= 2 || maxEventsInDay >= 5) {
      pxPerHour = Math.max(pxPerHour, 46);
    }
    if (maxOverlapCols >= 2) {
      pxPerHour += 4;
    }
    pxPerHour = Math.max(36, Math.min(56, pxPerHour));

    const gridHeightPx = Math.max(280, Math.round(spanHours * pxPerHour));
    const widthByDays: Record<number, number> = {
      2: 560,
      3: 640,
      4: 720,
      5: 790,
      6: 850,
      7: 900,
    };
    const baseWidth = widthByDays[Math.min(7, Math.max(2, win.dayCount))] ?? 900;
    const overlapBoost = maxOverlapCols > 1 ? Math.min(100, (maxOverlapCols - 1) * 56) : 0;
    const recommendedWidthPx = Math.min(980, baseWidth + overlapBoost);

    const tickStep = spanHours > 16 ? 2 : 1;
    const ticks: Array<{ label: string; topPct: number; topPx: number; major: boolean }> = [];
    for (let h = startHour; h <= endHour; h += tickStep) {
      ticks.push({
        label: h === 24 ? "24:00" : `${String(h).padStart(2, "0")}:00`,
        topPct: Number((((h - startHour) * 60 * 100) / totalMinutes).toFixed(2)),
        topPx: Math.round(((h - startHour) / spanHours) * gridHeightPx),
        major: (h - startHour) % 2 === 0 || tickStep > 1,
      });
    }
    if (ticks.length > 0 && ticks[ticks.length - 1].topPx < gridHeightPx) {
      ticks.push({
        label: endHour === 24 ? "24:00" : `${String(endHour).padStart(2, "0")}:00`,
        topPct: 100,
        topPx: gridHeightPx,
        major: true,
      });
    }

    const spansMultipleMonths =
      win.days.length > 1 && win.days[0].getMonth() !== win.days[win.days.length - 1].getMonth();
    const seenOptionIds = new Set<string>();

    const days = perDayDrafts.map(({ day, laidOut }, dayIdx) => {
      const dateStr = format(day, "yyyy-MM-dd");
      const positioned: ScheduleCalendarEventItem[] = laidOut.map((it) => {
        const style = classifyScheduleStyle(it.event);
        const id = `sch-${it.event.id || `${dateStr}-${it.startMin}`}`;
        const title = String(it.event.title || (params.zh ? "日程" : "Event"));
        const timeLabel = format(it.startDate, "HH:mm");
        const endLabel = it.isEndMidnight ? "24:00" : format(it.safeEndDate, "HH:mm");
        const timeRangeLabel = `${timeLabel}–${endLabel}`;
        const rawHeightPx = Math.round(((it.endMin - it.startMin) / totalMinutes) * gridHeightPx);
        const heightPx = Math.max(22, rawHeightPx);
        const rawTopPx = Math.round((it.startMin / totalMinutes) * gridHeightPx);
        const topPx = Math.min(rawTopPx, Math.max(0, gridHeightPx - heightPx));

        if (!seenOptionIds.has(id)) {
          seenOptionIds.add(id);
          calendarItemOptions.push({
            id,
            group: params.zh ? "日程事件" : "Events",
            label: `${dateStr.slice(5)} ${timeLabel} ${title}`,
          });
        }

        return {
          id,
          title,
          timeLabel,
          endLabel,
          timeRangeLabel,
          durationMin: it.durationMin,
          topPct: Number(((it.startMin * 100) / totalMinutes).toFixed(2)),
          heightPct: Number((((it.endMin - it.startMin) * 100) / totalMinutes).toFixed(2)),
          topPx,
          heightPx,
          leftPct: Number(((it.col / it.totalCols) * 100).toFixed(2)),
          widthPct: Number((100 / it.totalCols).toFixed(2)),
          overlapCols: it.totalCols,
          zOrder: 10 + it.col,
          barColor: style.barColor,
          bg: style.bg,
          border: style.border,
          textColor: style.textColor,
          done: it.event.status === "已完成",
        };
      });

      return {
        dateStr,
        weekday: format(day, "EEE", { locale: params.zh ? zhCN : undefined }),
        dayNum: format(day, "d"),
        monthPrefix: spansMultipleMonths && (dayIdx === 0 || day.getDate() === 1) ? `${day.getMonth() + 1}/` : undefined,
        isToday: dateStr === params.todayStr,
        events: positioned,
      };
    });

    calendar = {
      startHour,
      endHour,
      pxPerHour,
      gridHeightPx,
      recommendedWidthPx,
      maxOverlapCols,
      ticks,
      days,
    };
  }

  return {
    rangeLabel: win.titleWord,
    rangeSpanLabel: win.spanLabel,
    isMultiDay,
    totalEvents: scoped.length,
    totalHours: Number(totalHours.toFixed(1)),
    blocks,
    calendar,
    buckets: [
      { label: params.zh ? "深度专注" : "Deep focus", hours: Number(focusHours.toFixed(1)), tint: "blue" },
      { label: params.zh ? "运动健康" : "Health", hours: Number(healthHours.toFixed(1)), tint: "green" },
      { label: params.zh ? "事务安排" : "Routine", hours: Number(lifeHours.toFixed(1)), tint: "orange" },
    ],
    options: [
      {
        id: "sch-timeline",
        group: params.zh ? "区块" : "Sections",
        label: isMultiDay
          ? (params.zh ? "多日日历视图网格" : "Multi-day calendar grid")
          : (params.zh ? "日程时间块列表" : "Timeline blocks"),
      },
      { id: "sch-stats", group: params.zh ? "区块" : "Sections", label: params.zh ? "三类耗时统计卡" : "Time allocation KPIs" },
      ...(isMultiDay
        ? calendarItemOptions
        : blocks.map((b) => ({ id: b.id, group: params.zh ? "子项目" : "Items", label: `${b.time} ${b.title}` }))),
    ],
  };
}

export function buildWeightModel(params: {
  weights: any[];
  measurements: any[];
  targetWeight: number | null;
  dateWindow: ShareDateWindow;
  todayStr: string;
  zh: boolean;
}): WeightCardModel {
  const win = describeDateWindow(params.dateWindow, params.todayStr, params.zh);
  const sorted = [...params.weights].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const inWindow = sorted.filter((w) => {
    const d = String(w.date || "").slice(0, 10);
    return d >= win.start && d <= win.end;
  });
  const recent = inWindow.length >= 2 ? inWindow : sorted.slice(-7);
  const latestWeight = recent.length > 0
    ? Number(recent[recent.length - 1].weight)
    : sorted.length > 0
      ? Number(sorted[sorted.length - 1].weight)
      : null;
  const startWeight = recent.length > 0 ? Number(recent[0].weight) : null;
  const delta = latestWeight !== null && startWeight !== null ? Number((latestWeight - startWeight).toFixed(1)) : null;
  const overallStart = sorted.length > 0 ? Number(sorted[0].weight) : null;
  let progressPct: number | null = null;
  if (latestWeight !== null && params.targetWeight !== null && overallStart !== null && overallStart !== params.targetWeight) {
    progressPct = Math.max(0, Math.min(100, Math.round(((overallStart - latestWeight) / (overallStart - params.targetWeight)) * 100)));
  }

  const sortedMeas = [...params.measurements].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const latestWaist = sortedMeas.length > 0 && sortedMeas[sortedMeas.length - 1].waist != null
    ? Number(sortedMeas[sortedMeas.length - 1].waist)
    : null;

  return {
    rangeLabel: win.titleWord,
    latestWeight,
    targetWeight: params.targetWeight,
    delta,
    progressPct,
    points: recent.map((w) => ({ date: String(w.date), weight: Number(w.weight) })),
    latestWaist,
    recordDays: sorted.length,
    options: [
      { id: "wt-abs", group: params.zh ? "隐私与区块" : "Privacy & Sections", label: params.zh ? "当前体重与目标体重（绝对值）" : "Current & target kg" },
      { id: "wt-curve", group: params.zh ? "隐私与区块" : "Privacy & Sections", label: params.zh ? "近期体重变化曲线" : "Trend curve" },
      { id: "wt-meta", group: params.zh ? "隐私与区块" : "Privacy & Sections", label: params.zh ? "腰围与连续记录摘要条" : "Waist & streak strip" },
    ],
  };
}

export function buildProjectsModel(params: {
  projects: any[];
  tasks: any[];
  zh: boolean;
}): ProjectsCardModel {
  const project = params.projects.find((p) => p.status === "active") || params.projects[0];
  const tasks = params.tasks.filter((t) => !project || t.project_id === project.id);
  const countable = tasks.filter((t) => t.type !== "habit");
  const totalW = countable.reduce((s, t) => s + (Number(t.weight) || 1), 0);
  const doneW = countable.filter((t) => t.status === "done").reduce((s, t) => s + (Number(t.weight) || 1), 0);
  const progress = totalW > 0 ? Math.round((doneW / totalW) * 100) : (project?.progress ?? 0);

  const doneCount = countable.filter((t) => t.status === "done").length;
  const inProgressCount = countable.filter((t) => t.status === "in_progress" || t.status === "this_week").length;
  const todoCount = countable.filter((t) => t.status === "todo" || t.status === "waiting").length;
  const habitCount = tasks.filter((t) => t.type === "habit").length;

  let daysLeftLabel = params.zh ? "持续推进中" : "In progress";
  if (project?.target_date) {
    const diff = Math.ceil((new Date(project.target_date).getTime() - Date.now()) / 86_400_000);
    daysLeftLabel = diff < 0
      ? (params.zh ? `已过目标日 ${-diff} 天` : `${-diff}d past target`)
      : diff === 0
        ? (params.zh ? "今天为目标节点" : "Target today")
        : (params.zh ? `距离目标还剩 ${diff} 天` : `${diff} days left`);
  }

  const ordered = [
    ...countable.filter((t) => t.type === "milestone" && t.status === "done"),
    ...countable.filter((t) => t.status === "in_progress"),
    ...countable.filter((t) => t.status !== "done" && t.status !== "in_progress"),
    ...countable.filter((t) => t.type !== "milestone" && t.status === "done"),
  ].slice(0, 4);

  const items = ordered.map((t, idx) => ({
    id: `proj-node-${t.id || idx}`,
    title: t.title || (params.zh ? "工作项" : "Item"),
    done: t.status === "done",
    badge: `${t.type === "milestone" ? (params.zh ? "里程碑" : "Milestone") : (params.zh ? "任务" : "Task")} w=${t.weight ?? 1}`,
    tone: (t.status === "done" ? "green" : t.status === "in_progress" ? "blue" : "orange") as "green" | "blue" | "orange",
  }));

  return {
    projectName: project?.name || (params.zh ? "个人项目" : "Project"),
    progress,
    daysLeftLabel,
    doneCount,
    inProgressCount,
    todoCount,
    habitCount,
    items,
    options: [
      { id: "proj-summary", group: params.zh ? "区块" : "Sections", label: params.zh ? "项目进度与状态分布条" : "Progress & status bar" },
      { id: "proj-nodes", group: params.zh ? "区块" : "Sections", label: params.zh ? "关键节点与任务列表" : "Key deliverables list" },
      { id: "proj-habit", group: params.zh ? "区块" : "Sections", label: params.zh ? "项目习惯与状态条" : "Habits & delivery strip" },
      ...items.map((item) => ({ id: item.id, group: params.zh ? "子项目" : "Items", label: item.title })),
    ],
  };
}

export function buildSubsModel(params: {
  subscriptions: any[];
  todayStr: string;
  zh: boolean;
}): SubsCardModel {
  const active = params.subscriptions.filter((s) => s.status !== "ended");
  const rateMap: Record<string, number> = { CNY: 1, USD: 7.2, JPY: 0.048 };
  let monthlyCny = 0;
  let minDays: number | null = null;

  active.forEach((s) => {
    const rate = rateMap[s.currency] ?? 1;
    const amt = Number(s.amount || 0) * rate;
    const months = s.billing_unit === "month" ? Math.max(1, Number(s.billing_interval || 1)) : Math.max(1, Number(s.billing_interval || 30)) / 30;
    monthlyCny += amt / months;
    if (s.next_date) {
      const diff = Math.ceil((new Date(s.next_date).getTime() - new Date(params.todayStr).getTime()) / 86_400_000);
      if (diff >= 0 && (minDays === null || diff < minDays)) minDays = diff;
    }
  });

  const subIcons: Record<string, { icon: KubaiName; tone: "blue" | "green" | "purple" | "orange" }> = {
    "AI": { icon: "bot", tone: "blue" },
    "云服务": { icon: "cloud", tone: "blue" },
    "影音": { icon: "music", tone: "green" },
    "效率": { icon: "notebook", tone: "purple" },
  };

  const items = active.slice(0, 4).map((s, idx) => {
    const meta = subIcons[s.category] || { icon: "package" as KubaiName, tone: (["blue", "purple", "green", "orange"] as const)[idx % 4] };
    const sym = s.currency === "USD" ? "$" : "¥";
    const cycle = s.billing_unit === "month" && s.billing_interval === 12
      ? (params.zh ? "年付" : "yr")
      : s.billing_unit === "month" && s.billing_interval === 1
        ? (params.zh ? "月" : "mo")
        : `${s.billing_interval}${s.billing_unit === "month" ? (params.zh ? "月" : "mo") : "d"}`;
    const dueDays = s.next_date
      ? Math.max(0, Math.ceil((new Date(s.next_date).getTime() - new Date(params.todayStr).getTime()) / 86_400_000))
      : null;

    return {
      id: `sub-${s.id || idx}`,
      name: s.name || "Subscription",
      category: s.category || (params.zh ? "工具" : "Tool"),
      cycleLabel: dueDays !== null ? (params.zh ? `${dueDays} 天后续费` : `In ${dueDays}d`) : (params.zh ? "订阅中" : "Active"),
      amountLabel: `${sym}${Number(s.amount || 0)}/${cycle}`,
      icon: meta.icon,
      tone: meta.tone,
    };
  });

  return {
    activeCount: active.length,
    monthlyCny: Math.round(monthlyCny),
    annualCny: Math.round(monthlyCny * 12),
    nextDueDays: minDays,
    items,
    options: [
      { id: "sub-total-bar", group: params.zh ? "隐私与区块" : "Privacy & Sections", label: params.zh ? "最近续费与年化总计条" : "Renewal & annual total bar" },
      ...items.map((item) => ({ id: item.id, group: params.zh ? "子项目" : "Items", label: `${item.name} (${item.amountLabel})` })),
    ],
  };
}

export function buildThoughtsModel(params: {
  thoughts: any[] | undefined;
  noteCount: number | null;
  selectedThoughtId?: string | null;
  zh: boolean;
}): ThoughtsCardModel {
  const sorted = [...(params.thoughts ?? [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const featured =
    (params.selectedThoughtId ? sorted.find((th) => String(th.id) === params.selectedThoughtId) : null) ?? sorted[0];
  const rawBody = String(featured?.content ?? "");
  const cleanBody = Array.from(rawBody.replace(/[#>*_`]/g, "").replace(/\s+/g, " ").trim()).slice(0, 180).join("");
  const firstTag = Array.isArray(featured?.tags) && featured.tags.length > 0 ? `#${featured.tags[0]}` : (params.zh ? "#随想" : "#Thought");
  const dateLabel = featured?.created_at ? String(featured.created_at).slice(0, 10).replace(/-/g, "/") : "";

  const allThoughts = sorted.slice(0, 30).map((th, idx) => {
    const id = String(th.id ?? `th-${idx}`);
    const body = String(th.content || "").replace(/[#>*_`]/g, "").replace(/\s+/g, " ").trim();
    const title = String(th.title || "").trim() || body.slice(0, 18) || (params.zh ? "无标题随想" : "Untitled");
    const snippet = body.slice(0, 36);
    const date = th.created_at ? String(th.created_at).slice(5, 10) : "";
    return { id, title, snippet, date };
  });

  return {
    selectedId: featured ? String(featured.id ?? "") : null,
    thoughtCount: params.thoughts?.length ?? null,
    noteCount: params.noteCount,
    featuredTitle: featured?.title || (params.zh ? "随想摘录" : "Thought"),
    featuredBody: cleanBody,
    featuredTag: firstTag,
    featuredDate: dateLabel,
    allThoughts,
    options: [
      { id: "th-totals", group: params.zh ? "区块" : "Sections", label: params.zh ? "学习笔记与随想总数" : "Total notes & thoughts" },
      { id: "th-quote", group: params.zh ? "区块" : "Sections", label: params.zh ? "精选随想摘录卡" : "Featured thought quote" },
      ...(cleanBody ? [{ id: "th-meta", group: params.zh ? "子项目" : "Items", label: params.zh ? "记录时间与话题标签" : "Date & tag footer" }] : []),
      { id: "th-hero", group: params.zh ? "区块" : "Sections", label: params.zh ? "本卡摘录统计" : "Card excerpt statistics" },
    ],
  };
}
