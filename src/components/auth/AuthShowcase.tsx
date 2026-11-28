import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, CalendarCheck, Check, RotateCcw, Sparkles, X } from "lucide-react";
import { useLang } from "@/contexts/LanguageContext";
import { Heading, Paragraph } from "@/components/ui/typography";
import { Checkbox } from "@/components/ui/checkbox";
import { TaskTimeEstimate } from "@/components/today/TaskTimeEstimate";
import { KineticSendButton } from "@/components/ui/kinetic-send-button";
import { ShockwaveHaloOverlay } from "@/components/ShockwaveHaloOverlay";
import { ThinkingMatrix } from "@/components/CirrusChatThread";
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
import { cn } from "@/lib/utils";
import "@/styles/week-agenda.css";
import "@/components/AIChatPanel.css";
import "@/components/CirrusChatThread.css";

interface AgendaEventItem {
  id: string;
  time: string;
  titleZh: string;
  titleEn: string;
  colorVar: string;
  anim?: "added" | "updated";
}

interface AgendaDayPreview {
  key: string;
  labelZh: string;
  labelEn: string;
  dateNum: string;
  isToday?: boolean;
  events: AgendaEventItem[];
}

interface TodoSlice {
  id: string;
  titleZh: string;
  titleEn: string;
  categoryZh: string;
  categoryEn: string;
  minutes: number;
  importance?: "urgent" | "important" | "normal";
  done: boolean;
  anim?: "added" | "updated";
}

interface DemoState {
  days: AgendaDayPreview[];
  todos: TodoSlice[];
  spentToday: number;
  spentMonth: number;
  caloriesConsumed: number;
  caloriesTarget: number;
  extraCompletedCount: number;
  metricEpoch: { todos: number; finance: number; calories: number };
}

interface MessyPreset {
  id: "reschedule" | "expense_done" | "dinner_estimate";
  chipZh: string;
  chipEn: string;
  promptZh: string;
  promptEn: string;
  replyZh: string;
  replyEn: string;
  summaryZh: string;
  summaryEn: string;
}

const INITIAL_DAYS: AgendaDayPreview[] = [
  {
    key: "thu",
    labelZh: "周四",
    labelEn: "Thu",
    dateNum: "26",
    events: [
      {
        id: "reading",
        time: "10:00",
        titleZh: "文献精读与笔记整理",
        titleEn: "Literature reading & notes",
        colorVar: "--sched-mint",
      },
      {
        id: "errand",
        time: "19:30",
        titleZh: "补充周采购清单",
        titleEn: "Update grocery list",
        colorVar: "--sched-stone",
      },
    ],
  },
  {
    key: "fri",
    labelZh: "今天",
    labelEn: "Today",
    dateNum: "27",
    isToday: true,
    events: [
      {
        id: "morning",
        time: "09:00",
        titleZh: "晨间规划与本周复盘",
        titleEn: "Morning planning & review",
        colorVar: "--sched-sky",
      },
      {
        id: "meeting",
        time: "14:00",
        titleZh: "导师组会与实验讨论",
        titleEn: "Advisor sync & lab discussion",
        colorVar: "--sched-lavender",
      },
      {
        id: "workout",
        time: "17:30",
        titleZh: "核心与力量训练",
        titleEn: "Strength & core training",
        colorVar: "--sched-peach",
      },
    ],
  },
  {
    key: "sat",
    labelZh: "周六",
    labelEn: "Sat",
    dateNum: "28",
    events: [
      {
        id: "review",
        time: "15:00",
        titleZh: "周预算核对与食材盘点",
        titleEn: "Weekly budget & pantry check",
        colorVar: "--sched-sage",
      },
    ],
  },
];

const INITIAL_TODOS: TodoSlice[] = [
  {
    id: "draft",
    titleZh: "提交论文方法章节初稿",
    titleEn: "Submit methodology draft",
    categoryZh: "科研",
    categoryEn: "Research",
    minutes: 45,
    importance: "urgent",
    done: false,
  },
  {
    id: "notes",
    titleZh: "整理概率论错题笔记",
    titleEn: "Review probability notes",
    categoryZh: "学习",
    categoryEn: "Study",
    minutes: 30,
    importance: "important",
    done: false,
  },
  {
    id: "groceries",
    titleZh: "采购本周轻食食材",
    titleEn: "Restock weekly groceries",
    categoryZh: "生活",
    categoryEn: "Life",
    minutes: 25,
    importance: "normal",
    done: true,
  },
];

function createInitialState(): DemoState {
  return {
    days: INITIAL_DAYS.map(d => ({ ...d, events: d.events.map(e => ({ ...e })) })),
    todos: INITIAL_TODOS.map(item => ({ ...item })),
    spentToday: 42,
    spentMonth: 1280,
    caloriesConsumed: 1250,
    caloriesTarget: 1800,
    extraCompletedCount: 3,
    metricEpoch: { todos: 0, finance: 0, calories: 0 },
  };
}

const MESSY_PRESETS: MessyPreset[] = [
  {
    id: "reschedule",
    chipZh: "口语改期 · 纠正口误",
    chipEn: "Messy reschedule + correction",
    promptZh: "那个…把今天下午组会改到明天周六上午十点吧，呃不对十点半，然后顺便提醒我写那个实验总结大概半小时，放在今天待办里哈",
    promptEn: "Uh… move today's advisor sync to Sat 10am—wait no, 10:30, and oh yeah remind me to write that lab summary maybe 30 mins in today's tasks",
    replyZh: "已按修正后的时间把「导师组会与实验讨论」从今天 14:00 移至周六 10:30，并在「今日待办」新增「整理实验总结（30 分钟）」。",
    replyEn: "Moved “Advisor sync & lab discussion” from Today 14:00 to Sat 10:30 (with your 10:30 correction) and added “Write lab summary (30m)” to Today's to-dos.",
    summaryZh: "周六新增 10:30 组会 · 今日待办 +1",
    summaryEn: "Sat +10:30 sync · Today's to-dos +1",
  },
  {
    id: "expense_done",
    chipZh: "碎碎念打卡 · 记账热量",
    chipEn: "Rambling check-off + spend",
    promptZh: "对了刚把概率论那个错题笔记搞定了，顺便去买了个轻食沙拉花了四十八…哦看错小票是三十八块，大概四百二大卡吧",
    promptEn: "Btw just finished those probability notes, also grabbed a salad for 48—oops misread the receipt, 38 yuan, around 420 kcal I think",
    replyZh: "已勾选完成「整理概率论错题笔记」，按更正后金额记入餐饮支出 ¥38（忽略口误 ¥48），并累计 420 kcal 热量记录。",
    replyEn: "Checked off “Review probability notes”, logged ¥38 dining expense (ignoring the ¥48 slip), and recorded 420 kcal.",
    summaryZh: "待办已完成 +1 · 今日支出 +¥38 · 热量 +420 kcal",
    summaryEn: "Task done +1 · Spend +¥38 · Calories +420 kcal",
  },
  {
    id: "dinner_estimate",
    chipZh: "语音加日程 · 改任务耗时",
    chipEn: "Voice schedule + adjust est.",
    promptZh: "emm 明天周六晚上七点约了老张吃饭别忘了，不对周四太赶了就周六七点，还有那个论文方法初稿我估计得写一个半小时不是四十五分钟",
    promptEn: "Umm dinner with Zhang tomorrow Sat 7pm don't forget—yeah definitely Sat 7pm, oh and methodology draft will probably take 90m not 45m",
    replyZh: "已在周六 19:00 安排「与老张聚餐」，并将「提交论文方法章节初稿」的预计耗时从 45 分钟修正为 1 小时 30 分钟。",
    replyEn: "Scheduled “Dinner with Zhang” for Sat 19:00 and updated “Submit methodology draft” estimate from 45m to 1h 30m.",
    summaryZh: "周六新增 19:00 聚餐 · 待办耗时改为 1h 30m",
    summaryEn: "Sat +19:00 dinner · Task estimate → 1h 30m",
  },
];

const THINKING_DURATION_MS = 1650;

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function AuthShowcase() {
  const { t, lang } = useLang();
  const [state, setState] = useState<DemoState>(() => createInitialState());
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [thinkingStage, setThinkingStage] = useState("");
  const [sendPulse, setSendPulse] = useState(0);
  const [appliedCount, setAppliedCount] = useState(0);
  const [lastResult, setLastResult] = useState<{
    presetId?: MessyPreset["id"];
    replyZh: string;
    replyEn: string;
    summaryZh: string;
    summaryEn: string;
  } | null>(null);

  const [haloTrigger, setHaloTrigger] = useState(0);
  const [haloOrigin, setHaloOrigin] = useState<HaloOrigin>({ kind: "bottom" });

  const shellRef = useRef<HTMLDivElement>(null);
  const edgeRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const haloTimerRef = useRef<number>(0);
  const stageTimerRef = useRef<number>(0);
  const busyTimerRef = useRef<number>(0);
  const springRafRef = useRef<number>(0);
  const openRef = useRef(open);
  openRef.current = open;

  const clearActionTimers = useCallback(() => {
    window.clearTimeout(stageTimerRef.current);
    window.clearTimeout(busyTimerRef.current);
  }, []);

  useEffect(() => {
    return () => {
      window.clearTimeout(haloTimerRef.current);
      clearActionTimers();
      window.cancelAnimationFrame(springRafRef.current);
    };
  }, [clearActionTimers]);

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
    // Measure synchronously before setOpen(true) unmounts .ai-pill-rest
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
      setHaloTrigger(n => n + 1);
    };
    if (delayMs > 0 && !prefersReducedMotionNow()) {
      haloTimerRef.current = window.setTimeout(run, delayMs);
    } else {
      run();
    }
  }, []);

  // In-place spring pill expansion (matches AIChatPanel timing without blurring the page)
  const openPillWithSpring = useCallback((triggerEl: HTMLElement | null) => {
    if (openRef.current) {
      inputRef.current?.focus({ preventScroll: true });
      fireHaloFromElement(triggerEl ?? shellRef.current, 0);
      return;
    }

    window.cancelAnimationFrame(springRafRef.current);
    fireHaloFromElement(triggerEl ?? shellRef.current, HALO_OPEN_DELAY_MS);

    const shell = shellRef.current;
    const parentW = shell?.parentElement?.clientWidth || 480;
    const fromW = shell?.offsetWidth || Math.min(300, parentW);
    const fromH = shell?.offsetHeight || 44;
    const toW = Math.min(480, parentW);
    const toH = 103;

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
        const curR = Math.max(16, 22 - 6 * Math.min(1.15, progress));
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
  }, [clearShellInlineStyles, fireHaloFromElement]);

  const closePillSmoothly = useCallback(() => {
    if (!openRef.current) return;
    window.cancelAnimationFrame(springRafRef.current);

    const shell = shellRef.current;
    if (prefersReducedMotionNow() || !shell) {
      clearShellInlineStyles();
      setOpen(false);
      return;
    }

    const fromW = shell.offsetWidth || 480;
    const fromH = shell.offsetHeight || 103;
    const toW = Math.min(300, shell.parentElement?.clientWidth || 300);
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
      if (content) content.style.opacity = Math.max(0, 1 - p * 2.4).toFixed(3);

      if (p < 1) {
        springRafRef.current = window.requestAnimationFrame(stepClose);
      } else {
        setOpen(false);
        window.requestAnimationFrame(() => clearShellInlineStyles());
      }
    };

    springRafRef.current = window.requestAnimationFrame(stepClose);
  }, [clearShellInlineStyles]);

  // Global Cmd/Ctrl + J to wake / collapse the in-place pill
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        if (openRef.current) closePillSmoothly();
        else openPillWithSpring(shellRef.current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closePillSmoothly, openPillWithSpring]);

  const applyPresetMutation = useCallback((preset: MessyPreset) => {
    setState(prev => {
      const nextDays = prev.days.map(day => ({
        ...day,
        events: day.events.map(ev => ({ ...ev, anim: undefined })),
      }));
      const nextTodos = prev.todos.map(item => ({ ...item, anim: undefined }));
      let spentToday = prev.spentToday;
      let spentMonth = prev.spentMonth;
      let caloriesConsumed = prev.caloriesConsumed;
      const metricEpoch = { ...prev.metricEpoch };

      if (preset.id === "reschedule") {
        const fri = nextDays.find(d => d.key === "fri");
        const sat = nextDays.find(d => d.key === "sat");
        if (fri) fri.events = fri.events.filter(ev => ev.id !== "meeting");
        if (sat && !sat.events.some(ev => ev.id === "meeting-moved")) {
          sat.events = [
            {
              id: "meeting-moved",
              time: "10:30",
              titleZh: "导师组会与实验讨论",
              titleEn: "Advisor sync & lab discussion",
              colorVar: "--sched-lavender",
              anim: "added",
            },
            ...sat.events,
          ];
        }
        if (!nextTodos.some(item => item.id === "lab-summary")) {
          nextTodos.unshift({
            id: "lab-summary",
            titleZh: "整理实验总结",
            titleEn: "Write lab summary",
            categoryZh: "科研",
            categoryEn: "Research",
            minutes: 30,
            importance: "important",
            done: false,
            anim: "added",
          });
          metricEpoch.todos += 1;
        }
      } else if (preset.id === "expense_done") {
        const idx = nextTodos.findIndex(item => item.id === "notes");
        if (idx !== -1) {
          if (!nextTodos[idx].done) metricEpoch.todos += 1;
          nextTodos[idx] = { ...nextTodos[idx], done: true, anim: "updated" };
        }
        spentToday = 42 + 38;
        spentMonth = 1280 + 38;
        caloriesConsumed = 1250 + 420;
        metricEpoch.finance += 1;
        metricEpoch.calories += 1;
      } else if (preset.id === "dinner_estimate") {
        const sat = nextDays.find(d => d.key === "sat");
        if (sat && !sat.events.some(ev => ev.id === "dinner-zhang")) {
          sat.events = [
            ...sat.events,
            {
              id: "dinner-zhang",
              time: "19:00",
              titleZh: "与老张聚餐",
              titleEn: "Dinner with Zhang",
              colorVar: "--sched-coral",
              anim: "added",
            },
          ];
        }
        const idx = nextTodos.findIndex(item => item.id === "draft");
        if (idx !== -1) {
          nextTodos[idx] = { ...nextTodos[idx], minutes: 90, anim: "updated" };
        }
      }

      return {
        ...prev,
        days: nextDays,
        todos: nextTodos,
        spentToday,
        spentMonth,
        caloriesConsumed,
        metricEpoch,
      };
    });
  }, []);

  const applyCustomMutation = useCallback((text: string) => {
    const shortTitle = text.length > 22 ? `${text.slice(0, 22)}…` : text;
    const id = `custom-${Date.now()}`;
    setState(prev => ({
      ...prev,
      todos: [
        {
          id,
          titleZh: shortTitle,
          titleEn: shortTitle,
          categoryZh: "速记",
          categoryEn: "Quick",
          minutes: 25,
          importance: "normal",
          done: false,
          anim: "added",
        },
        ...prev.todos.map(item => ({ ...item, anim: undefined })),
      ],
      metricEpoch: { ...prev.metricEpoch, todos: prev.metricEpoch.todos + 1 },
    }));
  }, []);

  const runAction = useCallback((
    payload: { preset?: MessyPreset; customText?: string },
    triggerEl: HTMLElement | null,
  ) => {
    if (busy) return;
    clearActionTimers();
    const wasOpen = openRef.current;
    if (!wasOpen) openPillWithSpring(triggerEl);
    else fireHaloFromElement(triggerEl ?? shellRef.current, 0);

    if (wasOpen) {
      setSendPulse(n => n + 1);
    } else {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setSendPulse(n => n + 1));
      });
    }
    setBusy(true);
    setLastResult(null);
    setThinkingStage(t("正在识别口语意图与时间…", "Parsing intent & self-corrections…"));

    stageTimerRef.current = window.setTimeout(() => {
      setThinkingStage(t("正在匹配日程与待办数据…", "Updating schedule & to-dos…"));
    }, 780);

    busyTimerRef.current = window.setTimeout(() => {
      setBusy(false);
      setAppliedCount(c => c + 1);
      if (payload.preset) {
        applyPresetMutation(payload.preset);
        setLastResult({
          presetId: payload.preset.id,
          replyZh: payload.preset.replyZh,
          replyEn: payload.preset.replyEn,
          summaryZh: payload.preset.summaryZh,
          summaryEn: payload.preset.summaryEn,
        });
      } else if (payload.customText) {
        applyCustomMutation(payload.customText);
        setLastResult({
          replyZh: `已从你的表达中提取待办「${payload.customText}」并写入「今日待办」（预计 25 分钟）。`,
          replyEn: `Extracted “${payload.customText}” and added it to Today's to-dos (est. 25m).`,
          summaryZh: "今日待办 +1",
          summaryEn: "Today's to-dos +1",
        });
      }
    }, THINKING_DURATION_MS);
  }, [busy, clearActionTimers, openPillWithSpring, fireHaloFromElement, t, applyPresetMutation, applyCustomMutation]);

  const handleRunPreset = (preset: MessyPreset, triggerEl: HTMLElement | null) => {
    setDraft(t(preset.promptZh, preset.promptEn));
    runAction({ preset }, triggerEl);
  };

  const handleManualSubmit = () => {
    const text = draft.trim();
    if (!text || busy) return;
    const lower = text.toLowerCase();
    const matched =
      (text.includes("组会") || text.includes("十点半") || text.includes("总结") || lower.includes("10:30") || lower.includes("summary"))
        ? MESSY_PRESETS[0]
        : (text.includes("沙拉") || text.includes("错题") || text.includes("三十八") || text.includes("四百二") || lower.includes("salad") || lower.includes("38"))
          ? MESSY_PRESETS[1]
          : (text.includes("老张") || text.includes("聚餐") || text.includes("吃饭") || text.includes("一个半小时") || lower.includes("zhang") || lower.includes("90m"))
            ? MESSY_PRESETS[2]
            : undefined;

    if (matched) runAction({ preset: matched }, shellRef.current);
    else runAction({ customText: text }, shellRef.current);
  };

  const handleResetDemo = () => {
    clearActionTimers();
    setBusy(false);
    setState(createInitialState());
    setLastResult(null);
    setAppliedCount(0);
    setDraft("");
  };

  const toggleTodo = (id: string) => {
    setState(prev => ({
      ...prev,
      todos: prev.todos.map(item => (item.id === id ? { ...item, done: !item.done, anim: undefined } : item)),
      metricEpoch: { ...prev.metricEpoch, todos: prev.metricEpoch.todos + 1 },
    }));
  };

  const totalTodos = 3 + state.todos.length;
  const completedTotal = state.extraCompletedCount + state.todos.filter(item => item.done).length;
  const caloriesRemaining = state.caloriesTarget - state.caloriesConsumed;

  return (
    <section
      aria-label={t("V-Life 工作台预览", "V-Life workspace preview")}
      className="flex flex-col gap-2 w-full"
    >
      {/* Sweep-only WebGL2 shockwave (no backdrop blur, exact /welcome sweep spec) */}
      <ShockwaveHaloOverlay
        triggerId={haloTrigger}
        origin={haloOrigin}
        palette="aurora"
        mode="sweep"
        className="fixed inset-0 z-[40] h-full w-full pointer-events-none"
      />

      {/* Headline block */}
      <div className="auth-enter space-y-0.5" style={{ "--auth-delay": "0ms" } as CSSProperties}>
        <Heading as="h1" className="type-action-title heading-font text-foreground">
          {t("日程、待办与日常，收进同一处", "Schedule, tasks, and daily life, in one place")}
        </Heading>
        <Paragraph className="text-[13.5px] leading-relaxed text-muted-foreground">
          {t(
            "看清本周节奏，顺手记下待办、支出与热量，不必在多个应用间切换。",
            "See your week at a glance and log tasks, expenses, and calories without switching apps.",
          )}
        </Paragraph>
      </div>

      {/* Block 1: Real Dashboard WeekAgenda + Metrics Strip */}
      <div className="auth-enter space-y-2" style={{ "--auth-delay": "60ms" } as CSSProperties}>
        <div className="week-agenda card-premium">
          <header className="agenda-heading auth-agenda-heading">
            <div className="agenda-heading-title">
              <Heading as="h2" className="heading-font">
                {t("这一周的安排", "The week ahead")}
              </Heading>
              <span className="agenda-range">11.24 — 11.30</span>
            </div>
            <span className="agenda-open pointer-events-none select-none">
              {t("完整日程", "Full calendar")}
              <ArrowRight size={14} />
            </span>
          </header>

          <div className="agenda-scroll auth-agenda-grid">
            {state.days.map(day => (
              <div key={day.key} className={cn("agenda-day", day.isToday && "agenda-today")}>
                <div className="agenda-day-heading select-none">
                  <span>{t(day.labelZh, day.labelEn)}</span>
                  <span>{day.dateNum}</span>
                </div>
                <div className="agenda-events">
                  {day.events.map(ev => (
                    <div
                      key={ev.id}
                      className={cn(
                        "agenda-event",
                        ev.anim === "added" && "auth-ai-added",
                        ev.anim === "updated" && "auth-ai-updated",
                      )}
                      style={{ "--agenda-color": `hsl(var(${ev.colorVar}))` } as CSSProperties}
                    >
                      <span className="agenda-event-time">{ev.time}</span>
                      <span className="agenda-event-title">{t(ev.titleZh, ev.titleEn)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Exact .dashboard-metrics strip from Index.tsx */}
        <div
          className="dashboard-metrics card-premium overflow-hidden"
          style={{ "--metric-columns": 3 } as CSSProperties}
        >
          <div className="life-metric min-w-0 px-4 py-2.5">
            <p className="text-xs text-muted-foreground font-medium">
              {t("待办进度", "To-Do Progress")}
            </p>
            <p
              key={`m-todo-${state.metricEpoch.todos}`}
              className={cn(
                "type-metric-compact font-mono-data tracking-tight text-foreground mt-0.5",
                state.metricEpoch.todos > 0 && "auth-metric-pop",
              )}
            >
              {completedTotal}/{totalTodos}
            </p>
            <p className="text-caption mt-0.5 text-cat-green">
              {completedTotal === totalTodos ? t("今日已清空", "All done") : t("无逾期", "No overdue")}
            </p>
          </div>

          <div className="life-metric min-w-0 px-4 py-2.5">
            <p className="text-xs text-muted-foreground font-medium">
              {t("今日支出", "Today's Spending")}
            </p>
            <p
              key={`m-fin-${state.metricEpoch.finance}`}
              className={cn(
                "type-metric-compact font-mono-data tracking-tight text-foreground mt-0.5",
                state.metricEpoch.finance > 0 && "auth-metric-pop",
              )}
            >
              ¥{state.spentToday}
            </p>
            <p className="text-caption mt-0.5 text-cat-orange tabular-nums">
              {t(`本月 ¥${state.spentMonth.toLocaleString()}`, `This month ¥${state.spentMonth.toLocaleString()}`)}
            </p>
          </div>

          <div className="life-metric min-w-0 px-4 py-2.5">
            <p className="text-xs text-muted-foreground font-medium">
              {t("剩余热量", "Calories Remaining")}
            </p>
            <p
              key={`m-cal-${state.metricEpoch.calories}`}
              className={cn(
                "type-metric-compact font-mono-data tracking-tight text-foreground mt-0.5",
                state.metricEpoch.calories > 0 && "auth-metric-pop",
              )}
            >
              {caloriesRemaining}
            </p>
            <p className="text-caption mt-0.5 text-cat-green tabular-nums">
              {state.caloriesConsumed} / <span className="whitespace-nowrap">{state.caloriesTarget} kcal</span>
            </p>
          </div>
        </div>
      </div>

      {/* Block 2: Real Today's Todos Card */}
      <div
        className="card-premium overflow-hidden auth-enter"
        style={{ "--auth-delay": "120ms" } as CSSProperties}
      >
        <div className="min-h-9 flex items-center justify-between gap-3 px-4 border-b border-border">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-semibold text-foreground">
              {t("今日待办", "Today's to-dos")}
            </span>
          </div>
          <span className="text-caption text-muted-foreground">
            {t("可点击勾选或用下方 AI 修改", "Tick items or edit via AI below")}
          </span>
        </div>

        <div className="p-1.5 space-y-1">
          {state.todos.map(item => {
            const checkboxId = `auth-preview-todo-${item.id}`;
            return (
              <div
                key={item.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-1.5 transition-[opacity,background-color] duration-sm ease-out",
                  item.done ? "opacity-60 bg-muted/40" : "hover:bg-muted/30",
                  item.anim === "added" && "auth-ai-added",
                  item.anim === "updated" && "auth-ai-updated",
                )}
              >
                <Checkbox
                  id={checkboxId}
                  checked={item.done}
                  onCheckedChange={() => toggleTodo(item.id)}
                  aria-label={t(item.titleZh, item.titleEn)}
                  className="accent-[hsl(var(--cat-orange))]"
                />
                <label htmlFor={checkboxId} className="min-w-0 flex-1 cursor-pointer">
                  <span
                    className={cn(
                      "block text-sm font-medium truncate",
                      item.done ? "line-through text-muted-foreground" : "text-foreground",
                    )}
                  >
                    {t(item.titleZh, item.titleEn)}
                  </span>
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <TaskTimeEstimate minutes={item.minutes} />
                    <span className="border-l border-border pl-2.5 text-xs text-muted-foreground">
                      {t(item.categoryZh, item.categoryEn)}
                    </span>
                  </div>
                </label>

                {item.importance === "urgent" && (
                  <span className="status-text tone-danger shrink-0">
                    {t("紧急", "Urgent")}
                  </span>
                )}
                {item.importance === "important" && (
                  <span className="status-text tone-warn shrink-0">
                    {t("重要", "Important")}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Block 3: Messy Presets -> In-place Springing AI Pill -> Below-pill Thinking & Preset Result */}
      <div
        className="auth-enter flex flex-col items-center gap-2 pt-0.5"
        style={{ "--auth-delay": "180ms" } as CSSProperties}
      >
        {/* Messy natural-language preset chips */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
          {MESSY_PRESETS.map(preset => {
            const active = lastResult?.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={busy}
                onClick={e => handleRunPreset(preset, e.currentTarget)}
                className={cn(
                  "ai-tip-chip max-w-full truncate !py-1.5 !px-3 !text-[12px]",
                  active && "ring-1 ring-[hsl(var(--cat-blue)/0.45)]",
                )}
                title={t(preset.promptZh, preset.promptEn)}
              >
                {t(preset.chipZh, preset.chipEn)}
              </button>
            );
          })}
        </div>

        {/* In-place springing pill: natural 44px at rest, smoothly pushes left column up as it springs to 103px */}
        <div className="relative flex justify-center w-full">
          <div ref={shellRef} className="ai-pill-shell" data-open={open ? "true" : "false"}>
            <div ref={edgeRef} className="ai-metal-edge" aria-hidden="true" />

            {!open ? (
              <button
                type="button"
                className="ai-pill-rest"
                onClick={e => openPillWithSpring(e.currentTarget)}
                aria-label={t("展开 AI 快速记录", "Expand AI quick capture")}
              >
                <Sparkles className="h-4 w-4 shrink-0 text-foreground" />
                <span className="truncate">{t("问 AI 或快速记录…", "Ask AI or quick capture…")}</span>
                <kbd className="ml-auto font-mono text-[11px] opacity-60">⌘J</kbd>
              </button>
            ) : (
              <div ref={contentRef} className="ai-card-open">
                <div className="ai-card-input-wrap">
                  <textarea
                    ref={inputRef}
                    rows={2}
                    value={draft}
                    readOnly={busy}
                    onChange={e => setDraft(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                        e.preventDefault();
                        handleManualSubmit();
                      }
                      if (e.key === "Escape") {
                        e.preventDefault();
                        closePillSmoothly();
                      }
                    }}
                    placeholder={t("用大白话直接说（哪怕有口癖或改口）…", "Speak casually—even with filler words or corrections…")}
                    aria-label={t("AI 快速记输入框", "AI quick capture input")}
                    className="ai-card-textarea text-base sm:text-[13.5px] !leading-[19px]"
                  />
                </div>
                <div className="ai-card-divider" />
                <div className="ai-card-toolbar !h-[44px]">
                  <span className="ai-card-mode-chip">{t("直接模式", "Direct mode")}</span>
                  <button
                    type="button"
                    onClick={closePillSmoothly}
                    aria-label={t("收起输入框", "Collapse input")}
                    className="ai-card-tool-btn ml-auto"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <KineticSendButton
                    size="sm"
                    launchKey={sendPulse}
                    hasContent={Boolean(draft.trim())}
                    onClick={handleManualSubmit}
                    aria-label={t("发送", "Send")}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Fixed-height Thinking / Result slot so page & right-hand card never jump */}
        <div className="w-full max-w-[480px] min-h-[86px] flex items-start justify-center">
          {(busy || lastResult) && (
            busy ? (
              <div
                data-glass=""
                role="status"
                aria-live="polite"
                style={{ "--glass-density": 0.9 } as CSSProperties}
                className="cirrus-thinking-pill auth-panel-in"
              >
                <ThinkingMatrix size="sm" />
                <div className="cirrus-thinking-copy">
                  <span className="cirrus-thinking-label">{thinkingStage}</span>
                </div>
              </div>
            ) : lastResult ? (
              <div
                role="status"
                className="w-full rounded-2xl border border-border bg-card px-4 py-2.5 text-[13px] shadow-[var(--shadow-card)] auth-panel-in space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-cat-green">
                    <Check className="h-3.5 w-3.5" />
                    {t(lastResult.summaryZh, lastResult.summaryEn)}
                  </span>
                  {appliedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{t("还原示例", "Reset")}</span>
                    </button>
                  )}
                </div>
                <p className="text-[12.5px] leading-relaxed text-foreground">
                  {t(lastResult.replyZh, lastResult.replyEn)}
                </p>
              </div>
            ) : null
          )}
        </div>
      </div>
    </section>
  );
}
