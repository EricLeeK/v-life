import { Loader2 as SaveSpinner } from "lucide-react";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { useReadFeedback } from "@/hooks/useReadFeedback";
import { ReadFailure } from "@/components/ui/read-failure";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { AnimatePresence } from "motion/react";
import { useWarehouseProjectTasks } from "@/hooks/useProjectToday";
import { Heading, Paragraph } from "@/components/ui/typography";
import { useState, useRef, useCallback, useMemo, useEffect, useLayoutEffect } from "react";
import { continuityDurationMs, continuousMotionAllowed } from "@/lib/continuity";
import { cssCurve } from "@/lib/motion-tokens";
import { useLocation } from "react-router-dom";
import { useLang } from "@/contexts/LanguageContext";
import { AppLayout } from "@/components/AppLayout";
import { GoalsBall } from "@/components/schedule/GoalsBall";
import { Button } from "@/components/ui/button";
import SegmentedControl from "@/vendor/uiarc/registry/components/segmented-control/segmented-control";
import { Combobox } from "@/vendor/uiarc/registry/components/combobox/combobox";
import { ArcScope } from "@/components/arc/ArcScope";
import { DateField, TimeField } from "@/components/arc/DateField";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import BottomSheet from "@/components/arc/OriginSheet";
import { Plus, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import {
  useScheduleByRange, scheduleHooks, useSettings, todoHooks,
  useCreateSeriesWithInstances, useUpdateSeriesWithInstances, useDeleteSeries,
} from "@/hooks/useData";
import { useToast } from "@/hooks/use-toast";
import ConfirmMorph from "@/vendor/uiarc/registry/components/confirm-morph/confirm-morph";
import { format, addDays, subDays, addWeeks, subWeeks, addMonths, subMonths, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { zhCN } from "date-fns/locale";
import { DayColumn } from "@/components/schedule/DayColumn";
import { MonthView } from "@/components/schedule/MonthView";
import { HOUR_HEIGHT, VISIBLE_START, TOTAL_HOURS, IMPORTANCE_COLORS, timeToY } from "@/components/schedule/EventBlock";

/* Event colors derive from the app's --sched-* breezy tokens so they adapt to dark mode;
   legacy records may still carry --cat-* tokens or raw hexes picked before this palette. */
const SCHEDULE_COLORS = [
  "hsl(var(--sched-sky))",
  "hsl(var(--sched-mint))",
  "hsl(var(--sched-sage))",
  "hsl(var(--sched-lavender))",
  "hsl(var(--sched-peach))",
  "hsl(var(--sched-butter))",
  "hsl(var(--sched-coral))",
  "hsl(var(--sched-stone))",
];

const SCHEDULE_COLOR_NAMES: Record<string, { zh: string; en: string }> = {
  "hsl(var(--sched-sky))": { zh: "晴空蓝", en: "Sky" },
  "hsl(var(--sched-mint))": { zh: "薄荷青", en: "Mint" },
  "hsl(var(--sched-sage))": { zh: "鼠尾草绿", en: "Sage" },
  "hsl(var(--sched-lavender))": { zh: "薰衣草紫", en: "Lavender" },
  "hsl(var(--sched-peach))": { zh: "蜜桃杏", en: "Peach" },
  "hsl(var(--sched-butter))": { zh: "奶油黄", en: "Butter" },
  "hsl(var(--sched-coral))": { zh: "珊瑚粉", en: "Coral" },
  "hsl(var(--sched-stone))": { zh: "暖雾灰", en: "Stone" },
  "hsl(var(--cat-red))": { zh: "红色", en: "Red" },
  "hsl(var(--cat-orange))": { zh: "橙色", en: "Orange" },
  "hsl(var(--cat-yellow))": { zh: "黄色", en: "Yellow" },
  "hsl(var(--cat-green))": { zh: "绿色", en: "Green" },
  "hsl(var(--cat-teal))": { zh: "青色", en: "Teal" },
  "hsl(var(--cat-blue))": { zh: "蓝色", en: "Blue" },
  "hsl(var(--cat-purple))": { zh: "紫色", en: "Purple" },
  "hsl(var(--muted-foreground))": { zh: "石灰色", en: "Stone" },
};

type ViewMode = "1day" | "4day" | "week" | "month";

type TaskSource = { kind: "project" | "todo"; id: string; title: string; label: string };

// Generate recurring instances from a master event's recurrence rule
function generateInstances(
  master: { title: string; importance: string; status: string; color: string | null; notes: string | null },
  startTime: Date, endTime: Date,
  recurrence: { type: string; interval?: number; days_of_week?: number[]; end_date?: string | null },
) {
  const duration = endTime.getTime() - startTime.getTime();
  const maxDate = recurrence.end_date
    ? new Date(recurrence.end_date + "T23:59:59")
    : new Date(startTime.getTime() + 365 * 24 * 60 * 60 * 1000); // 12 months

  const instances: any[] = [];

  if (recurrence.type === "weekly" && recurrence.days_of_week?.length) {
    // For weekly with specific days, iterate day by day
    let current = new Date(startTime);
    current.setHours(0, 0, 0, 0);
    // Start from the day after the master's start date
    current = addDays(current, 1);
    for (let safety = 0; safety < 5000 && current <= maxDate; safety++) {
      const dow = current.getDay() === 0 ? 7 : current.getDay();
      if (recurrence.days_of_week.includes(dow)) {
        const instStart = new Date(current);
        instStart.setHours(startTime.getHours(), startTime.getMinutes(), 0, 0);
        instances.push({
          ...master,
          start_time: instStart.toISOString(),
          end_time: new Date(instStart.getTime() + duration).toISOString(),
        });
      }
      current = addDays(current, 1);
    }
  } else {
    let current = new Date(startTime);
    for (let i = 0; i < 5000; i++) {
      if (recurrence.type === "daily") current = addDays(current, recurrence.interval || 1);
      else if (recurrence.type === "weekly") current = addDays(current, 7);
      else if (recurrence.type === "monthly") {
        current = new Date(current);
        current.setMonth(current.getMonth() + (recurrence.interval || 1));
      } else break;

      if (current > maxDate) break;

      const instStart = new Date(current);
      instStart.setHours(startTime.getHours(), startTime.getMinutes(), 0, 0);
      instances.push({
        ...master,
        start_time: instStart.toISOString(),
        end_time: new Date(instStart.getTime() + duration).toISOString(),
      });
    }
  }
  return instances;
}

function dateFromSearch(search: string) {
  const value = new URLSearchParams(search).get("date");
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isFinite(date.getTime()) && format(date, "yyyy-MM-dd") === value ? date : null;
}

export default function SchedulePage() {
  const { t, lang } = useLang();
  const location = useLocation();
  const openCreateFromDashboard = new URLSearchParams(location.search).get("new") === "1";
  const initialSource: TaskSource | null = openCreateFromDashboard ? location.state?.source ?? null : null;
  const [source, setSource] = useState<TaskSource | null>(initialSource);
  const today = format(new Date(), "yyyy-MM-dd");
  const [baseDate, setBaseDate] = useState(() => { const d = dateFromSearch(location.search) ?? new Date(); d.setHours(0, 0, 0, 0); return d; });
  useEffect(() => {
    const requestedDate = dateFromSearch(location.search);
    if (requestedDate) setBaseDate(requestedDate);
  }, [location.search]);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      return "1day";
    }
    return "4day";
  });
  const [dialogOpen, setDialogOpen] = useState(openCreateFromDashboard);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [form, setForm] = useState({
    title: initialSource?.title ?? "", start_date: today, start_time: "09:00", end_date: today, end_time: "10:00",
    importance: "普通", status: "未开始", color: "", notes: "",
    recurrence_type: "none" as string, recurrence_end_date: "", recurrence_days: [] as number[],
  });
  const { toast } = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);
  const calendarStageRef = useRef<HTMLDivElement>(null);
  const pendingStepRef = useRef<"prev" | "next" | "mode" | null>(null);

  useLayoutEffect(() => {
    const kind = pendingStepRef.current;
    pendingStepRef.current = null;
    if (!kind || !calendarStageRef.current || !continuousMotionAllowed()) return;
    const dx = kind === "next" ? 18 : kind === "prev" ? -18 : 0;
    const dy = kind === "mode" ? 8 : 0;
    const anim = calendarStageRef.current.animate(
      [
        { opacity: 0.45, transform: `translate3d(${dx}px, ${dy}px, 0)` },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      { duration: continuityDurationMs("inScreen"), easing: cssCurve.inOut },
    );
    return () => anim.cancel();
  }, [baseDate, viewMode]);

  const days = useMemo(() => {
    if (viewMode === "1day") return [baseDate];
    if (viewMode === "4day") return [baseDate, addDays(baseDate, 1), addDays(baseDate, 2), addDays(baseDate, 3)];
    if (viewMode === "week") {
      const start = startOfWeek(baseDate, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    return [];
  }, [baseDate, viewMode]);

  const rangeStart = useMemo(() => {
    if (viewMode === "month") {
      const d = startOfWeek(startOfMonth(baseDate), { weekStartsOn: 1 });
      d.setHours(0, 0, 0, 0);
      return d;
    }
    const d = new Date(days[0]); d.setHours(0, 0, 0, 0); return d;
  }, [days, viewMode, baseDate]);

  const rangeEnd = useMemo(() => {
    if (viewMode === "month") {
      const d = endOfWeek(endOfMonth(baseDate), { weekStartsOn: 1 });
      d.setHours(23, 59, 59, 999);
      return d;
    }
    const d = new Date(days[days.length - 1]); d.setHours(23, 59, 59, 999); return d;
  }, [days, viewMode, baseDate]);

  const calendarQuery = useScheduleByRange(rangeStart, rangeEnd);
  const { data: rawEvents = [] } = calendarQuery;
  const calendarFeedback = useReadFeedback(calendarQuery, `schedule:${rangeStart.getTime()}:${rangeEnd.getTime()}`);
  const hasCalendarData = calendarQuery.data !== undefined;
  const calendarLoading = !hasCalendarData && (calendarQuery.isLoading || calendarQuery.isPaused) && !calendarFeedback.failed;
  const calendarBlocked = !hasCalendarData && (calendarLoading || calendarFeedback.failed);
  const { data: allTodos = [] } = todoHooks.useList();
  const projectQuery = useWarehouseProjectTasks();
  const projectCards = projectQuery.data ?? [];
  const sources = new Map<string, TaskSource>();
  for (const task of allTodos) {
    sources.set(`todo:${task.id}`, { kind: "todo", id:task.id, title:task.title, label: t("代办仓库", "Task Library") });
  }
  for (const task of projectCards) {
    sources.set(`project:${task.id}`, { kind: "project", id:task.id, title:task.title, label: task.projects.name });
  }
  const eventSource = (event: {project_task_id?: string | null; todo_id?: string | null; title:string}): TaskSource | null => {
    const kind = event.project_task_id ? "project" : "todo";
    const id = event.project_task_id || event.todo_id;
    if (!id) return null;
    return sources.get(`${kind}:${id}`) ?? {kind,id,title:event.title,label:t("关联任务","Linked task")};
  };
  const incompleteTodos = (allTodos as any[]).filter((t) => {
    if (t.is_completed || t.is_archived) return false;
    if (t.parent_id) return true;
    const hasActiveChildren = allTodos.some((child: any) => child.parent_id === t.id && !child.is_completed && !child.is_archived);
    return !hasActiveChildren;
  });
  const { data: settings } = useSettings();
  const createMutation = scheduleHooks.useCreate();
  const updateMutation = scheduleHooks.useUpdate();
  const deleteMutation = scheduleHooks.useDelete();
  const createSeriesMutation = useCreateSeriesWithInstances();
  const updateSeriesMutation = useUpdateSeriesWithInstances();
  const deleteSeriesMutation = useDeleteSeries();

  // Keep the series master visible as its first occurrence. Generated instances
  // begin after the master date, so hiding a matching master would leave the
  // series blank on its first day. For a weekly rule, the master only counts
  // when its weekday is one of the selected weekdays.
  const displayEvents = rawEvents.map((event: any) => {
      const linked = eventSource(event);
      return linked ? { ...event, title: linked.title } : event;
    }).filter((event: any) => {
      const recurrence = event.recurrence as { type?: string; days_of_week?: number[] } | null;
      if (!recurrence || event.parent_event_id || recurrence.type === "none" || recurrence.type !== "weekly") return true;
      const daysOfWeek = recurrence.days_of_week;
      if (!daysOfWeek?.length) return true;
      const start = new Date(event.start_time);
      const weekday = start.getDay() === 0 ? 7 : start.getDay();
      return daysOfWeek.includes(weekday);
    });

  const getEventsForDay = useCallback((day: Date) => {
    const dayStart = new Date(day);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    return displayEvents.filter((e: any) => {
      const start = new Date(e.start_time);
      const end = new Date(e.end_time);
      return start < dayEnd && end > dayStart;
    });
  }, [displayEvents]);

  const [saveError, setSaveError] = useState("");
  const rangeWait = useDelayedBusy(calendarLoading, 300, 0);
  const skeletonColumns = viewMode === "month" ? 7 : days.length;
  const resetForm = useCallback(() => {
    setSaveError("");
    setSource(null);
    const today = format(new Date(), "yyyy-MM-dd");
    setForm({ title: "", start_date: today, start_time: "09:00", end_date: today, end_time: "10:00", importance: "普通", status: "未开始", color: "", notes: "", recurrence_type: "none", recurrence_end_date: "", recurrence_days: [] });
  }, []);

  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const showSaveWait = useDelayedBusy(saving);
  const handleSave = async () => {
    if (savingRef.current) return;
    setSaveError("");
    if (!form.title.trim() || !form.start_date || !form.end_date || !form.start_time || !form.end_time) {
      toast({ title: t("请填写标题和时间", "Please fill in title and time"), variant: "destructive" }); return;
    }
    try {
      const startTime = new Date(`${form.start_date}T${form.start_time}:00`);
      const endTime = new Date(`${form.end_date}T${form.end_time}:00`);
      const isRecurring = form.recurrence_type !== "none";

      if (!Number.isFinite(startTime.getTime()) || !Number.isFinite(endTime.getTime()) || endTime <= startTime) {
        toast({ title: t("结束时间必须晚于开始时间", "End time must be after start time"), variant: "destructive" }); return;
      }
      if (isRecurring && form.recurrence_end_date && form.recurrence_end_date < form.start_date) {
        toast({ title: t("重复结束日期不能早于开始日期", "Repeat end date cannot be before start date"), variant: "destructive" }); return;
      }
      if (form.recurrence_type === "weekly" && form.recurrence_days.length === 0) {
        toast({ title: t("请选择每周重复的日期", "Choose at least one weekday for weekly repeat"), variant: "destructive" }); return;
      }

      savingRef.current = true;
      setSaving(true);
      const recurrence = isRecurring ? {
        type: form.recurrence_type,
        interval: 1,
        days_of_week: form.recurrence_days.length > 0 ? form.recurrence_days : undefined,
        end_date: form.recurrence_end_date || null,
      } : null;

      const basePayload = {
        project_task_id: source?.kind === "project" ? source.id : null,
        todo_id: source?.kind === "todo" ? source.id : null,
        title: source?.title || form.title.trim(),
        importance: form.importance,
        status: form.status,
        color: form.color || null,
        notes: form.notes || null,
      };

      if (editingItem) {
        const editingMasterId = editingItem.parent_event_id || editingItem.id;
        const editingMaster = rawEvents.find((e: any) => e.id === editingMasterId) || editingItem;
        const wasSeries = editingMaster.recurrence && (editingMaster.recurrence as any).type !== "none";

        if (isRecurring) {
          // Update as series: update master + regenerate instances
          const instances = generateInstances(basePayload, startTime, endTime, recurrence!);
          await updateSeriesMutation.mutateAsync({
            masterId: editingMasterId,
            masterUpdates: {
              ...basePayload,
              start_time: startTime.toISOString(),
              end_time: endTime.toISOString(),
              recurrence,
            },
            instances,
          });
        } else if (wasSeries) {
          // Was a series, now converting to single: delete all instances, update master to remove recurrence
          await updateSeriesMutation.mutateAsync({
            masterId: editingMasterId,
            masterUpdates: {
              ...basePayload,
              start_time: startTime.toISOString(),
              end_time: endTime.toISOString(),
              recurrence: null,
            },
            instances: [],
          });
        } else {
          // Simple single event update
          await updateMutation.mutateAsync({
            id: editingItem.id,
            ...basePayload,
            start_time: startTime.toISOString(),
            end_time: endTime.toISOString(),
            recurrence: null,
          });
        }
      } else {
        // Creating new
        if (isRecurring) {
          const instances = generateInstances(basePayload, startTime, endTime, recurrence!);
          await createSeriesMutation.mutateAsync({
            master: {
              ...basePayload,
              start_time: startTime.toISOString(),
              end_time: endTime.toISOString(),
              recurrence,
            },
            instances,
          });
          toast({ title: t("已创建重复事件，共", "Created recurring events,") + ` ${instances.length + 1} ` + t("条", "total") });
        } else {
          await createMutation.mutateAsync({
            ...basePayload,
            start_time: startTime.toISOString(),
            end_time: endTime.toISOString(),
            recurrence: null,
          });
        }
      }
      setDialogOpen(false); setEditingItem(null); resetForm();
    } catch (e: any) { setSaveError(t("保存失败，请重试", "Save failed. Try again.") + " · " + e.message); }
    finally { savingRef.current = false; setSaving(false); }
  };

  const openEdit = (event: any) => {
    // If clicking an instance, find and edit the master
    const masterId = event.parent_event_id;
    const actualEvent = masterId
      ? rawEvents.find((e: any) => e.id === masterId) || event
      : event;
    const start = new Date(actualEvent.start_time);
    const end = new Date(actualEvent.end_time);
    const linked = eventSource(actualEvent);
    setSource(linked);
    setEditingItem(actualEvent);
    setForm({
      title: linked?.title ?? actualEvent.title, start_date: format(start, "yyyy-MM-dd"), start_time: format(start, "HH:mm"),
      end_date: format(end, "yyyy-MM-dd"), end_time: format(end, "HH:mm"),
      importance: actualEvent.importance || "普通", status: actualEvent.status, color: actualEvent.color || "", notes: actualEvent.notes || "",
      recurrence_type: (actualEvent.recurrence as any)?.type || "none",
      recurrence_end_date: (actualEvent.recurrence as any)?.end_date || "",
      recurrence_days: (actualEvent.recurrence as any)?.days_of_week || [],
    });
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!editingItem) return;
    const masterId = editingItem.parent_event_id || editingItem.id;
    const master = rawEvents.find((e: any) => e.id === masterId);
    const isSeries = master?.recurrence && (master.recurrence as any).type !== "none";

    if (isSeries) {
      // Delete entire series
      await deleteSeriesMutation.mutateAsync(masterId);
      toast({ title: t("已删除整个重复系列", "Entire recurring series deleted") });
    } else {
      await deleteMutation.mutateAsync(editingItem.id);
    }
    setDialogOpen(false); setEditingItem(null); resetForm();
  };

  const [failedMove, setFailedMove] = useState<{ id: string; start: Date; end: Date; reason: string } | null>(null);
  const handleDragEnd = useCallback((id: string, start: Date, end: Date) => {
    setFailedMove(null);
    void updateMutation.mutateAsync({ id, start_time: start.toISOString(), end_time: end.toISOString() })
      .catch((error: unknown) => setFailedMove({ id, start, end, reason: error instanceof Error ? error.message : String(error) }));
  }, [updateMutation]);

  const handleCreateAt = useCallback((start: Date, end: Date) => {
    setSource(null);
    setEditingItem(null);
    setForm({
      title: "", start_date: format(start, "yyyy-MM-dd"), start_time: format(start, "HH:mm"),
      end_date: format(end, "yyyy-MM-dd"), end_time: format(end, "HH:mm"),
      importance: "普通", status: "未开始", color: "", notes: "",
      recurrence_type: "none", recurrence_end_date: "", recurrence_days: [],
    });
    setDialogOpen(true);
  }, []);

  // Navigation
  const goBack = () => {
    pendingStepRef.current = "prev";
    if (viewMode === "1day") setBaseDate(subDays(baseDate, 1));
    else if (viewMode === "4day") setBaseDate(subDays(baseDate, 4));
    else if (viewMode === "week") setBaseDate(subWeeks(baseDate, 1));
    else setBaseDate(subMonths(baseDate, 1));
  };
  const goForward = () => {
    pendingStepRef.current = "next";
    if (viewMode === "1day") setBaseDate(addDays(baseDate, 1));
    else if (viewMode === "4day") setBaseDate(addDays(baseDate, 4));
    else if (viewMode === "week") setBaseDate(addWeeks(baseDate, 1));
    else setBaseDate(addMonths(baseDate, 1));
  };
  const goToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    if (d.getTime() !== baseDate.getTime()) {
      pendingStepRef.current = d.getTime() > baseDate.getTime() ? "next" : "prev";
    }
    setBaseDate(d);
  };

  const now = new Date();
  const nowY = timeToY(now);
  const todayStr = format(now, "yyyy-MM-dd");
  const todayDayIndex = days.findIndex((d) => format(d, "yyyy-MM-dd") === todayStr);

  const hasScrolled = useRef(false);
  if (scrollRef.current && !hasScrolled.current) {
    scrollRef.current.scrollTop = (8 - VISIBLE_START) * HOUR_HEIGHT - 20;
    hasScrolled.current = true;
  }

  const headerLabel = viewMode === "month"
    ? (lang === "zh" ? format(baseDate, "yyyy年M月", { locale: zhCN }) : format(baseDate, "MMMM yyyy"))
    : viewMode === "1day"
    ? format(days[0], "M/d (eee)", { locale: zhCN })
    : `${format(days[0], "M/d")} – ${format(days[days.length - 1], "M/d")}`;

  const gridCols = viewMode === "week"
    ? "grid-cols-[40px_repeat(7,1fr)]"
    : viewMode === "1day"
    ? "grid-cols-[50px_1fr]"
    : "grid-cols-[50px_repeat(4,1fr)]";

  // Check if editing item is part of a series
  const editingIsSeries = editingItem && (() => {
    const masterId = editingItem.parent_event_id || editingItem.id;
    const master = rawEvents.find((e: any) => e.id === masterId);
    return master?.recurrence && (master.recurrence as any).type !== "none";
  })();

  const eventActions = (
    <div className="flex gap-2">
      <Button onClick={handleSave} aria-busy={saving} aria-disabled={saving} className="flex-1">{showSaveWait && <SaveSpinner aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}{t("保存", "Save")}{editingIsSeries ? t("（整个系列）", " (entire series)") : ""}</Button>
      {editingItem && (
        <ConfirmMorph
          className="confirm-quiet"
          tone="danger"
          icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
          label={<span className="sr-only">{t("删除事件", "Delete event")}</span>}
          prompt={editingIsSeries ? t("删除整个重复系列？", "Delete the entire series?") : t("删除这个事件？", "Delete this event?")}
          confirmLabel={t("删除", "Delete")}
          cancelLabel={t("取消", "Cancel")}
          pendingLabel={t("正在删除", "Deleting")}
          errorLabel={t("删除失败", "Delete failed")}
          retryLabel={t("重试", "Retry")}
          resultTimeout={0}
          doneLabel={t("已删除", "Deleted")}
          onConfirm={handleDelete}
        />
      )}
    </div>
  );

  const eventForm = (
    <div className="space-y-3">
      {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
      {projectQuery.error && <p role="alert" className="text-xs text-muted-foreground">{t("项目列表暂时无法读取", "Project tasks unavailable")} <button type="button" onClick={() => void projectQuery.refetch()}>{t("重试", "Retry")}</button></p>}
      {source ? (
        <div className="flex items-center gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <span className="min-w-0 flex-1 break-words">{source.kind === "project" ? t("来自项目", "From project") : t("关联任务", "Linked task")} · {source.label} · {source.title}</span>
          <button type="button" className="shrink-0 underline-offset-2 hover:underline" onClick={() => setSource(null)}>{t("解除关联", "Unlink")}</button>
        </div>
      ) : (incompleteTodos.length > 0 || projectCards.length > 0) && (
        <Combobox id="quick-todo-select" label={t("从代办仓库选择", "Choose from Task Library")} placeholder={t("搜索个人待办或项目任务…", "Search tasks…")}
          emptyMessage={query => query.trim()
            ? t(`没有与「${query}」匹配的任务`, `No tasks match “${query}”`)
            : t("没有可关联的任务", "No tasks available to link")}
          renderEmpty={message => <EmptyState size="menu" className="min-h-9" title={message} />}
          onValueChange={value => {
            const item = sources.get(value);
            if (!item) return;
            setSource(item);
            setForm(draft => ({...draft, title:item.title}));
          }}
          options={[
            ...incompleteTodos.map((todo: any) => {
              const parent = todo.parent_id ? allTodos.find((p: any) => p.id === todo.parent_id) : null;
              return {value:`todo:${todo.id}`, label:parent ? `${parent.title} › ${todo.title}` : todo.title, keywords:[todo.title,todo.category ?? ""]};
            }),
            ...projectCards.filter(card => card.status !== "done" && card.projects.status !== "archived").map(card => ({
              value:`project:${card.id}`, label:`${card.projects.name} › ${card.title}`, keywords:[card.title,card.projects.name],
            })),
          ]} />
      )}
      <div><Label htmlFor="event-title">{t("标题", "Title")} *</Label><Input id="event-title" readOnly={!!source} className="mt-1 h-9 text-base" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
      <div className="min-w-0">
        <Label htmlFor="event-date-range">{t("日期区间", "Date range")} *</Label>
        <DateField id="event-date-range" label={t("日期区间", "Date range")} startValue={form.start_date} value={form.end_date}
          onChange={(end_date) => setForm(draft => ({ ...draft, end_date }))}
          onRangeChange={({ start, end }) => setForm(draft => ({ ...draft, start_date: start, end_date: end }))} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0"><Label htmlFor="event-start-time">{t("开始时间", "Start Time")} *</Label><TimeField id="event-start-time" label={t("开始时间", "Start Time")} value={form.start_time} onChange={(start_time) => setForm({ ...form, start_time })} /><p className="mt-1 text-xs text-muted-foreground">{form.start_date}</p></div>
        <div className="min-w-0"><Label htmlFor="event-end-time">{t("结束时间", "End Time")} *</Label><TimeField id="event-end-time" label={t("结束时间", "End Time")} value={form.end_time} onChange={(end_time) => setForm({ ...form, end_time })} /><p className="mt-1 text-xs text-muted-foreground">{form.end_date}</p></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label htmlFor="event-importance">{t("重要性", "Importance")}</Label>
          <select id="event-importance" value={form.importance} onChange={(e) => setForm({ ...form, importance: e.target.value })} className="native-select mt-1 w-full rounded-md border border-input bg-card px-3 text-base text-card-foreground">
            {Object.keys(IMPORTANCE_COLORS).map((k) => <option key={k} value={k}>{t(k, { "紧急": "Urgent", "重要": "Important", "普通": "Normal", "低": "Low" }[k] || k)}</option>)}
          </select>
        </div>
        <div><Label htmlFor="event-status">{t("状态", "Status")}</Label>
          <select id="event-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="native-select mt-1 w-full rounded-md border border-input bg-card px-3 text-base text-card-foreground">
            <option value="未开始">{t("未开始", "Not Started")}</option>
            <option value="进行中">{t("进行中", "In Progress")}</option>
            <option value="已完成">{t("已完成", "Completed")}</option>
            <option value="已取消">{t("已取消", "Cancelled")}</option>
          </select>
        </div>
      </div>
      <div><Label htmlFor="event-notes">{t("备注", "Notes")}</Label><Input id="event-notes" className="mt-1 h-9 text-base" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
      <div>
        <Label id="event-color-label">{t("颜色", "Color")}</Label>
        <div
          role="group"
          aria-labelledby="event-color-label"
          className="flex flex-wrap gap-1.5 mt-2"
        >
          {SCHEDULE_COLORS.map((c) => {
            const name = SCHEDULE_COLOR_NAMES[c];
            const colorLabel = name ? (lang === "zh" ? name.zh : name.en) : c;
            const selected = form.color === c;
            return (
              <button
                key={c}
                type="button"
                aria-label={colorLabel}
                aria-pressed={selected}
                className="w-8 h-8 rounded-full border-2 transition-all shrink-0"
                style={{
                  backgroundColor: c,
                  borderColor: selected ? "var(--foreground)" : "transparent",
                  transform: selected ? "scale(1.15)" : "scale(1)",
                }}
                onClick={() => setForm({ ...form, color: c })}
              />
            );
          })}
          <button
            type="button"
            aria-label={t("使用默认颜色", "Use default color")}
            aria-pressed={!form.color}
            className="w-8 h-8 rounded-full border-2 border-dashed border-border flex items-center justify-center text-[11px] text-muted-foreground hover:border-foreground transition-colors shrink-0"
            onClick={() => setForm({ ...form, color: "" })}
            title={t("使用默认颜色", "Use default")}
          >
            ×
          </button>
        </div>
        <span className="text-[11px] text-muted-foreground mt-1 block">
          {form.color
            ? (SCHEDULE_COLOR_NAMES[form.color] ? (lang === "zh" ? SCHEDULE_COLOR_NAMES[form.color].zh : SCHEDULE_COLOR_NAMES[form.color].en) : form.color)
            : t("默认（随重要性柔和配色）", "Default (soft palette by importance)")}
        </span>
      </div>
      {/* Recurrence */}
      <div className="space-y-1.5">
        <Label>{t("重复", "Repeat")}</Label>
        <div>
          <ArcScope>
            <SegmentedControl
              label={t("重复", "Repeat")}
              value={form.recurrence_type}
              onValueChange={(recurrence_type) => setForm({ ...form, recurrence_type })}
              options={[
                { value: "none", label: t("不重复", "None") },
                { value: "daily", label: t("每天", "Daily") },
                { value: "weekly", label: t("每周", "Weekly") },
                { value: "monthly", label: t("每月", "Monthly") },
              ]}
            />
          </ArcScope>
        </div>
        {form.recurrence_type === "weekly" && (
          <div className="flex gap-1 mt-2">
            {(lang === "zh" ? ["一","二","三","四","五","六","日"] : ["M","T","W","T","F","S","S"]).map((d, i) => {
              const dayNum = i + 1;
              const selected = form.recurrence_days.includes(dayNum);
              return (
                <Button key={d} type="button" variant={selected ? "default" : "secondary"} size="sm" className="h-8 w-8 p-0 text-xs"
                  aria-pressed={selected}
                  onClick={() => setForm(f => ({ ...f, recurrence_days: selected ? f.recurrence_days.filter(x => x !== dayNum) : [...f.recurrence_days, dayNum] }))}>
                  {d}
                </Button>
              );
            })}
          </div>
        )}
        {form.recurrence_type !== "none" && (
          <div className="mt-2">
            <Label htmlFor="event-recurrence-end" className="text-xs">{t("结束日期（可选，不填则生成未来12个月）", "End date (optional, defaults to 12 months)")}</Label>
            <DateField id="event-recurrence-end" label={t("结束日期", "End date")} value={form.recurrence_end_date} onChange={(recurrence_end_date) => setForm({ ...form, recurrence_end_date })} />
          </div>
        )}
      </div>

      {editingIsSeries && (
        <Paragraph className="text-xs text-muted-foreground text-center">{t("编辑或删除将影响整个重复系列", "Editing or deleting will affect the entire recurring series")}</Paragraph>
      )}
    </div>
  );

  return (
    <AppLayout title={t("日程计划", "Schedule")} fullBleed>
      <div className="flex h-[calc(100svh-8rem)] md:h-full flex-col gap-2.5 px-4 py-3 sm:px-6 lg:px-8 overflow-hidden">
        {/* Compact header + toolbar in one row */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Heading as="h1" className="heading-font text-lg sm:text-xl font-semibold tracking-tight text-foreground mr-2 shrink-0">
            {t("日程计划", "Schedule")}
          </Heading>
          <Button variant="secondary" size="icon" className="h-8 w-8" onClick={goBack} aria-label={t("上一页", "Previous")}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="secondary" size="sm" className="h-8" onClick={goToday}>
            {viewMode === "week"
              ? t("本周", "This Week")
              : viewMode === "month"
              ? t("本月", "This Month")
              : t("今天", "Today")}
          </Button>
          <Button variant="secondary" size="icon" className="h-8 w-8" onClick={goForward} aria-label={t("下一页", "Next")}><ChevronRight className="h-4 w-4" /></Button>
          <span className="text-sm font-medium text-foreground min-w-[100px]">{headerLabel}</span>
          <div className="flex-1" />
          {settings?.show_goals_in_schedule !== false && <GoalsBall />}
          <ArcScope>
            <SegmentedControl label={t("日程视图", "Schedule view")} value={viewMode} onValueChange={value => { pendingStepRef.current = "mode"; setViewMode(value as ViewMode); }} options={[
              { value: "1day", label: t("日", "Day") },
              { value: "4day", label: t("4天", "4 Day") },
              { value: "week", label: t("周", "Week") },
              { value: "month", label: t("月", "Month") },
            ]} />
          </ArcScope>
          <Button size="sm" className="shrink-0 h-8" onClick={() => { setEditingItem(null); resetForm(); setDialogOpen(true); }}><Plus className="h-4 w-4 mr-1" />{t("新建", "New")}</Button>
        </div>

        {/* Keep the action bar above the viewport edge while long forms scroll. */}
        <BottomSheet
          open={dialogOpen}
          onOpenChange={(o) => { setDialogOpen(o); if (!o) { setEditingItem(null); resetForm(); } }}
          title={editingItem ? t("编辑事件", "Edit Event") : t("新建事件", "New Event")}
          footer={eventActions}
          description={t("填写标题与时间，安排新的日程事件。", "Add a title and time for this schedule event.")}
          detents={[0.72, 0.94]}
          initialDetent={0}
          className="arc-runtime"
          closeLabel={t("关闭", "Close")}
        >
          {eventForm}
        </BottomSheet>

        {failedMove && <div role="alert" className="text-sm text-destructive">{t("日程移动失败", "Could not move event")} · {failedMove.reason} <Button size="sm" variant="ghost" onClick={() => handleDragEnd(failedMove.id, failedMove.start, failedMove.end)}>{t("重试", "Retry")}</Button></div>}
        <section ref={calendarStageRef} aria-label={t("日程内容", "Calendar content")} className="relative flex min-h-0 flex-1 flex-col">
          {hasCalendarData && calendarFeedback.failed && (
            <ReadFailure className="shrink-0 px-2" size="row" title={t("当前日程暂时无法读取", "Couldn't load this calendar view")} {...calendarFeedback} />
          )}
          {calendarLoading && (
            <div role="status" aria-busy="true" aria-label={t("正在读取日程", "Loading the calendar")} className="absolute inset-0 flex flex-col overflow-hidden rounded-lg border bg-card">
              {rangeWait && (
                <div aria-hidden="true" className="grid flex-1 grid-rows-[auto_1fr]">
                  <div className="flex border-b bg-muted/40 p-2">
                    {Array.from({ length: skeletonColumns }, (_, index) => (
                      <div key={index} className="flex flex-1 justify-center"><Skeleton className="h-3 w-8" /></div>
                    ))}
                  </div>
                  <div className="grid grid-rows-6 divide-y divide-border">
                    {Array.from({ length: 6 }, (_, index) => (
                      <div className="flex min-h-0 divide-x divide-border" key={index}>
                        {Array.from({ length: skeletonColumns }, (_, column) => (
                          <div key={column} className="flex-1 p-2">
                            {(index + column) % 3 === 1 && <Skeleton className="h-5 w-4/5" />}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <AnimatePresence>
            {calendarBlocked && calendarFeedback.failed && (
              <ReadFailure
                key="calendar-failure"
                className="absolute inset-0 z-10 overflow-y-auto rounded-lg border bg-card"
                size="page"
                title={t("当前日程暂时无法读取", "Couldn't load this calendar view")}
                hint={t("已有事件已保留。", "Your saved events are still there.")}
                {...calendarFeedback}
              />
            )}
          </AnimatePresence>
          <div className={`flex min-h-0 flex-1 flex-col ${calendarBlocked ? "invisible" : ""}`} inert={calendarBlocked}>
            {/* Month View */}
            {viewMode === "month" ? (
              <div className="flex-1 min-h-0 flex flex-col">
                <MonthView baseDate={baseDate} events={displayEvents} onEdit={openEdit} onCreateAt={handleCreateAt} />
              </div>
            ) : (
              /* Day/Week Grid View — fills remaining viewport height and scrolls internally */
              <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card overflow-x-auto">
                <div className="flex flex-1 min-h-0 flex-col min-w-[600px] sm:min-w-0">
                  {/* Day headers */}
                  <div className={`grid ${gridCols} shrink-0 overflow-hidden [scrollbar-gutter:stable] border-b border-border bg-muted/40`}>
                    <div className="p-2 text-xs text-muted-foreground" />
                    {days.map((d) => {
                      const isToday = format(d, "yyyy-MM-dd") === todayStr;
                      return (
                        <div key={d.toISOString()} className={`p-1.5 text-center border-l ${isToday ? "border-cat-blue/30 bg-cat-blue-bg/50" : "border-border"}`}>
                          <div className={`text-[11px] ${isToday ? "text-cat-blue font-semibold" : "text-muted-foreground"}`}>
                            {format(d, "EEE", { locale: lang === "zh" ? zhCN : undefined })}
                          </div>
                          <div className={`text-xs font-medium ${isToday ? "bg-cat-blue text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center mx-auto" : "text-foreground"}`}>
                            {format(d, "dd")}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Scrollable time grid */}
                  <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] relative">
                    <div className={`grid ${gridCols} pt-2 pb-2`} style={{ height: `${TOTAL_HOURS * HOUR_HEIGHT + 16}px` }}>
                      {/* Time gutter */}
                      <div className="relative">
                        {Array.from({ length: TOTAL_HOURS + 1 }).map((_, i) => (
                          <div key={i} className="absolute right-1 text-[11px] text-muted-foreground"
                            style={{ top: `${i * HOUR_HEIGHT + 8 - 5}px`, lineHeight: "1" }}>
                            {`${String((i + VISIBLE_START) % 24).padStart(2, "0")}:00`}
                          </div>
                        ))}
                      </div>

                      {days.map((day, idx) => (
                        <DayColumn key={day.toISOString()} day={day} events={getEventsForDay(day)}
                          isToday={format(day, "yyyy-MM-dd") === todayStr}
                          isLastColumn={idx === days.length - 1}
                          onEdit={openEdit} onDragEnd={handleDragEnd} onCreateAt={handleCreateAt} />
                      ))}

                      {/* Current time line */}
                      {todayDayIndex >= 0 && nowY >= 0 && nowY <= TOTAL_HOURS * HOUR_HEIGHT && (
                        <div className="absolute pointer-events-none"
                          style={{ top: `${nowY}px`, left: viewMode === "week" ? "40px" : "50px", right: 0, zIndex: 20 }}>
                          <div className="relative w-full">
                            <div className="absolute h-[2px] bg-destructive"
                              style={{
                                left: `${(todayDayIndex / days.length) * 100}%`,
                                width: `${100 / days.length}%`,
                              }}>
                              <div className="absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-destructive" />
                              <div className="absolute -right-1 -top-[3px] w-2 h-2 rounded-full bg-destructive" />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
