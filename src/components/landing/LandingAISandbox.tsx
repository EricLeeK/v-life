import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { CalendarDays, Carrot, CheckSquare, Sparkles, Undo2, Wallet, X } from "lucide-react";
import { useLang } from "@/contexts/LanguageContext";
import { Checkbox } from "@/components/ui/checkbox";
import { TaskTimeEstimate } from "@/components/today/TaskTimeEstimate";
import { ShockwaveHaloOverlay } from "@/components/ShockwaveHaloOverlay";
import { ThinkingMatrix } from "@/components/CirrusChatThread";
import { KineticSendButton } from "@/components/ui/kinetic-send-button";
import {
  HALO_OPEN_DELAY_MS,
  PILL_CLOSE_MS,
  PILL_DIP_MS,
  PILL_EDGE_MS,
  PILL_SPRING_MS,
  pillSpringProgress,
  type HaloOrigin,
} from "@/lib/shockwaveHalo";
import { prefersReducedMotionNow } from "@/lib/continuity";
import "@/styles/week-agenda.css";

interface SandboxPreset {
  id: string;
  chipZh: string;
  chipEn: string;
  inputZh: string;
  inputEn: string;
  receiptZh: string;
  receiptEn: string;
  scheduleAdd?: { time: string; titleZh: string; titleEn: string; tagZh: string; tagEn: string; accent: string };
  todoAdd?: { id: string; titleZh: string; titleEn: string; estMin: number };
  financeAdd?: { raw: string; cny: number; kcal: number };
  pantryAdd?: { nameZh: string; nameEn: string; statusZh: string; statusEn: string };
}

interface CustomTodoItem {
  id: string;
  title: string;
  estMin: number;
}

const PRESETS: SandboxPreset[] = [
  {
    id: "sync",
    chipZh: "排日程 + 进今日待办",
    chipEn: "Schedule + Today's Todo",
    inputZh: "明天 14:00 导师组会，顺便把论文实验章节放进今日待办（预计 90m）",
    inputEn: "Advisor sync tomorrow 14:00, and add methodology draft to Today's Todo (est. 90m)",
    receiptZh: "已写入「日程计划」14:00–15:00，并加入「今日待办」（预计 90m）",
    receiptEn: "Added 14:00–15:00 to Schedule and queued in Today's Todo (90m)",
    scheduleAdd: {
      time: "14:00 – 15:00",
      titleZh: "导师组会与实验讨论",
      titleEn: "Advisor sync & lab discussion",
      tagZh: "学习",
      tagEn: "Study",
      accent: "--sched-lavender",
    },
    todoAdd: {
      id: "todo-sync",
      titleZh: "撰写论文实验章节",
      titleEn: "Draft methodology section",
      estMin: 90,
    },
  },
  {
    id: "jpy",
    chipZh: "餐饮记账 + AI 估热量",
    chipEn: "FX Meal + Auto kcal",
    inputZh: "中午吃了豚骨拉面、煎饺加冰美式，一共 1750 JPY",
    inputEn: "Had tonkotsu ramen, gyoza, and an iced latte for lunch, 1750 JPY",
    receiptZh: "实时汇率折算 ¥84 记入「餐饮」，并自动估算整餐热量 860 kcal",
    receiptEn: "Converted 1750 JPY → ¥84 in Finance, and auto-estimated 860 kcal",
    financeAdd: {
      raw: "1,750 JPY → ¥84",
      cny: 84,
      kcal: 860,
    },
  },
  {
    id: "pantry",
    chipZh: "食材到期预警",
    chipEn: "Pantry Expiry Alert",
    inputZh: "鲜牛奶 2 天后到期，放进食材管理提醒",
    inputEn: "Fresh milk expires in 2 days — add to Pantry alerts",
    receiptZh: "已加入「食材管理」，首页「需要留意」将在到期前自动置顶提醒",
    receiptEn: "Logged in Pantry; surfaced in Dashboard 'Needs attention' before expiry",
    pantryAdd: {
      nameZh: "明治鲜牛奶 950ml",
      nameEn: "Fresh Milk 950ml",
      statusZh: "2 天后到期",
      statusEn: "Expires in 2d",
    },
  },
];

function formatMinutes(totalMin: number): string {
  if (totalMin <= 0) return "0m";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function LandingAISandbox() {
  const { lang, t } = useLang();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(PRESETS[0].inputZh);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(PRESETS[0].id);
  const [busy, setBusy] = useState(false);
  const [sendPulse, setSendPulse] = useState(0);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [customTodos, setCustomTodos] = useState<CustomTodoItem[]>([]);
  const [completedTodos, setCompletedTodos] = useState<Record<string, boolean>>({
    "todo-subs": true,
  });
  const [lastReceipt, setLastReceipt] = useState<{ id: string; zh: string; en: string; isCustom?: boolean } | null>(null);
  const [pulseTarget, setPulseTarget] = useState<{ id: string; seq: number } | null>(null);
  const [aiMode, setAiMode] = useState<"direct" | "confirm">("direct");
  const [pendingAction, setPendingAction] = useState<{
    id: string;
    receiptZh: string;
    receiptEn: string;
    customTodo?: CustomTodoItem;
  } | null>(null);

  const [haloTrigger, setHaloTrigger] = useState(0);
  const [haloOrigin, setHaloOrigin] = useState<HaloOrigin>({ kind: "bottom" });

  const shellRef = useRef<HTMLDivElement>(null);
  const edgeRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const haloTimerRef = useRef<number>(0);
  const busyTimerRef = useRef<number>(0);
  const pulseTimerRef = useRef<number>(0);
  const springRafRef = useRef<number>(0);
  const userEditedRef = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  const aiModeRef = useRef(aiMode);
  aiModeRef.current = aiMode;

  useEffect(() => {
    if (!userEditedRef.current) {
      setDraft(lang === "zh" ? PRESETS[0].inputZh : PRESETS[0].inputEn);
    }
  }, [lang]);

  useEffect(() => {
    return () => {
      window.clearTimeout(haloTimerRef.current);
      window.clearTimeout(busyTimerRef.current);
      window.clearTimeout(pulseTimerRef.current);
      window.cancelAnimationFrame(springRafRef.current);
    };
  }, []);

  const triggerEditPulse = useCallback((targetId: string) => {
    window.clearTimeout(pulseTimerRef.current);
    setPulseTarget((prev) => ({ id: targetId, seq: (prev?.seq ?? 0) + 1 }));
    pulseTimerRef.current = window.setTimeout(() => {
      setPulseTarget(null);
    }, 1250);
  }, []);

  const clearShellInlineStyles = useCallback(() => {
    const shell = shellRef.current;
    const edge = edgeRef.current;
    const content = contentRef.current;
    if (shell) {
      shell.style.transform = "";
      shell.style.width = "";
      shell.style.height = "";
      shell.style.minHeight = "";
      shell.style.borderRadius = "";
      shell.style.overflow = "";
    }
    if (content) content.style.opacity = "";
    if (edge) edge.style.opacity = "0";
  }, []);

  const fireHaloFromElement = useCallback((el: HTMLElement | null, delayMs = 0) => {
    window.clearTimeout(haloTimerRef.current);
    // Measure synchronously before state transitions can unmount triggerEl (e.g. .ai-pill-rest -> .ai-card-open)
    const target = el ?? shellRef.current;
    const rect = target?.getBoundingClientRect();
    const nextOrigin: HaloOrigin =
      rect && (rect.width > 0 || rect.height > 0)
        ? {
            kind: "point",
            x: rect.left + rect.width * 0.5,
            y: rect.top + rect.height * 0.5,
          }
        : { kind: "bottom" };

    const run = () => {
      setHaloOrigin(nextOrigin);
      setHaloTrigger((n) => n + 1);
    };
    if (delayMs > 0 && !prefersReducedMotionNow()) {
      haloTimerRef.current = window.setTimeout(run, delayMs);
    } else {
      run();
    }
  }, []);

  // Spring pill opening choreography: 90ms dip to 97%, 580ms spring expand, 900ms rotating conic silver edge
  const openPillWithSpring = useCallback(
    (triggerEl: HTMLElement | null) => {
      if (openRef.current) {
        inputRef.current?.focus({ preventScroll: true });
        fireHaloFromElement(triggerEl ?? shellRef.current, 0);
        return;
      }

      window.cancelAnimationFrame(springRafRef.current);
      fireHaloFromElement(triggerEl ?? shellRef.current, HALO_OPEN_DELAY_MS);

      const shell = shellRef.current;
      const fromW = shell?.offsetWidth || Math.min(332, window.innerWidth - 32);
      const fromH = shell?.offsetHeight || 44;
      const toW = Math.min(460, window.innerWidth - 24);
      const toH = 121;

      setOpen(true);

      if (prefersReducedMotionNow() || !shell) {
        window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
        return;
      }

      const start = performance.now();
      const totalMs = PILL_DIP_MS + Math.max(PILL_SPRING_MS, PILL_EDGE_MS);
      shell.style.overflow = "hidden";
      shell.style.minHeight = "0px";

      const step = (now: number) => {
        const elapsed = now - start;
        const edge = edgeRef.current;
        const content = contentRef.current;

        if (elapsed < PILL_DIP_MS) {
          const p = elapsed / PILL_DIP_MS;
          const scale = 1 - 0.03 * Math.sin((p * Math.PI) / 2);
          shell.style.width = `${fromW}px`;
          shell.style.height = `${fromH}px`;
          shell.style.borderRadius = "22px";
          shell.style.transform = `scale(${scale.toFixed(4)})`;
          if (content) content.style.opacity = "0";
        } else {
          const sp = Math.min(1, (elapsed - PILL_DIP_MS) / PILL_SPRING_MS);
          const progress = pillSpringProgress(sp);
          const curW = Math.max(fromW * 0.92, fromW + (toW - fromW) * progress);
          const curH = Math.max(fromH, fromH + (toH - fromH) * progress);
          const curR = Math.max(14, 22 - 6 * Math.min(1.15, progress));
          shell.style.transform = "";
          shell.style.width = `${curW.toFixed(1)}px`;
          shell.style.height = `${curH.toFixed(1)}px`;
          shell.style.borderRadius = `${curR.toFixed(1)}px`;

          if (content) {
            const fade = sp < 0.25 ? 0 : Math.min(1, (sp - 0.25) / 0.45);
            content.style.opacity = fade.toFixed(3);
          }
        }

        if (edge) {
          const ep = Math.min(1, elapsed / PILL_EDGE_MS);
          const eased = 1 - (1 - ep) ** 3;
          const angle = -60 + 360 * eased;
          const edgeOpacity = Math.sin(Math.PI * ep) * 0.82;
          edge.style.setProperty("--edge-angle", `${angle.toFixed(1)}deg`);
          edge.style.opacity = edgeOpacity.toFixed(3);
        }

        if (elapsed < totalMs) {
          springRafRef.current = window.requestAnimationFrame(step);
        } else {
          clearShellInlineStyles();
          inputRef.current?.focus({ preventScroll: true });
        }
      };

      springRafRef.current = window.requestAnimationFrame(step);
    },
    [clearShellInlineStyles, fireHaloFromElement],
  );

  // Smooth 320ms collapse back to resting pill
  const closePillSmoothly = useCallback(() => {
    if (!openRef.current) return;
    window.cancelAnimationFrame(springRafRef.current);

    const shell = shellRef.current;
    if (prefersReducedMotionNow() || !shell) {
      clearShellInlineStyles();
      setOpen(false);
      return;
    }

    const fromW = shell.offsetWidth || Math.min(460, window.innerWidth - 24);
    const fromH = shell.offsetHeight || 121;
    const toW = Math.min(332, window.innerWidth - 32);
    const toH = 44;
    const start = performance.now();
    shell.style.overflow = "hidden";
    shell.style.minHeight = "0px";
    shell.style.transform = "";

    const stepClose = (now: number) => {
      const p = Math.min(1, (now - start) / PILL_CLOSE_MS);
      const eased = easeInOutQuad(p);
      const curW = fromW + (toW - fromW) * eased;
      const curH = fromH + (toH - fromH) * eased;
      const curR = 16 + 6 * eased;
      shell.style.width = `${curW.toFixed(1)}px`;
      shell.style.height = `${curH.toFixed(1)}px`;
      shell.style.borderRadius = `${curR.toFixed(1)}px`;

      const content = contentRef.current;
      if (content) {
        content.style.opacity = Math.max(0, 1 - p * 2.2).toFixed(3);
      }

      if (p < 1) {
        springRafRef.current = window.requestAnimationFrame(stepClose);
      } else {
        setOpen(false);
        window.requestAnimationFrame(() => clearShellInlineStyles());
      }
    };

    springRafRef.current = window.requestAnimationFrame(stepClose);
  }, [clearShellInlineStyles]);

  // Global Cmd/Ctrl + J shortcut on /welcome to wake the pill
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        if (openRef.current) {
          closePillSmoothly();
        } else {
          const rect = shellRef.current?.getBoundingClientRect();
          if (rect && (rect.top < 64 || rect.bottom > window.innerHeight)) {
            shellRef.current?.scrollIntoView({ behavior: prefersReducedMotionNow() ? "auto" : "smooth", block: "center" });
          }
          openPillWithSpring(shellRef.current);
        }
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [closePillSmoothly, openPillWithSpring]);

  const executeAction = (
    action: { id: string; receiptZh: string; receiptEn: string; customTodo?: CustomTodoItem },
    triggerEl: HTMLElement | null,
  ) => {
    const wasOpen = openRef.current;
    if (!wasOpen) openPillWithSpring(triggerEl);
    else fireHaloFromElement(triggerEl ?? shellRef.current, 0);

    window.clearTimeout(busyTimerRef.current);
    setBusy(true);
    setPendingAction(null);
    setLastReceipt(null);

    // Give ThinkingMatrix (1450ms cycle) a complete visual cycle before finishing send & showing result
    const thinkingDurationMs = prefersReducedMotionNow() ? 260 : 1600;

    busyTimerRef.current = window.setTimeout(() => {
      setBusy(false);
      if (aiModeRef.current === "confirm") {
        setPendingAction(action);
      } else {
        if (action.customTodo) {
          setCustomTodos((prev) => [...prev, action.customTodo!]);
        } else {
          setAppliedIds((prev) => (prev.includes(action.id) ? prev : [...prev, action.id]));
        }
        setLastReceipt({
          id: action.id,
          zh: action.receiptZh,
          en: action.receiptEn,
          isCustom: Boolean(action.customTodo),
        });
        triggerEditPulse(action.id);
      }
    }, thinkingDurationMs);
  };

  // Preset click only fills the input & opens the pill — user clicks Send themselves
  const selectPreset = (preset: SandboxPreset, triggerEl: HTMLElement | null) => {
    userEditedRef.current = false;
    setSelectedPresetId(preset.id);
    setDraft(t(preset.inputZh, preset.inputEn));
    if (!openRef.current) {
      openPillWithSpring(triggerEl);
    } else {
      inputRef.current?.focus({ preventScroll: true });
    }
  };

  const handleManualSubmit = () => {
    const text = draft.trim();
    if (!text || busy) return;
    const lower = text.toLowerCase();

    // Clear draft on send so KineticSendButton plays its full loading -> done checkmark animation
    setDraft("");
    setSelectedPresetId(null);
    userEditedRef.current = true;

    if (/拉面|煎饺|美式|ramen|gyoza|latte|jpy|日元|热量|kcal|消费|支出|午餐|中午|晚餐/.test(lower)) {
      executeAction(
        { id: PRESETS[1].id, receiptZh: PRESETS[1].receiptZh, receiptEn: PRESETS[1].receiptEn },
        shellRef.current,
      );
      return;
    }
    if (/牛奶|milk|到期|过期|食材|pantry|冰箱|保质期/.test(lower)) {
      executeAction(
        { id: PRESETS[2].id, receiptZh: PRESETS[2].receiptZh, receiptEn: PRESETS[2].receiptEn },
        shellRef.current,
      );
      return;
    }
    if (/导师|组会|论文|实验章节|advisor|methodology/.test(lower)) {
      executeAction(
        { id: PRESETS[0].id, receiptZh: PRESETS[0].receiptZh, receiptEn: PRESETS[0].receiptEn },
        shellRef.current,
      );
      return;
    }

    // Custom user input: keep their exact text and insert a real preview todo item
    const customId = `custom-${Date.now()}`;
    const shortTitle = text.length > 26 ? `${text.slice(0, 26)}…` : text;
    executeAction(
      {
        id: customId,
        receiptZh: `已解析并加入「今日待办」：${shortTitle}（预计 25m）`,
        receiptEn: `Added to Today's Todo: ${shortTitle} (est. 25m)`,
        customTodo: { id: customId, title: shortTitle, estMin: 25 },
      },
      shellRef.current,
    );
  };

  const confirmPending = () => {
    if (!pendingAction) return;
    if (pendingAction.customTodo) {
      setCustomTodos((prev) => [...prev, pendingAction.customTodo!]);
    } else {
      setAppliedIds((prev) => (prev.includes(pendingAction.id) ? prev : [...prev, pendingAction.id]));
    }
    setLastReceipt({
      id: pendingAction.id,
      zh: pendingAction.receiptZh,
      en: pendingAction.receiptEn,
      isCustom: Boolean(pendingAction.customTodo),
    });
    triggerEditPulse(pendingAction.id);
    setPendingAction(null);
  };

  const undoReceipt = (receipt: { id: string; isCustom?: boolean }) => {
    if (receipt.isCustom) {
      setCustomTodos((prev) => prev.filter((item) => item.id !== receipt.id));
    } else {
      setAppliedIds((prev) => prev.filter((item) => item !== receipt.id));
    }
    setLastReceipt(null);
  };

  const toggleTodoDone = (todoId: string) => {
    setCompletedTodos((prev) => ({ ...prev, [todoId]: !prev[todoId] }));
  };

  const hasSync = appliedIds.includes("sync");
  const hasJpy = appliedIds.includes("jpy");
  const hasPantry = appliedIds.includes("pantry");

  const scheduleRows = [
    {
      id: "sched-morning",
      time: "09:00 – 10:00",
      titleZh: "晨间规划与本周复盘",
      titleEn: "Morning planning & weekly review",
      tagZh: "习惯",
      tagEn: "Routine",
      accent: "--sched-sky",
      fresh: false,
    },
    ...(hasSync && PRESETS[0].scheduleAdd ? [{ id: "sched-sync", ...PRESETS[0].scheduleAdd, fresh: true }] : []),
    {
      id: "sched-fitness",
      time: "17:30 – 18:30",
      titleZh: "核心与有氧训练",
      titleEn: "Core & cardio session",
      tagZh: "运动",
      tagEn: "Fitness",
      accent: "--sched-peach",
      fresh: false,
    },
  ];

  const todoRows = [
    {
      id: "todo-subs",
      titleZh: "核对多币种订阅账单",
      titleEn: "Review multi-currency subscriptions",
      estMin: 15,
      fresh: false,
    },
    ...(hasSync && PRESETS[0].todoAdd ? [{ ...PRESETS[0].todoAdd, fresh: true }] : []),
    ...customTodos.map((item) => ({
      id: item.id,
      titleZh: item.title,
      titleEn: item.title,
      estMin: item.estMin,
      fresh: true,
    })),
    {
      id: "todo-katex",
      titleZh: "整理随机过程课堂公式笔记",
      titleEn: "Organize stochastic process KaTeX notes",
      estMin: 45,
      fresh: false,
    },
  ];

  const remainingEstMin = todoRows.reduce(
    (sum, item) => sum + (completedTodos[item.id] ? 0 : item.estMin),
    0,
  );
  const spendingToday = 38 + (hasJpy ? 84 : 0);
  const caloriesRemaining = 1380 - (hasJpy ? 860 : 0);

  return (
    <div className="relative w-full">
      <ShockwaveHaloOverlay
        triggerId={haloTrigger}
        origin={haloOrigin}
        palette="aurora"
        mode="sweep"
        className="fixed inset-0 z-[40] h-full w-full pointer-events-none"
      />

      {/* Live Preview Workspace Slices responding to AI operations (fixed height on desktop to prevent layout jump) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 5 cols: Real WeekAgenda-style Schedule card */}
        <div className="lg:col-span-5 lg:h-[296px] card-premium overflow-hidden flex flex-col justify-between">
          <div className="min-h-0 flex-1 flex flex-col">
            <div className="min-h-11 shrink-0 flex items-center justify-between gap-3 px-4 border-b border-border">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-semibold text-foreground">
                  {t("日程计划 · 4 日视图", "Schedule · 4-Day View")}
                </span>
              </div>
              <span className="font-mono-data text-[11px] text-muted-foreground">webcal:// 5m</span>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {scheduleRows.map((item) => {
                const isPulsing = item.id === "sched-sync" && pulseTarget?.id === "sync";
                return (
                  <div
                    key={isPulsing ? `${item.id}-${pulseTarget.seq}` : item.id}
                    className={`agenda-event ${isPulsing ? "welcome-ai-pulse" : ""}`}
                    style={{ "--agenda-color": `hsl(var(${item.accent}))` } as CSSProperties}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="agenda-event-time">{item.time}</span>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        {t(item.tagZh, item.tagEn)}
                      </span>
                    </div>
                    <span className="agenda-event-title text-foreground">
                      {t(item.titleZh, item.titleEn)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="shrink-0 px-4 py-3 border-t border-border/60 flex items-center justify-between text-[12px] text-muted-foreground">
            <span>{t("重叠事件自动阶梯排布", "Stair-stepped overlap layout")}</span>
            <span className="font-mono-data">{scheduleRows.length} {t("项", "events")}</span>
          </div>
        </div>

        {/* Right 7 cols: Today's Todo + Multi-Currency Finance & Pantry Alerts */}
        <div className="lg:col-span-7 lg:h-[296px] card-premium grid grid-cols-1 sm:grid-cols-[1.15fr_1px_0.85fr] overflow-hidden">
          <div className="min-h-0 flex flex-col justify-between">
            <div className="min-h-0 flex-1 flex flex-col">
              <div className="min-h-11 shrink-0 flex items-center justify-between gap-3 px-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-semibold text-foreground">
                    {t("今日待办", "Today's Todo")}
                  </span>
                </div>
                <span className="font-mono-data text-[11px] text-muted-foreground">
                  {t("剩余预计", "Est. left")} {formatMinutes(remainingEstMin)}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {todoRows.map((todo) => {
                  const done = Boolean(completedTodos[todo.id]);
                  const checkboxId = `landing-todo-${todo.id}`;
                  const isPulsing =
                    (todo.id === "todo-sync" && pulseTarget?.id === "sync") ||
                    (pulseTarget?.id === todo.id);
                  return (
                    <div
                      key={isPulsing ? `${todo.id}-${pulseTarget?.seq}` : todo.id}
                      className={`flex items-center gap-3 rounded-xl border border-border px-3 py-2 transition-[opacity,background-color] duration-sm ease-out ${
                        done
                          ? "opacity-60 bg-muted/40"
                          : todo.fresh
                            ? "bg-cat-blue-bg/45"
                            : "bg-card hover:bg-muted/30"
                      } ${isPulsing ? "welcome-ai-pulse" : ""}`}
                    >
                      <Checkbox
                        id={checkboxId}
                        checked={done}
                        onCheckedChange={() => toggleTodoDone(todo.id)}
                        aria-label={t(todo.titleZh, todo.titleEn)}
                        className="accent-[hsl(var(--cat-orange))]"
                      />
                      <label htmlFor={checkboxId} className="min-w-0 flex-1 cursor-pointer">
                        <span
                          className={`block text-sm font-medium truncate transition-colors ${
                            done ? "line-through text-muted-foreground" : "text-foreground"
                          }`}
                        >
                          {t(todo.titleZh, todo.titleEn)}
                        </span>
                      </label>
                      <TaskTimeEstimate minutes={todo.estMin} />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pantry / Attention row */}
            <div
              key={pulseTarget?.id === "pantry" ? `pantry-${pulseTarget.seq}` : "pantry"}
              className={`shrink-0 px-4 py-3 border-t border-border/60 flex items-center justify-between gap-2 text-[12px] rounded-b-xl ${
                pulseTarget?.id === "pantry" ? "welcome-ai-pulse" : ""
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Carrot className="h-3.5 w-3.5 text-cat-orange shrink-0" />
                <span className="truncate text-foreground">
                  {hasPantry
                    ? t("明治鲜牛奶 950ml", "Fresh Milk 950ml")
                    : t("食材与订阅到期自动置顶", "Pantry & subscription alerts")}
                </span>
              </div>
              <span className={`shrink-0 font-medium ${hasPantry ? "text-cat-orange" : "text-muted-foreground"}`}>
                {hasPantry ? t("2 天后到期", "Expires in 2d") : t("无紧急项", "All clear")}
              </span>
            </div>
          </div>

          <div className="h-px sm:h-auto sm:w-px bg-border" aria-hidden="true" />

          <div className="p-4 flex flex-col justify-between gap-3">
            <div
              key={pulseTarget?.id === "jpy" ? `spend-${pulseTarget.seq}` : "spend"}
              className={`life-metric rounded-xl p-2 -m-2 ${
                pulseTarget?.id === "jpy" ? "welcome-ai-pulse" : ""
              }`}
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
                <span>{t("今日支出（含外币折算）", "Today's Spend (FX)")}</span>
                <Wallet className="h-3.5 w-3.5 text-cat-orange" />
              </div>
              <div className="mt-1 type-metric-compact font-mono-data tracking-tight text-foreground tabular-nums">
                ¥{spendingToday}
              </div>
              <div className="text-caption text-muted-foreground mt-1">
                {hasJpy ? "1,750 JPY × 0.048 = ¥84" : t("支持 CNY / USD / JPY 实时汇率", "Live CNY / USD / JPY rates")}
              </div>
            </div>

            <div
              key={pulseTarget?.id === "jpy" ? `kcal-${pulseTarget.seq}` : "kcal"}
              className={`pt-3 border-t border-border rounded-xl px-2 pb-2 -mx-2 -mb-2 ${
                pulseTarget?.id === "jpy" ? "welcome-ai-pulse" : ""
              }`}
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
                <span>{t("剩余热量 · 16+8 进食窗", "kcal Left · 16+8 Window")}</span>
              </div>
              <div className="mt-1 type-metric-compact font-mono-data tracking-tight text-foreground tabular-nums">
                {caloriesRemaining} <span className="text-xs font-normal text-muted-foreground">kcal</span>
              </div>
              <div className="text-caption text-cat-green mt-1">
                {hasJpy ? t("AI 自动估算本餐 860 kcal", "AI estimated 860 kcal meal") : t("12:00–20:00 进食窗口中", "12:00–20:00 eating window")}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Springing Metal-Edge AI Pill + Preset Chips + Receipt */}
      <div className="mt-6 flex flex-col items-center gap-3">
        {/* Preset Prompt Chips (fill input only; user sends manually) */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {PRESETS.map((preset) => {
            const applied = appliedIds.includes(preset.id);
            const selected = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={(e) => selectPreset(preset, e.currentTarget)}
                aria-pressed={selected}
                className={`ai-tip-chip inline-flex items-center gap-1.5 min-h-9 cursor-pointer ${
                  selected || applied ? "ring-1 ring-[hsl(var(--cat-blue)/0.55)]" : ""
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-cat-blue shrink-0" />
                <span>{t(preset.chipZh, preset.chipEn)}</span>
              </button>
            );
          })}
        </div>

        {/* Fixed-height bottom-anchored slot (132px >= 121px open card) so opening/closing causes 0px hero layout shift */}
        <div className="relative flex items-end justify-center w-full h-[132px]">
          <div ref={shellRef} className="ai-pill-shell" data-open={open ? "true" : "false"}>
            <div ref={edgeRef} className="ai-metal-edge" aria-hidden="true" />

            {!open ? (
              <button
                type="button"
                onClick={(e) => openPillWithSpring(e.currentTarget)}
                className="ai-pill-rest"
                aria-label={t("点击展开 AI 快速记并触发极光冲击波", "Click to spring open AI input and trigger Aurora shockwave")}
              >
                <Sparkles className="h-4 w-4 shrink-0 text-cat-blue" />
                <span className="truncate text-foreground">{t("唤醒 AI 快速记 · 极光透镜", "Wake AI Capture · Halo Lens")}</span>
                <kbd className="ml-auto font-mono text-[12px] text-muted-foreground">⌘J</kbd>
              </button>
            ) : (
              <div ref={contentRef} className="ai-card-open">
                <div className="ai-card-input-wrap">
                  <textarea
                    ref={inputRef}
                    rows={2}
                    value={draft}
                    onChange={(e) => {
                      userEditedRef.current = true;
                      setDraft(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                        e.preventDefault();
                        handleManualSubmit();
                      }
                      if (e.key === "Escape") {
                        e.preventDefault();
                        closePillSmoothly();
                      }
                    }}
                    placeholder={t("一句话记下日程、待办、外币支出或热量…", "Log schedule, tasks, FX spend, or calories in one line…")}
                    aria-label={t("AI 快速记输入框", "AI quick capture input")}
                    className="ai-card-textarea text-base sm:text-[15px]"
                  />
                </div>
                <div className="ai-card-divider" />
                <div className="ai-card-toolbar">
                  <button
                    type="button"
                    onClick={() => setAiMode((m) => (m === "direct" ? "confirm" : "direct"))}
                    className="ai-card-mode-chip cursor-pointer hover:text-foreground transition-colors"
                    title={t("切换确认模式与直接模式", "Toggle Confirm vs Direct mode")}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-cat-blue" />
                    <span>{aiMode === "direct" ? t("直接模式", "Direct") : t("确认模式", "Confirm")}</span>
                  </button>
                  <span className="ai-card-mode-chip hidden sm:inline-flex">DeepSeek · Gemini</span>

                  <button
                    type="button"
                    onClick={closePillSmoothly}
                    aria-label={t("收起输入框", "Collapse input")}
                    className="ai-card-tool-btn ml-auto"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <KineticSendButton
                    type="button"
                    size="sm"
                    aria-label={t("发送指令", "Send instruction")}
                    hasContent={Boolean(draft.trim())}
                    disabled={busy}
                    loading={busy}
                    confirmDurationMs={900}
                    onClick={handleManualSubmit}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Fixed-height status slot so Thinking / Confirm / Receipt never shifts layout */}
        <div className="h-[64px] flex items-center justify-center w-full">
          {busy && (
            <div className="inline-flex items-center gap-2.5 rounded-full bg-card px-4 py-2 text-[12.5px] text-muted-foreground shadow-sm border border-border/60 welcome-item-enter">
              <ThinkingMatrix size="sm" />
              <span>{t("Cirrus 正在解析模块与时间…", "Cirrus routing modules & schedule…")}</span>
            </div>
          )}

          {!busy && pendingAction && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3 text-[13px] shadow-sm border border-border max-w-[540px] w-full welcome-item-enter">
              <span className="text-foreground font-medium">
                {t("确认写入：", "Confirm write: ")}
                {t(pendingAction.receiptZh, pendingAction.receiptEn)}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="min-h-8 px-3 rounded-full text-[12px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {t("取消", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={confirmPending}
                  className="min-h-8 px-3.5 rounded-full text-[12px] font-medium bg-[hsl(var(--action))] text-[hsl(var(--action-foreground))] cursor-pointer"
                >
                  {t("确认执行", "Apply")}
                </button>
              </div>
            </div>
          )}

          {!busy && !pendingAction && lastReceipt && (
            <div
              role="status"
              className="inline-flex flex-wrap items-center gap-3 rounded-full bg-card px-4 py-2 text-[12.5px] text-foreground shadow-sm border border-border/70 welcome-item-enter"
            >
              <span className="h-2 w-2 rounded-full bg-cat-green shrink-0" />
              <span>{t(lastReceipt.zh, lastReceipt.en)}</span>
              <button
                type="button"
                onClick={() => undoReceipt(lastReceipt)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>{t("撤销", "Undo")}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export default LandingAISandbox;
