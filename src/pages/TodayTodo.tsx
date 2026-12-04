import { useSearchTarget } from "@/components/SearchFocus";
import { PastTaskSearchResult } from "@/components/PastTaskSearchResult";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { FolderOpen, CalendarMinus, Clock3 } from "lucide-react";
import { useTodayProjectTasks, useProjectTodayAction } from "@/hooks/useProjectToday";
import { useUpdateProjectTask } from "@/hooks/useData";
import { Heading, Paragraph } from "@/components/ui/typography";
import { moduleFigure } from "@/components/concepts/catalog";
import { CollectionFeedback } from "@/components/concepts/CollectionFeedback";
import { EmptyState } from "@/components/ui/empty-state";
import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { LayoutGroup, motion } from "motion/react";
import { useShellStepBack } from "@/lib/continuity";
import { motionTokens } from "@/lib/motion-tokens";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArcScope } from "@/components/arc/ArcScope";
import ActionButton from "@/vendor/uiarc/registry/components/action-button/action-button";
import BottomSheet from "@/components/arc/OriginSheet";
import SegmentedControl from "@/vendor/uiarc/registry/components/segmented-control/segmented-control";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Flame, Trophy, Star, ChevronDown, Sparkles, Zap, Loader2, ClipboardList, Sliders, Minus, ArrowUp } from "lucide-react";
import { useLang } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import {
  useTodayTasks,
  usePastIncompleteDailyTasks,
  useUserPoints,
  useAddToToday,
  useMoveDailyTaskToToday,
  useCompleteDailyTask,
  useRemoveFromToday,
  useRecalculatePoints,
  useEstimateDifficulty,
  todoHooks,
  getLocalDateString,
  useSettings,
  useTodoHabitLogs,
  useUpsertTodoHabitLog,
} from "@/hooks/useData";
import { TaskContentEditor } from "@/components/today/TaskContentEditor";
import { TaskTimeEstimate } from "@/components/today/TaskTimeEstimate";
import { formatTaskDateLabel, formatTaskDuration, getTaskDisplayDate, orderTodayTaskSections, sortTasksCompletedLast, summarizeRemainingTaskTime } from "@/lib/todayTaskModel";
import { POINTS_FEATURE_ENABLED as POINTS } from "@/lib/featureFlags";
import { todayPickerItems } from "@/lib/habits";
import { groupPastDailyTasksByDate, PAST_DATE_LABELS } from "@/lib/pastDailyTasks";
import { HabitWidgetStack } from "@/components/HabitWidgetStack";
import { ShareCardTrigger } from "@/components/share/ShareCardTrigger";


const DIFFICULTY_CONFIG = {
  easy: { label: { zh: "简单", en: "Easy" }, color: "bg-cat-green-bg text-cat-green", points: 10 },
  medium: { label: { zh: "中等", en: "Medium" }, color: "bg-cat-yellow-bg text-cat-yellow", points: 20 },
  hard: { label: { zh: "困难", en: "Hard" }, color: "bg-cat-red-bg text-cat-red", points: 30 },
} as const;

const MOTIVATIONAL_QUOTES = [
  { zh: "今天也要元气满满哦", en: "Stay energetic today!" },
  { zh: "完成比完美更重要", en: "Done is better than perfect" },
  { zh: "小步前进也是进步", en: "Small steps still count as progress" },
  { zh: "你比你想象的更强大", en: "You're stronger than you think" },
];

function CircularProgress({ value, size = 64 }: { value: number; size?: number }) {
  const radius = (size - 8) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="hsl(var(--border))" strokeWidth="4" fill="transparent" />
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          stroke="hsl(var(--cat-orange))" strokeWidth="4" fill="transparent"
          strokeDasharray={circumference} strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset var(--duration-md) var(--ease-out-strong)" }}
        />
      </svg>
      <span className="absolute text-sm font-semibold text-foreground font-mono-data">
        {Math.round(value)}%
      </span>
    </div>
  );
}

function RewardPopup({ tier, onClose }: { tier: string; onClose: () => void }) {
  const { lang } = useLang();
  const popupRef = useRef<HTMLDivElement>(null);
  const messages: Record<string, { zh: string; en: string; icon: typeof Trophy }> = {
    gold: { zh: "太棒了！全部完成！", en: "Amazing! All done!", icon: Trophy },
    silver: { zh: "好的开始！继续加油！", en: "Good start! Keep going!", icon: Star },
  };
  const msg = messages[tier];
  useShellStepBack(Boolean(msg));

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && popupRef.current) {
        const focusables = Array.from(
          popupRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          )
        ).filter(el => !el.hasAttribute("disabled"));
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            last.focus();
            e.preventDefault();
          } else if (!e.shiftKey && document.activeElement === last) {
            first.focus();
            e.preventDefault();
          }
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!msg) return null;

  const popup = (
    <div
      ref={popupRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reward-popup-title"
    >
      <div
        className="bg-card text-card-foreground border border-border rounded-lg p-8 shadow-overlay text-center max-w-xs animate-in zoom-in-95 duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <msg.icon className="h-12 w-12 mx-auto mb-4 text-[hsl(var(--cat-orange))]" />
        <Heading as="h2" id="reward-popup-title" className="text-lg font-semibold text-foreground">
          {lang === "zh" ? msg.zh : msg.en}
        </Heading>
        <Button onClick={onClose} className="mt-4 bg-[hsl(var(--cat-orange))] hover:bg-[hsl(var(--cat-orange))] text-white">
          {lang === "zh" ? "继续" : "Continue"}
        </Button>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(popup, document.body) : popup;
}

const calculateXpFrom4D = (evalObj: any) => {
  if (!evalObj) return 20;
  const cog = Number(evalObj.cognitive_level) || 1;
  const will = Number(evalObj.willpower_level) || 1;
  const dur = Number(evalObj.duration_level) || 1;
  const imp = Number(evalObj.impact_level) || 1;

  // 基础 XP = (认知负荷 + 意志力消耗) × 5
  const baseXP = (cog + will) * 5;

  // 时间倍率 = 基础 XP × (时间跨度L级的对应倍数：L1=0.5, L2=1.0, L3=1.5, L4=2.0, L5=3.0)
  const durationMultipliers = [0.5, 1.0, 1.5, 2.0, 3.0];
  const durIndex = Math.min(Math.max(1, dur), 5) - 1;
  const durationMult = durationMultipliers[durIndex];
  const timeScaledXP = baseXP * durationMult;

  // 成长奖励 = 若重要性达到 L4，总分额外 +10；若达到 L5，总分额外 +30
  let bonus = 0;
  if (imp === 4) {
    bonus = 10;
  } else if (imp === 5) {
    bonus = 30;
  }

  return Math.round(timeScaledXP + bonus);
};

function CategoryField({ value, onChange, categories, placeholder }: {
  value: string;
  onChange: (value: string) => void;
  categories: string[];
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const query = value.trim().toLowerCase();
  const matches = categories.filter((category) => !query || category.toLowerCase().includes(query));
  return (
    <div className="relative min-w-0 flex-1">
      <input
        id="today-temp-category"
        role="combobox"
        aria-label={placeholder}
        aria-expanded={open}
        aria-controls="today-category-list"
        value={value}
        placeholder={placeholder}
        onChange={(event) => { onChange(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-card-foreground"
      />
      {open && matches.length > 0 && (
        <ul id="today-category-list" role="listbox" className="absolute left-0 right-0 top-12 z-20 max-h-40 overflow-y-auto rounded-lg border border-border bg-card py-1 shadow-[var(--shadow-raised)]">
          {matches.map((category) => (
            <li key={category} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={category === value}
                className="w-full px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(category);
                  setOpen(false);
                }}
              >
                {category}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function TodayTodoPage() {
  const { t, lang } = useLang();
  const { toast } = useToast();

  const { data: todayTasks = [], isLoading: tasksLoading, error: tasksError, refetch: reloadTasks } = useTodayTasks();
  const { data: pastTasks = [], isLoading: pastLoading, error: pastError, refetch: reloadPast } = usePastIncompleteDailyTasks();
  const { data: userPoints } = useUserPoints();
  const addToToday = useAddToToday();
  const moveDailyTaskToToday = useMoveDailyTaskToToday();
  const completeTask = useCompleteDailyTask();
  const removeFromToday = useRemoveFromToday();
  const recalcPoints = useRecalculatePoints();
  const estimateDifficulty = useEstimateDifficulty();
  const { data: allTodos = [], isLoading: todosLoading, error: todosError, refetch: reloadTodos } = todoHooks.useList();
  const createTodo = todoHooks.useCreate();
  const updateTodo = todoHooks.useUpdate();
  const updateProjectTask = useUpdateProjectTask();
  const { data: habitLogs = [] } = useTodoHabitLogs();
  const upsertHabitLog = useUpsertTodoHabitLog();
  const { data: settings } = useSettings();

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [selectedTodos, setSelectedTodos] = useState<string[]>([]);
  const [manualDifficulties, setManualDifficulties] = useState<Record<string, string>>({});
  const [isEstimating, setIsEstimating] = useState(false);
  const [estimatedDifficulties, setEstimatedDifficulties] = useState<Record<string, string>>({});
  const [estimatedEvaluations, setEstimatedEvaluations] = useState<Record<string, any>>({});
  const [adjustMode, setAdjustMode] = useState(false);
  const [tempTaskTitle, setTempTaskTitle] = useState("");
  const [tempTaskImportance, setTempTaskImportance] = useState("普通");
  const [tempTaskCategory, setTempTaskCategory] = useState("");
  const [isAddingTemp, setIsAddingTemp] = useState(false);
  const [rewardTier, setRewardTier] = useState<string | null>(null);
  const [quote] = useState(() => MOTIVATIONAL_QUOTES[Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)]);

  const [adjustingTaskId, setAdjustingTaskId] = useState<string | null>(null);
  const [adjustingPoints, setAdjustingPoints] = useState<number>(20);
  const [adjustingFeedback, setAdjustingFeedback] = useState<string>("");

  const todayStr = getLocalDateString(new Date(), settings?.day_start_hour || 0);
  const target = useSearchTarget();
  const requestedDay = target.get("day");
  const requestedTask = target.get("focus");
  const projectQuery = useTodayProjectTasks(todayStr);
  const projectTasks = projectQuery.data ?? [];
  const projectGroups = new Map<string, typeof projectTasks>();
  for (const task of projectTasks) {
    const group = projectGroups.get(task.project_id);
    if (group) group.push(task);
    else projectGroups.set(task.project_id, [task]);
  }
  const projectAction = useProjectTodayAction(todayStr);
  const orderedProjectGroups = [...projectGroups.entries()].sort(([, left], [, right]) => {
    const leftDone = left.length > 0 && left.every((task) => task.status === "done");
    const rightDone = right.length > 0 && right.every((task) => task.status === "done");
    return Number(leftDone) - Number(rightDone);
  });
  const todayHabits = useMemo(
    () =>
      allTodos
        .filter((t: any) => t.kind === "habit" && !t.is_archived && !t.is_paused)
        .sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at))),
    [allTodos],
  );

  useEffect(() => {
    if (POINTS && userPoints) {
      const offsetHours = settings?.day_start_hour || 0;
      const todayStr = getLocalDateString(new Date(), offsetHours);
      if (!userPoints.last_active_date || userPoints.last_active_date < todayStr) {
        recalcPoints.mutate();
      }
    }
  }, [userPoints, settings?.day_start_hour]);

  const todayTaskIds = useMemo(() => new Set<string>(todayTasks.map((dt: { todo_id: string }) => dt.todo_id)), [todayTasks]);
  const categoryOptions = useMemo(() => {
    const names = new Set<string>();
    (allTodos as { category?: string | null }[]).forEach((todo) => {
      const name = todo.category?.trim();
      if (name) names.add(name);
    });
    return [...names].sort((a, b) => a.localeCompare(b, "zh"));
  }, [allTodos]);
  const availableTodos = todayPickerItems(
    allTodos.filter((t: any) => {
      if (t.parent_id) return true;
      const hasActiveChildren = allTodos.some((child: any) => child.parent_id === t.id && !child.is_completed && !child.is_archived);
      return !hasActiveChildren;
    }),
    todayTaskIds,
  );

  // Keep freshly-created temp tasks on top of the picker until confirmed.
  const [recentTempIds, setRecentTempIds] = useState<string[]>([]);
  const displayTodos = useMemo(() => {
    if (recentTempIds.length === 0) return availableTodos;
    const recentSet = new Set(recentTempIds);
    const recent = availableTodos.filter((t: any) => recentSet.has(t.id));
    const rest = availableTodos.filter((t: any) => !recentSet.has(t.id));
    return [...recent, ...rest];
  }, [availableTodos, recentTempIds]);

  const completedCount = todayTasks.filter((t: any) => t.is_completed).length + projectTasks.filter(task => task.status === "done").length;
  const totalCount = todayTasks.length + projectTasks.length;
  const progressPct = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;
  const { remainingMinutes, remainingCount, unestimatedCount } = summarizeRemainingTaskTime(todayTasks, projectTasks);
  const timeLoading = tasksLoading || projectQuery.isLoading;
  const showTodayWait = useDelayedBusy(Boolean(tasksLoading));
  const showPastWait = useDelayedBusy(Boolean(pastLoading));
  const timeIncomplete = Boolean(tasksError || projectQuery.error);
  const remainingTimeLabel = timeLoading || timeIncomplete || (remainingCount > 0 && remainingMinutes === 0)
    ? "—"
    : `${unestimatedCount > 0 ? t("至少 ", "At least ") : ""}${formatTaskDuration(remainingMinutes, lang)}`;
  const remainingTimeHint = timeLoading
    ? t("正在汇总任务用时…", "Loading task estimates…")
    : timeIncomplete
      ? t("任务未完整读取，用时暂不可用", "Some tasks could not be loaded")
      : remainingCount === 0
        ? totalCount > 0
          ? t("今日任务已完成", "All tasks completed")
          : t("添加任务后汇总用时", "Add tasks to see your estimate")
        : unestimatedCount === remainingCount
          ? t(`还剩 ${remainingCount} 项 · 均未设置用时`, `${remainingCount} tasks left · No estimates yet`)
          : `${t(`还剩 ${remainingCount} 项`, `${remainingCount} tasks left`)}${unestimatedCount > 0 ? t(` · ${unestimatedCount} 项未设置用时`, ` · ${unestimatedCount} without estimates`) : ""}`;

  const handleAddDialogOpen = (open: boolean) => {
    if (batchTotal > 0) return;
    setAddDialogOpen(open);
    if (open) {
      setBatchError("");
      setSelectedTodos([]);
      setManualDifficulties({});
      setEstimatedDifficulties({});
      setEstimatedEvaluations({});
      setAdjustMode(false);
      setIsEstimating(false);
      setTempTaskTitle("");
      setTempTaskImportance("普通");
      setTempTaskCategory("");
      setRecentTempIds([]);
    }
  };

  // Create the temp task in the todos table (synced to 代办仓库) with all
  // required fields populated, then auto-select it for today.
  const handleAddTempTask = async () => {
    const title = tempTaskTitle.trim();
    if (!title) {
      toast({ title: t("请填写任务标题", "Please enter a task title"), variant: "destructive" });
      throw new Error("A task title is required.");
    }
    setIsAddingTemp(true);
    try {
      const created = await createTodo.mutateAsync({
        title,
        detail: null,
        importance: tempTaskImportance,
        category: tempTaskCategory.trim(),
        kind: "once",
        is_completed: false,
        is_archived: false,
      });
      const newId = created?.id;
      if (newId) {
        setRecentTempIds((prev) => [newId, ...prev]);
        setSelectedTodos((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
      }
      setTempTaskTitle("");
      toast({ title: t("已加入代办仓库并选中", "Added to To-Dos and selected") });
    } catch (err: any) {
      toast({
        title: t("添加失败", "Failed to add task"),
        description: err.message,
        variant: "destructive",
      });
      throw err;
    } finally {
      setIsAddingTemp(false);
    }
  };

  const handleAutoEstimate = async () => {
    if (selectedTodos.length === 0) return;
    setIsEstimating(true);
    try {
      const titles = selectedTodos.map((id) => {
        const todo = allTodos.find((t: any) => t.id === id);
        return todo?.title || "";
      });
      const result = await estimateDifficulty.mutateAsync(titles);
      const diffMap: Record<string, string> = {};
      const evalMap: Record<string, any> = {};
      result.results.forEach((r: any, i: number) => {
        // Fallback default levels if not fully returned
        const evalObj = r.evaluation || {
          cognitive_level: 2,
          willpower_level: 2,
          duration_level: 2,
          impact_level: 2
        };
        
        // 1. Calculate XP score using the script formula (not LLM calculation)
        const pts = calculateXpFrom4D(evalObj);
        
        // 2. Classify difficulty level string based on score bounds
        const diff = pts < 20 ? "easy" : pts < 40 ? "medium" : "hard";
        diffMap[selectedTodos[i]] = diff;
        
        // 3. Save all 4D dimensions to evalMap
        evalMap[selectedTodos[i]] = {
          cognitive_level: Number(evalObj.cognitive_level) || 2,
          willpower_level: Number(evalObj.willpower_level) || 2,
          duration_level: Number(evalObj.duration_level) || 2,
          impact_level: Number(evalObj.impact_level) || 2,
          awarded_xp: pts,
          difficulty: diff,
          category: r.category || "自律",
          attribute_tags: r.attribute_tags || ["专注"],
          ai_encouragement: r.ai_encouragement || "",
        };
      });
      setEstimatedDifficulties(diffMap);
      setEstimatedEvaluations(evalMap);
      setAdjustMode(false);
    } catch (err) {
      console.error("Auto estimate error:", err);
      setAdjustMode(true);
    } finally {
      setIsEstimating(false);
    }
  };

  const getDifficulty = (todoId: string) => {
    return manualDifficulties[todoId] || estimatedDifficulties[todoId] || "medium";
  };

  const [batchError, setBatchError] = useState("");
  const [batchTotal, setBatchTotal] = useState(0);
  const handleConfirmAdd = async () => {
    setBatchError("");
    setBatchTotal(selectedTodos.length);
    try {
      for (const todoId of selectedTodos) {
        const eval4d = POINTS ? estimatedEvaluations[todoId] : undefined;
        const manualPoints = POINTS && manualDifficulties[todoId] ? parseInt(manualDifficulties[todoId]) : null;
        const pts = manualPoints ?? eval4d?.awarded_xp ?? 20;
        await addToToday.mutateAsync({
          todo_id: todoId,
          difficulty: pts >= 40 ? "hard" : pts >= 20 ? "medium" : "easy",
          base_points: pts,
          metadata: eval4d || {},
        });
        setSelectedTodos(previous => previous.filter(id => id !== todoId));
      }
      setAddDialogOpen(false);
      setManualDifficulties({});
      setSelectedTodos([]);
      setAdjustMode(false);
      toast({ title: lang === "zh" ? "已添加到今天" : "Added to today" });
    } catch (err: any) {
      setBatchError(t("未完成的任务仍已选中，可再次提交", "Remaining tasks are selected. Submit again.") + " · " + err.message);
      throw err;
    } finally {
      setBatchTotal(0);
    }
  };

  const pastGroups = useMemo(
    () => groupPastDailyTasksByDate(pastTasks, todayStr),
    [pastTasks, todayStr],
  );

  const [completionStatus, setCompletionStatus] = useState<Record<string, { saving: boolean; desired: boolean; error?: string }>>({});
  const writeCompletion = async (id: string, desired: boolean) => {
    if (completionStatus[id]?.saving) return;
    setCompletionStatus(previous => ({ ...previous, [id]: { saving: true, desired } }));
    try {
      await completeTask.mutateAsync({ id, is_completed: desired });
      setCompletionStatus(previous => { const next = { ...previous }; delete next[id]; return next; });
    } catch (error) {
      setCompletionStatus(previous => ({ ...previous, [id]: { saving: false, desired, error: error instanceof Error ? error.message : String(error) } }));
    }
  };
  const completionFeedback = (id: string) => {
    const status = completionStatus[id];
    if (!status) return null;
    return status.saving ? <span role="status" className="text-xs text-muted-foreground">{t("保存中", "Saving")}</span>
      : <span role="alert" className="text-xs text-destructive">{status.error} <Button size="sm" variant="ghost" onClick={() => void writeCompletion(id, status.desired)}>{t("重试", "Retry")}</Button></span>;
  };

  const handleComplete = (task: any) => {
    const isNowCompleted = !task.is_completed;
    // Optimistic UI via useCompleteDailyTask.onMutate — same pattern as Todos
    void writeCompletion(task.id, isNowCompleted);

    if (POINTS && isNowCompleted) {
      const newCompletedCount = todayTasks.filter((t: any) => (t.id === task.id ? true : t.is_completed)).length;
      const newProgressPct = totalCount > 0 ? (newCompletedCount / totalCount) * 100 : 0;

      if (totalCount > 0 && newCompletedCount === totalCount && totalCount >= 2) {
        setRewardTier("gold");
      } else if (newCompletedCount >= 1 && newProgressPct >= 80) {
        setRewardTier("gold");
      } else if (newCompletedCount === 1 && totalCount > 1) {
        setRewardTier("silver");
      }
    }
  };

  const handleCompletePast = (task: any) => {
    if (task.is_completed) return;
    void writeCompletion(task.id, true);
  };

  const handleMovePastToToday = async (task: any) => {
    try {
      await moveDailyTaskToToday.mutateAsync(task.id);
    } catch (err: any) {
      toast({
        title: t("移入今日失败", "Could not move to today"),
        description: err.message,
        variant: "destructive",
      });
    }
  };

  const handleRemove = (id: string) => {
    removeFromToday.mutate(id);
  };

  const handleSaveTodo = async (id: string, values: { title: string; detail: string | null; estimated_minutes: number }) => {
    try {
      await updateTodo.mutateAsync({ id, ...values });
      toast({ title: t("已更新待办", "Task updated") });
    } catch (error) {
      toast({ title: t("保存失败", "Save failed"), description: error instanceof Error ? error.message : String(error), variant: "destructive" });
      throw error;
    }
  };

  const handleSaveProjectTask = async (taskId: string, projectId: string, values: { title: string; detail: string | null; estimated_minutes: number }) => {
    try {
      await updateProjectTask.mutateAsync({
        id: taskId,
        project_id: projectId,
        title: values.title,
        description: values.detail,
        estimated_minutes: values.estimated_minutes,
      });
      toast({ title: t("已更新项目任务", "Project task updated") });
    } catch (error) {
      toast({ title: t("保存失败", "Save failed"), description: error instanceof Error ? error.message : String(error), variant: "destructive" });
      throw error;
    }
  };

  const streak = userPoints?.current_streak || 0;
  const totalPts = userPoints?.total_points || 0;
  const bestStreak = userPoints?.best_streak || 0;

  // ============ Live Estimates & Real-time Calculations ============
  const { completed_base_sum, total_base_sum } = useMemo(() => {
    let completedSum = 0;
    let totalSum = 0;
    todayTasks.forEach((t: any) => {
      const pts = t.base_points || 20;
      totalSum += pts;
      if (t.is_completed) {
        completedSum += pts;
      }
    });
    return { completed_base_sum: completedSum, total_base_sum: totalSum };
  }, [todayTasks]);

  const { groupedTasks, ungroupedTasks } = useMemo(() => {
    const groups: { [key: string]: { parent: any; tasks: any[] } } = {};
    const ungrouped: any[] = [];
    
    todayTasks.forEach((task: any) => {
      const todo = task.todos;
      if (todo?.parent_id) {
        if (!groups[todo.parent_id]) {
          const parent = allTodos.find((p: any) => p.id === todo.parent_id);
          groups[todo.parent_id] = { parent, tasks: [] };
        }
        groups[todo.parent_id].tasks.push(task);
      } else {
        ungrouped.push(task);
      }
    });
    
    return {
      groupedTasks: Object.values(groups),
      ungroupedTasks: ungrouped,
    };
  }, [todayTasks, allTodos]);

  const taskSections = useMemo(
    () => orderTodayTaskSections(groupedTasks, ungroupedTasks),
    [groupedTasks, ungroupedTasks],
  );

  const livePct = totalCount > 0 ? completedCount / totalCount : 0;
  
  // Current completion bonus: pct >= 0.8 ? 50 : completedCount >= 1 ? 15 : 0
  const liveCompletionBonus = livePct >= 0.8 || livePct === 1 ? 50 : completedCount >= 1 ? 15 : 0;
  
  // Current multiplier based on current streak
  const liveStreakMult = streak >= 30 ? 3 : streak >= 14 ? 2 : streak >= 7 ? 1.5 : 1;
  
  // Settle multiplier based on next streak
  const nextStreak = completedCount > 0 ? streak + 1 : 0;
  const nextStreakMult = nextStreak >= 30 ? 3 : nextStreak >= 14 ? 2 : nextStreak >= 7 ? 1.5 : 1;

  // 今日已赚得 (Earned Today So Far)
  const earnedTodaySoFar = Math.round((completed_base_sum + liveCompletionBonus) * liveStreakMult);

  // 今日将结算 (Estimated Total Today if settled as-is)
  const estimatedTotalToday = Math.round((completed_base_sum + liveCompletionBonus) * nextStreakMult);

  // Potential total if fully completed (100% completion bonus = 50 XP)
  const potentialTotalToday = Math.round((total_base_sum + (totalCount > 0 ? 50 : 0)) * nextStreakMult);

  const renderTaskRow = (task: any, i: number = 0) => {
    const diff = task.difficulty || "medium";
    const cfg = DIFFICULTY_CONFIG[diff as keyof typeof DIFFICULTY_CONFIG];
    const meta = task.metadata || {};
    const has4D = meta.cognitive_level != null;
    return (
      <motion.div
        key={task.id} data-search-id={task.id}
        layout="position"
        layoutId={`daily-${task.todo_id || task.id}`}
        transition={motionTokens.transition.reflow}
      >
      <Card
        style={{ ['--i' as any]: i }}
        className={`bg-card border-border shadow-sm transition-[opacity,background-color] duration-sm ease-out ${task.is_completed ? "opacity-60 bg-muted/40" : "hover:shadow-[var(--shadow-raised)]"}`}
      >
        <CardContent className="p-3 px-4">
          <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
            <div className="flex items-center justify-center">
              <Checkbox
                checked={task.is_completed}
                onCheckedChange={() => handleComplete(task)}
                aria-label={task.todos?.title || t("完成任务", "Complete task")}
                className="accent-[hsl(var(--cat-orange))]"
              />
                {completionFeedback(task.id)}
            </div>
            <div className="flex-1 min-w-0">
              <TaskContentEditor
                item={{
                  id: task.todo_id,
                  title: task.todos?.title || t("未知任务", "Unknown task"),
                  detail: task.todos?.detail,
                  estimated_minutes: task.todos?.estimated_minutes,
                }}
                onSave={(values) => handleSaveTodo(task.todo_id, values)}
                textClassName={`text-sm font-medium ${task.is_completed ? "line-through text-muted-foreground" : "text-foreground"}`}
              />
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <TaskTimeEstimate minutes={task.todos?.estimated_minutes} />
                {task.todos?.detail && (
                  <Paragraph className="min-w-0 basis-full truncate text-xs text-muted-foreground sm:basis-auto sm:flex-1 sm:border-l sm:border-border sm:pl-3">{task.todos.detail}</Paragraph>
                )}
              </div>
              {POINTS && has4D && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {(meta.attribute_tags || []).map((tag: string) => (
                    <Badge key={tag} variant="outline" className="text-[11px] px-1.5 py-0 bg-muted text-muted-foreground border-border rounded">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
              {POINTS && has4D && meta.ai_encouragement && (
                <Paragraph className="text-[11px] mt-1 italic text-muted-foreground">{meta.ai_encouragement}</Paragraph>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
              {POINTS && has4D && (
                <div className="flex gap-1 mr-1 hidden md:flex">
                  <Badge variant="outline" className="text-[11px] px-1 py-0 bg-cat-blue-bg text-cat-blue border-cat-blue/30">
                    L{meta.cognitive_level}
                  </Badge>
                  <Badge variant="outline" className="text-[11px] px-1 py-0 bg-cat-purple-bg text-cat-purple border-cat-purple/30">
                    L{meta.willpower_level}
                  </Badge>
                </div>
              )}

              {POINTS && (() => {
                const pts = task.base_points || cfg?.points || 20;
                const badgeColor =
                  pts < 20
                    ? "bg-cat-green-bg text-cat-green border-cat-green/30"
                    : pts < 40
                    ? "bg-cat-blue-bg text-cat-blue border-cat-blue/30"
                    : "bg-cat-red-bg text-cat-red border-cat-red/30";
                return (
                  <Badge variant="outline" className={`text-xs font-semibold px-2 py-0.5 rounded-full border shrink-0 ${badgeColor}`}>
                    +{pts} XP
                  </Badge>
                );
              })()}

              {POINTS && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("调整分值", "Adjust score")}
                  className="h-7 w-7 text-muted-foreground hover:text-cat-orange hover:bg-muted/50 rounded-md shrink-0"
                  onClick={() => {
                    if (adjustingTaskId === task.id) {
                      setAdjustingTaskId(null);
                    } else {
                      setAdjustingTaskId(task.id);
                      setAdjustingPoints(task.base_points || cfg?.points || 20);
                      setAdjustingFeedback(task.metadata?.feedback || "");
                    }
                  }}
                >
                  <Sliders className="h-3.5 w-3.5" />
                </Button>
              )}

              {getTaskDisplayDate(task) && (
                <span
                  className="shrink-0 font-mono-data text-[11px] text-muted-foreground"
                  title={`${t("原计划日期", "Originally planned")} ${getTaskDisplayDate(task)}`}
                >
                  {formatTaskDateLabel(getTaskDisplayDate(task))}
                </span>
              )}

              <Button
                variant="ghost" size="icon"
                title={t("移出今天", "Remove from today")}
                aria-label={t(`移出今天：${task.todos?.title ?? ""}`, `Remove from today: ${task.todos?.title ?? ""}`)}
                className="h-11 w-11 shrink-0 text-muted-foreground"
                onClick={() => handleRemove(task.id)}
              >
                <CalendarMinus size={16} />
              </Button>
            </div>
          </div>

          {POINTS && adjustingTaskId === task.id && (
            <div className="mt-3 p-3 bg-muted/40 border border-border rounded-lg space-y-3 relative z-10 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">
                  {t("调整分值", "Adjust Score")}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-md border-border bg-card hover:bg-muted/40"
                    onClick={() => setAdjustingPoints((prev) => Math.max(5, prev - 5))}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-sm font-bold text-foreground min-w-[32px] text-center" style={{ fontFamily: "JetBrains Mono, monospace" }}>
                    {adjustingPoints}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-md border-border bg-card hover:bg-muted/40"
                    onClick={() => setAdjustingPoints((prev) => Math.min(1000, prev + 5))}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              
              <div className="space-y-1">
                <Label htmlFor="todo-adjust-feedback" className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  {t("为什么不合理？ (可选)", "Why is it unreasonable? (Optional)")}
                </Label>
                <Input
                  id="todo-adjust-feedback"
                  value={adjustingFeedback}
                  onChange={(e) => setAdjustingFeedback(e.target.value)}
                  placeholder={t("例如：实际耗时更长 / 任务难度较高", "E.g., Took more effort / High cognitive load")}
                  className="h-8 text-xs bg-card border-border focus-visible:ring-1 focus-visible:ring-[hsl(var(--cat-orange))]"
                />
              </div>

              <div className="flex justify-end gap-1.5 pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setAdjustingTaskId(null)}
                >
                  {t("取消", "Cancel")}
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-xs bg-[hsl(var(--cat-orange))] hover:bg-[hsl(var(--cat-orange))] text-white font-medium"
                  onClick={async () => {
                    try {
                      await completeTask.mutateAsync({
                        id: task.id,
                        base_points: adjustingPoints,
                        metadata: {
                          ...meta,
                          feedback: adjustingFeedback,
                        },
                      });
                      setAdjustingTaskId(null);
                      toast({ title: t("分值调整成功", "Score updated successfully") });
                    } catch (err: any) {
                      toast({ title: t("调整失败", "Failed to adjust"), description: err.message, variant: "destructive" });
                    }
                  }}
                >
                  {t("确定", "Confirm")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      </motion.div>
    );
  };

  const renderTodoGroup = (group: (typeof groupedTasks)[number]) => (
    <Card key={group.parent?.id || group.tasks[0]?.todos?.parent_id} className="bg-card border-border overflow-hidden shadow-sm">
      <div className="bg-muted/30 border-b border-border px-4 py-2.5 flex items-center justify-between">
        <Heading as="h3" className="font-bold text-foreground flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-cat-orange" />
          {group.parent ? (
            <TaskContentEditor
              item={{
                id: group.parent.id,
                title: group.parent.title,
                detail: group.parent.detail,
                estimated_minutes: group.parent.estimated_minutes,
              }}
              onSave={(values) => handleSaveTodo(group.parent.id, values)}
              textClassName="font-bold text-foreground"
              triggerClassName="max-w-full"
            />
          ) : t("未知主任务", "Unknown Project")}
        </Heading>
        <Badge variant="outline" className="bg-card text-xs border-border">
          {group.tasks.filter((task) => task.is_completed).length} / {group.tasks.length}
        </Badge>
      </div>
      <div className="space-y-2 bg-muted/20 p-2">
        {group.tasks.map((task: any, index: number) => renderTaskRow(task, index))}
      </div>
    </Card>
  );



  const pickTasksBody = (
    <>
            <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
              <label htmlFor="today-temp-title" className="text-sm font-medium text-foreground">{t("新任务", "New")}</label>
              <input
                id="today-temp-title"
                value={tempTaskTitle}
                onChange={(e) => setTempTaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddTempTask().catch(() => undefined);
                  }
                }}
                placeholder={t("想到什么就先记下来…", "Just type what comes to mind…")}
                className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-card-foreground"
              />
              <ArcScope>
                <SegmentedControl
                  className="even-segments importance-segments"
                  label={t("重要程度", "Importance")}
                  value={tempTaskImportance}
                  onValueChange={setTempTaskImportance}
                  options={[
                    { value: "紧急", label: "", accessory: <><span className="inline-block h-1.5 w-1.5 rounded-full bg-cat-red" />{t("紧急", "Urgent")}</> },
                    { value: "重要", label: "", accessory: <><span className="inline-block h-1.5 w-1.5 rounded-full bg-cat-orange" />{t("重要", "Important")}</> },
                    { value: "普通", label: "", accessory: <><span className="inline-block h-1.5 w-1.5 rounded-full bg-cat-blue" />{t("普通", "Normal")}</> },
                    { value: "低优先", label: "", accessory: <><span className="inline-block h-1.5 w-1.5 rounded-full bg-muted-foreground" />{t("低优先", "Low")}</> },
                  ]}
                />
              </ArcScope>
              <div className="flex items-center gap-2">
                <CategoryField
                  value={tempTaskCategory}
                  onChange={setTempTaskCategory}
                  categories={categoryOptions}
                  placeholder={t("选分类，或自己写", "Pick or type a category")}
                />
                <ActionButton
                  label={t("新建", "Create")}
                  pendingLabel={t("新建中…", "Creating…")}
                  successLabel={t("已新建", "Created")}
                  onAction={handleAddTempTask}
                  onActionError={() => undefined}
                  disabled={isAddingTemp || !tempTaskTitle.trim()}
                  className="shrink-0"
                />
              </div>
              <Paragraph className="text-xs text-muted-foreground">
                {t("会同步写入“代办仓库”，并自动选中加入今天。", "Will be saved to To-Dos and auto-selected for today.")}
              </Paragraph>
            </div>

              <div className="space-y-1">
                {displayTodos.length === 0 ? (
                  <Paragraph className="text-sm text-center py-4" style={{ color: "hsl(var(--muted-foreground))" }}>
                    {t("所有待办都已完成或已添加", "All to-dos are done or already added")}
                  </Paragraph>
                ) : (
                  displayTodos.map((todo: any) => (
                    <label
                      key={todo.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-press ${selectedTodos.includes(todo.id) ? "bg-muted" : "hover:bg-muted/60"}`}
                    >
                      <input
                        type="checkbox"
                        disabled={batchTotal > 0} checked={selectedTodos.includes(todo.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedTodos([...selectedTodos, todo.id]);
                          } else {
                            setSelectedTodos(selectedTodos.filter((id) => id !== todo.id));
                          }
                        }}
                        className="h-4 w-4 rounded border-border accent-[hsl(var(--primary))]"
                      />
                      <div className="flex-1 flex flex-col justify-center min-w-0 pr-2">
                        <span className="text-sm font-medium text-foreground">
                          {(() => {
                            if (todo.parent_id) {
                              const parent = allTodos.find((p: any) => p.id === todo.parent_id);
                              return parent ? `${parent.title} > ${todo.title}` : todo.title;
                            }
                            return todo.title;
                          })()}
                        </span>
                        {todo.kind === "routine" && (
                          <span className="text-[11px] text-muted-foreground">{t("例行", "Routine")}</span>
                        )}
                        
                        {/* 4D dimensions details display */}
                        {POINTS && selectedTodos.includes(todo.id) && estimatedEvaluations[todo.id] && (
                          <div className="mt-1.5 flex flex-wrap gap-1 items-center animate-in fade-in duration-200">
                            <span className="text-[9px] bg-cat-blue-bg text-cat-blue px-1 py-0.2 rounded border border-cat-blue/30 font-semibold">
                              脑力 L{estimatedEvaluations[todo.id].cognitive_level || 1}
                            </span>
                            <span className="text-[9px] bg-cat-purple-bg text-cat-purple px-1 py-0.2 rounded border border-cat-purple/30 font-semibold">
                              意志 L{estimatedEvaluations[todo.id].willpower_level || 1}
                            </span>
                            <span className="text-[9px] bg-cat-yellow-bg text-cat-yellow px-1 py-0.2 rounded border border-cat-yellow/30 font-semibold">
                              时间 L{estimatedEvaluations[todo.id].duration_level || 1}
                            </span>
                            <span className="text-[9px] bg-cat-red-bg text-cat-red px-1 py-0.2 rounded border border-cat-red/30 font-semibold">
                              价值 L{estimatedEvaluations[todo.id].impact_level || 1}
                            </span>
                            {estimatedEvaluations[todo.id].category && (
                              <span className="text-[9px] bg-muted/40 text-muted-foreground px-1 py-0.2 rounded border border-border font-semibold">
                                {estimatedEvaluations[todo.id].category}
                              </span>
                            )}
                          </div>
                        )}
                        {POINTS && selectedTodos.includes(todo.id) && estimatedEvaluations[todo.id]?.ai_encouragement && (
                          <Paragraph className="text-[9px] mt-1 italic text-muted-foreground leading-snug">
                            "{estimatedEvaluations[todo.id].ai_encouragement}"
                          </Paragraph>
                        )}
                      </div>
                      {POINTS && selectedTodos.includes(todo.id) && (
                        <div className="shrink-0 animate-in fade-in duration-200">
                          {!adjustMode && estimatedDifficulties[todo.id] && estimatedEvaluations[todo.id] ? (() => {
                            const pts = estimatedEvaluations[todo.id].awarded_xp || 20;
                            const badgeColor =
                              pts < 20
                                ? "bg-cat-green-bg text-cat-green border-cat-green/30"
                                : pts < 40
                                ? "bg-cat-blue-bg text-cat-blue border-cat-blue/30"
                                : "bg-cat-red-bg text-cat-red border-cat-red/30";
                            return (
                              <Badge variant="outline" className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${badgeColor}`}>
                                +{pts} XP
                              </Badge>
                            );
                          })() : (
                            <div className="flex items-center gap-1 shrink-0 bg-muted/40 p-0.5 rounded-md border border-border">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-foreground hover:bg-muted/40 rounded"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const currentPoints = manualDifficulties[todo.id]
                                    ? parseInt(manualDifficulties[todo.id])
                                    : (estimatedEvaluations[todo.id]?.awarded_xp || 20);
                                  const newPoints = Math.max(5, currentPoints - 5);
                                  setManualDifficulties({ ...manualDifficulties, [todo.id]: newPoints.toString() });
                                }}
                              >
                                <Minus className="h-3 w-3" />
                              </Button>
                              <span className="text-xs font-bold text-foreground min-w-[20px] text-center" style={{ fontFamily: "JetBrains Mono, monospace" }}>
                                {manualDifficulties[todo.id]
                                  ? manualDifficulties[todo.id]
                                  : (estimatedEvaluations[todo.id]?.awarded_xp || 20)}
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-foreground hover:bg-muted/40 rounded"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const currentPoints = manualDifficulties[todo.id]
                                    ? parseInt(manualDifficulties[todo.id])
                                    : (estimatedEvaluations[todo.id]?.awarded_xp || 20);
                                  const newPoints = Math.min(1000, currentPoints + 5);
                                  setManualDifficulties({ ...manualDifficulties, [todo.id]: newPoints.toString() });
                                }}
                              >
                                <Plus className="h-3 w-3" />
                              </Button>
                              <span className="text-[11px] font-bold text-muted-foreground mr-1 shrink-0">XP</span>
                            </div>
                          )}
                        </div>
                      )}
                    </label>
                  ))
                )}
              </div>
    </>
  );

  // Pinned under the sheet body via BottomSheet's footer slot, so it never floats over the list.
  const pickFooter = selectedTodos.length === 0 ? null : (
    <div className="flex items-center gap-2">
      {batchError && <span role="alert" className="text-xs text-destructive">{batchError}</span>}
      {batchTotal > 0 && <span role="status">{batchTotal - selectedTodos.length}/{batchTotal}</span>}
      <span className="text-sm text-muted-foreground">{t(`已选 ${selectedTodos.length}`, `${selectedTodos.length} selected`)}</span>
      {POINTS && !adjustMode && Object.keys(estimatedDifficulties).length === 0 && (
        <Button variant="secondary" size="sm" onClick={handleAutoEstimate} disabled={isEstimating}>
          {isEstimating ? (
            <><Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />{t("评估中...", "Estimating...")}</>
          ) : (
            <><Sparkles className="mr-1 h-3.5 w-3.5" />{t("AI 自动评估", "Auto Estimate")}</>
          )}
        </Button>
      )}
      {POINTS && !adjustMode && Object.keys(estimatedDifficulties).length > 0 && (
        <Button variant="secondary" size="sm" onClick={() => setAdjustMode(true)}>
          <Zap className="mr-1 h-3.5 w-3.5" />{t("调整难度", "Adjust")}
        </Button>
      )}
      <ActionButton
        label={t("完成", "Done")}
        pendingLabel={t("加入今天…", "Adding…")}
        successLabel={t("已加入", "Added")}
        onAction={handleConfirmAdd}
        onActionError={() => undefined}
        className="ml-auto shrink-0"
      />
    </div>
  );

  return (
    <AppLayout title={t("今日待办", "Today's Todo")} titleAdornment={<ShareCardTrigger module="todo" />} compactHeader description={t("今天，把精力放在这几件事上。", "Give today's priorities your attention.")} concept={totalCount + todayHabits.length > 0 ? moduleFigure.today : undefined}>
      <LayoutGroup>
      <div className="space-y-5">

        {POINTS && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { icon: Flame, value: streak, suffix: t("天", "d"), label: t("连续", "Streak") },
              { icon: Star, value: totalPts, suffix: "", label: t("积分", "Points") },
              { icon: Trophy, value: bestStreak, suffix: t("天", "d"), label: t("最长", "Best") },
            ].map(({ icon: Icon, value, suffix, label }) => (
              <div
                key={label}
                className="flex items-center gap-1.5 bg-card border border-border rounded-full px-2.5 py-1 shadow-sm"
              >
                <Icon className="h-3.5 w-3.5 text-cat-orange" />
                <span className="text-xs font-bold text-foreground font-mono-data">
                  {value}{suffix}
                </span>
                <span className="text-[11px]" style={{ color: "hsl(var(--muted-foreground))" }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
        )}

        {/* Progress and remaining time share a single, responsive overview. */}
        <section aria-label={t("今日概览", "Today's overview")} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-4 rounded-lg border border-border bg-card p-4 min-[360px]:grid-cols-[auto_minmax(0,1fr)_auto] lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.4fr)_auto] lg:gap-x-5 lg:p-5">
          {timeLoading || timeIncomplete ? <div aria-hidden="true" className="h-[72px] w-[72px]" /> : <CircularProgress value={progressPct} size={72} />}
          <div className="flex min-h-[3.75rem] min-w-0 flex-col justify-center">
            <Paragraph className="text-sm font-medium tabular-nums text-foreground">
              {timeLoading || timeIncomplete ? "—" : `${completedCount} / ${totalCount}`} {t("已完成", "completed")}
            </Paragraph>
            <Paragraph className="text-xs mt-0.5" style={{ color: "hsl(var(--muted-foreground))" }}>
              {timeLoading || timeIncomplete ? remainingTimeHint : totalCount === 0
                ? t("今天还没有任务，快去添加吧！", "No tasks yet — add some!")
                : completedCount === totalCount && totalCount > 0
                  ? t("全部完成！太棒了！", "All done! Amazing!")
                  : t("继续加油！", "Keep going!")}
            </Paragraph>
          </div>
          <div className="col-span-full row-start-2 border-t border-border pt-4 lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0" role="status" aria-live="polite" aria-atomic="true">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("剩余预计用时", "Estimated time remaining")}
            </p>
            <p className="mt-1.5 text-xl font-semibold leading-tight tracking-tight text-foreground tabular-nums sm:text-2xl">
              {remainingTimeLabel}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {remainingTimeHint}
            </p>
          </div>
          <div className="col-span-full row-start-3 flex items-center justify-end gap-2 min-[360px]:col-span-1 min-[360px]:col-start-3 min-[360px]:row-start-1 min-[360px]:min-w-[8.25rem] lg:col-start-4">
            <Button onClick={() => handleAddDialogOpen(true)}>
              <Plus className="mr-1 h-4 w-4" />{t("添加任务", "Add Tasks")}
            </Button>
          </div>
          <BottomSheet
            open={addDialogOpen}
            onOpenChange={handleAddDialogOpen}
            title={t("选择今日任务", "Pick Today's Tasks")}
            detents={[0.78, 0.94]}
            initialDetent={1}
            className="arc-runtime"
            closeLabel={t("关闭", "Close")}
            footer={pickFooter}
          >
            <fieldset disabled={batchTotal > 0}>{pickTasksBody}</fieldset>
          </BottomSheet>
        </section>

        <HabitWidgetStack
          habits={todayHabits}
          logs={habitLogs}
          today={todayStr}
          onChange={(todoId, patch) => upsertHabitLog.mutate({ todoId, logDate: todayStr, ...patch })}
        />

        {projectQuery.error && <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
          {t("项目任务暂时无法读取", "Project tasks could not be loaded")}
          <Button variant="ghost" size="sm" onClick={() => void projectQuery.refetch()}>{t("重试", "Retry")}</Button>
        </div>}
        {orderedProjectGroups.map(([projectId, tasks]) => <section key={projectId} aria-label={t(`来自项目 · ${tasks[0].projects.name}`, `From project · ${tasks[0].projects.name}`)} className="rounded-lg border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <FolderOpen size={16} className="text-muted-foreground" />
            <Heading as="h2" className="text-sm font-medium">{t(`来自项目 · ${tasks[0].projects.name}`, `From project · ${tasks[0].projects.name}`)}</Heading>
            <span className="ml-auto text-xs tabular-nums text-muted-foreground">{tasks.length}</span>
          </div>
          <ul className="divide-y divide-border px-4">
            {sortTasksCompletedLast(tasks.map((task) => ({ ...task, is_completed: task.status === "done" }))).map(task => {
              const done = task.status === "done";
              const busy = projectAction.isPending && projectAction.variables?.id === task.id;
              const identity = { id: task.id, projectId: task.project_id };
              return <li key={task.id} className="flex min-h-16 items-center gap-3 py-2">
                <Checkbox checked={done} disabled={busy} aria-label={t(`完成${task.title}`, `Complete ${task.title}`)}
                  onCheckedChange={() => projectAction.mutate({ ...identity, action: done ? "reopen" : "complete" })} />
                <div className="min-w-0 flex-1">
                  <TaskContentEditor
                    destination="project"
                    item={{ id: task.id, title: task.title, detail: task.description, estimated_minutes: task.estimated_minutes }}
                    onSave={(values) => handleSaveProjectTask(task.id, task.project_id, values)}
                    triggerClassName="w-full break-words"
                    textClassName={`break-words text-sm font-medium motion-safe:transition-colors ${done ? "text-muted-foreground line-through" : "text-foreground"}`}
                  />
                  <div className={`mt-1 ${done ? "opacity-60" : ""}`}>
                    <TaskTimeEstimate minutes={task.estimated_minutes} />
                  </div>
                </div>
                <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 text-muted-foreground" disabled={busy}
                  title={t("移出今天", "Remove from today")} aria-label={t(`移出今天：${task.title}`, `Remove from today: ${task.title}`)}
                  onClick={() => projectAction.mutate({ ...identity, action: "remove" })}><CalendarMinus size={16} /></Button>
              </li>;
            })}
          </ul>
        </section>)}
        {/* Task List */}
        {(tasksLoading || showTodayWait || tasksError) && <CollectionFeedback loading={!tasksError && showTodayWait} error={tasksError} retry={reloadTasks}>{null}</CollectionFeedback>}
        {totalCount === 0 && !tasksLoading && !showTodayWait && !tasksError && todayHabits.length === 0 && !projectQuery.isLoading && !projectQuery.error ? (
          <CollectionFeedback loading={todosLoading} error={tasksError || todosError} retry={() => { void reloadTasks?.(); void reloadTodos?.(); }}>
          <EmptyState figure={moduleFigure.today} title={t("今天的留白，由你安排", "Make room for today")}
            hint={t("从待办里挑几件事，放进今天的计划。", "Choose a few tasks to focus on today.")}
            action={<Button onClick={() => setAddDialogOpen(true)}>{t("安排今天", "Plan today")}</Button>} />
          </CollectionFeedback>
        ) : (
          <div className="space-y-4">
            {taskSections.activeGroups.map(renderTodoGroup)}

            {taskSections.activeTasks.length > 0 && (
              <div className="space-y-2">
                {taskSections.activeTasks.map((task: any, i: number) => renderTaskRow(task, i))}
              </div>
            )}

            {taskSections.completedGroups.map(renderTodoGroup)}

            {taskSections.completedTasks.length > 0 && (
              <div className="space-y-2">
                {taskSections.completedTasks.map((task: any, i: number) => renderTaskRow(task, i))}
              </div>
            )}
          </div>
        )}

        {requestedTask && requestedDay && requestedDay !== todayStr && !pastLoading && !pastTasks.some(task=>task.id === requestedTask) && <PastTaskSearchResult id={requestedTask} />}
        {(pastError || showPastWait) && <CollectionFeedback loading={!pastError && showPastWait} error={pastError} errorTitle={t("往期任务读取失败", "Past tasks could not be loaded")} retry={reloadPast}>{null}</CollectionFeedback>}
        {pastTasks.length > 0 && (
          <Collapsible defaultOpen={pastTasks.some(task => task.id === requestedTask)}>
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                className="group h-auto w-full justify-between rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground"
              >
                <span className="flex items-center gap-2">
                  {t("往期未完成", "Leftover from past days")}
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-destructive" />
                  <span className="font-mono-data text-xs tabular-nums text-foreground">{pastTasks.length}</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-data-[state=open]:rotate-180" />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="flex flex-col gap-5 pt-5">
                {pastGroups.map((group) => (
                  <section key={group.date} className="flex flex-col gap-2">
                    <Heading as="h3" className="px-1 text-xs font-medium text-muted-foreground">
                      {t(PAST_DATE_LABELS[group.label].zh, PAST_DATE_LABELS[group.label].en)}
                    </Heading>
                    {group.tasks.map((task: any) => (
                      <motion.div key={task.id} data-search-id={task.id} layout="position" layoutId={`daily-${task.todo_id || task.id}`} transition={motionTokens.transition.reflow}>
                      <Card className="bg-card border-border shadow-sm">
                        <CardContent className="p-3 px-4">
                          <div className="flex items-center gap-3">
                            <Checkbox
                              checked={false}
                              onCheckedChange={() => handleCompletePast(task)}
                              aria-label={task.todos?.title || t("完成任务", "Complete task")}
                            />
                {completionFeedback(task.id)}
                            <div className="min-w-0 flex-1">
                              <TaskContentEditor
                                item={{
                                  id: task.todo_id,
                                  title: task.todos?.title || t("未知任务", "Unknown task"),
                                  detail: task.todos?.detail,
                                  estimated_minutes: task.todos?.estimated_minutes,
                                }}
                                onSave={(values) => handleSaveTodo(task.todo_id, values)}
                                textClassName="text-sm font-medium text-foreground"
                              />
                              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                                <TaskTimeEstimate minutes={task.todos?.estimated_minutes} />
                                {task.todos?.detail && (
                                  <Paragraph className="min-w-0 basis-full truncate text-xs text-muted-foreground sm:basis-auto sm:flex-1 sm:border-l sm:border-border sm:pl-3">{task.todos.detail}</Paragraph>
                                )}
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t(
                                `移入今日：${task.todos?.title || "任务"}`,
                                `Move to today: ${task.todos?.title || "task"}`,
                              )}
                              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-cat-orange hover:bg-muted/50"
                              onClick={() => handleMovePastToToday(task)}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                      </motion.div>
                    ))}
                  </section>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )}

        {/* Live Earnings & Settle Estimate Card */}
        {POINTS && (
        <Card className="overflow-hidden border-border bg-gradient-to-br from-[hsl(var(--card))] via-[hsl(var(--background))] to-[hsl(var(--muted))] dark:from-[hsl(var(--card))] dark:via-[hsl(var(--background))] dark:to-[hsl(var(--muted))] shadow-sm relative">
          <div className="absolute top-0 right-0 p-3 opacity-[0.08]">
            <Sparkles className="h-20 w-20 text-cat-orange" />
          </div>
          <CardContent className="p-4 relative z-10">
            <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-3">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-cat-orange" />
                <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                  {t("今日积分结算看板", "Today's Settlement Board")}
                </span>
              </div>
              <Badge variant="outline" className="bg-cat-orange-bg text-cat-orange border-cat-orange/25 text-[11px] py-0.5 px-2 font-mono font-semibold">
                {t("结算时间: 00:00 (自动)", "Settle: 00:00 (Auto)")}
              </Badge>
            </div>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground block font-medium uppercase tracking-wide">
                  {t("今日已赚得", "Earned Today So Far")}
                </span>
                <span className="text-2xl font-black text-cat-orange block font-mono leading-none tracking-tight">
                  {earnedTodaySoFar} <span className="text-xs font-bold text-muted-foreground">XP</span>
                </span>
                <span className="text-[9px] text-muted-foreground block leading-relaxed">
                  {t(`基础 ${completed_base_sum} + 完成奖 ${liveCompletionBonus}`, `Base ${completed_base_sum} + Bonus ${liveCompletionBonus}`)} (×{liveStreakMult})
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground block font-medium uppercase tracking-wide">
                  {t("今日将结算 (当前状态)", "Estimated Settle (As-Is)")}
                </span>
                <span className="text-2xl font-black text-cat-blue block font-mono leading-none tracking-tight">
                  {estimatedTotalToday} <span className="text-xs font-bold text-muted-foreground">XP</span>
                </span>
                <span className="text-[9px] text-muted-foreground block leading-relaxed">
                  {t(`明日结算时预计获得 (连击 ×${nextStreakMult})`, `Expected at 00:00 (Streak ×${nextStreakMult})`)}
                </span>
              </div>

              <div className="col-span-2 sm:col-span-1 space-y-1 bg-card/50 border border-border/40 rounded-lg p-2.5">
                <span className="text-[11px] text-muted-foreground block font-medium uppercase tracking-wide">
                  {t("完美完成奖励估算", "Perfect Run Potential")}
                </span>
                <span className="text-lg font-bold text-cat-orange block font-mono leading-none tracking-tight">
                  {potentialTotalToday} <span className="text-[11px] font-semibold text-muted-foreground">XP</span>
                </span>
                <span className="text-[9px] text-muted-foreground block leading-relaxed mt-0.5">
                  {t(`若100%完成今日全部任务`, `If 100% completed today's tasks`)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
        )}

        {/* Collapsible: Reward Tiers & Algorithm */}
        {POINTS && (
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" className="w-full justify-between text-xs" style={{ color: "hsl(var(--muted-foreground))" }}>
              {t("积分规则详情", "Points Algorithm Details")}
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Card className="bg-card border-border mt-2 shadow-sm rounded-lg overflow-hidden">
              <CardContent className="p-5 space-y-4 text-xs leading-relaxed text-muted-foreground">
                <div className="border-b border-border/60 pb-3">
                  <h4 className="font-bold text-sm mb-2 text-foreground flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[hsl(var(--cat-orange))]" />
                    {t("日程游戏化 AI 裁判长：四维评估矩阵", "Game Life AI Referee: 4D Evaluation Matrix")}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                    <div className="space-y-1">
                      <Paragraph className="font-semibold text-foreground">{t("1. 认知负荷 (Cognitive Load)", "1. Cognitive Load")}</Paragraph>
                      <ul className="list-disc list-inside pl-1 space-y-0.5 text-[11px] text-muted-foreground">
                        <li><strong>L1:</strong> {t("机械/无脑操作 (如: 倒垃圾, 整理桌面)", "Routine/No-brain (e.g. trash, desk clean)")}</li>
                        <li><strong>L2:</strong> {t("轻度思考 (如: 回复日常邮件, 浏览网页)", "Light thinking (e.g. routine emails, browsing)")}</li>
                        <li><strong>L3:</strong> {t("常规专业技能/需要专注 (如: 编写基础代码)", "Focused work (e.g. writing base code)")}</li>
                        <li><strong>L4:</strong> {t("高强度脑力/复杂逻辑 (如: 架构设计, 读学术论文)", "High cognitive load (e.g. system design, reading papers)")}</li>
                        <li><strong>L5:</strong> {t("未知探索/突破知识盲区 (如: 攻克科研难点)", "Exploration/Zero to one (e.g. research breakthrough)")}</li>
                      </ul>
                    </div>

                    <div className="space-y-1">
                      <Paragraph className="font-semibold text-foreground">{t("2. 意志力消耗 (Willpower & Resistance)", "2. Willpower & Resistance")}</Paragraph>
                      <ul className="list-disc list-inside pl-1 space-y-0.5 text-[11px] text-muted-foreground">
                        <li><strong>L1:</strong> {t("极度享受/娱乐 (如: 玩游戏, 看剧)", "Enjoyable/Entertainment (e.g. games, shows)")}</li>
                        <li><strong>L2:</strong> {t("轻松愉快/有动力 (如: 业余兴趣爱好)", "Pleasurable (e.g. personal hobbies)")}</li>
                        <li><strong>L3:</strong> {t("中性任务 (如: 日常学习, 基础开发)", "Neutral (e.g. routine study, dev tasks)")}</li>
                        <li><strong>L4:</strong> {t("明显拖延倾向/需要咬牙克服 (如: 写枯燥报告)", "Resistance/Requires willpower (e.g. dry reports)")}</li>
                        <li><strong>L5:</strong> {t("极度抗拒/面临重大恐惧 (如: 重大考试复习)", "Extreme anxiety/Deadline stress (e.g. crucial exams)")}</li>
                      </ul>
                    </div>

                    <div className="space-y-1">
                      <Paragraph className="font-semibold text-foreground">{t("3. 时间跨度 (Duration Estimate)", "3. Duration Estimate")}</Paragraph>
                      <ul className="list-disc list-inside pl-1 space-y-0.5 text-[11px] text-muted-foreground">
                        <li><strong>L1:</strong> {t("碎片时间 (< 15分钟) [倍率 0.5]", "Micro-task (< 15m) [Mult 0.5]")}</li>
                        <li><strong>L2:</strong> {t("短时专注 (15 - 45分钟, ~1个番茄钟) [倍率 1.0]", "Short focus (15-45m, ~1 pomodoro) [Mult 1.0]")}</li>
                        <li><strong>L3:</strong> {t("深度工作 (1 - 2小时) [倍率 1.5]", "Deep work (1-2h) [Mult 1.5]")}</li>
                        <li><strong>L4:</strong> {t("半日攻坚 (2 - 4小时) [倍率 2.0]", "Half-day sprint (2-4h) [Mult 2.0]")}</li>
                        <li><strong>L5:</strong> {t("长期战役 (> 4小时) [倍率 3.0]", "Epic battle (> 4h) [Mult 3.0]")}</li>
                      </ul>
                    </div>

                    <div className="space-y-1">
                      <Paragraph className="font-semibold text-foreground">{t("4. 重要性与成长价值 (Impact & Growth)", "4. Impact & Growth")}</Paragraph>
                      <ul className="list-disc list-inside pl-1 space-y-0.5 text-[11px] text-muted-foreground">
                        <li><strong>L1:</strong> {t("琐事，对长期目标无影响", "Trivial tasks, no long-term impact")}</li>
                        <li><strong>L2:</strong> {t("维持生活的必要任务", "Necessary for normal life maintenance")}</li>
                        <li><strong>L3:</strong> {t("稳步积累，对个人技能有增益", "Skill building & regular accumulation")}</li>
                        <li><strong>L4:</strong> {t("核心目标关键节点 [奖励 +10 XP]", "Milestone checkpoint [Bonus +10 XP]")}</li>
                        <li><strong>L5:</strong> {t("改变人生轨迹的里程碑事件 [奖励 +30 XP]", "Life-changing milestone [Bonus +30 XP]")}</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div className="space-y-1 bg-muted/30 p-3 rounded-lg border border-border/60">
                    <Paragraph className="font-bold text-foreground">{t("裁判长算法公式", "Referee XP Formula")}</Paragraph>
                    <Paragraph className="text-[11px] text-muted-foreground">
                      1. <strong>{t("基础分", "Base XP")}</strong> = ({t("认知负荷", "Cognitive")} + {t("意志力消耗", "Willpower")}) × 5<br />
                      2. <strong>{t("时间加权", "Time scaled")}</strong> = {t("基础分", "Base XP")} × {t("时间倍率", "Time multiplier")}<br />
                      3. <strong>{t("最终 XP", "Final XP")}</strong> = Math.round({t("时间加权", "Time scaled")} + {t("成长奖励", "Growth reward")})
                    </Paragraph>
                  </div>
                  
                  <div className="space-y-1 bg-muted/20 p-3 rounded-lg border border-border/60">
                    <Paragraph className="font-semibold text-foreground">{t("完成奖励", "Completion Bonus")}</Paragraph>
                    <Paragraph className="text-[11px] text-muted-foreground">
                      {t("全部完成或完成度 ≥80%：", "All done or progress ≥80%:")} <strong>+50 XP</strong><br />
                      {t("完成度在 0% 到 80% 之间：", "Progress between 0% and 80%:")} <strong>+15 XP</strong>
                    </Paragraph>
                  </div>

                  <div className="space-y-1 bg-muted/20 p-3 rounded-lg border border-border/60">
                    <Paragraph className="font-semibold text-foreground">{t("连续加成 (Streak Mult)", "Streak Multiplier")}</Paragraph>
                    <Paragraph className="text-[11px] text-muted-foreground">
                      {t("连续 1-6 天: ×1.0 倍", "1-6 days: ×1.0")}<br />
                      {t("连续 7-13 天: ×1.5 倍", "7-13 days: ×1.5")}<br />
                      {t("连续 14-29 天: ×2.0 倍", "14-29 days: ×2.0")}<br />
                      {t("连续 30天以上: ×3.0 倍", "30+ days: ×3.0")}
                    </Paragraph>
                  </div>
                </div>
              </CardContent>
            </Card>
          </CollapsibleContent>
        </Collapsible>
        )}
      </div>
      </LayoutGroup>

      {/* Reward Popup */}
      {POINTS && rewardTier && <RewardPopup tier={rewardTier} onClose={() => setRewardTier(null)} />}
    </AppLayout>
  );
}
