import { useMemo } from "react";
import { addDays, format, parseISO, subDays } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useLang } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { readRecordList } from "@/lib/readRecordList";
import { useTodayProjectTasks } from "@/hooks/useProjectToday";
import { useSubscriptions } from "@/hooks/useSubscriptions";
import {
  calorieHooks,
  getLocalDateString,
  thoughtHooks,
  useFinanceByMonth,
  useProjects,
  useProjectTasks,
  useRecentWeightTrend,
  useScheduleByRange,
  useSettings,
  useTodayTasks,
  useUserPoints,
} from "@/hooks/useData";
import {
  buildCaloriesModel,
  buildFinanceModel,
  buildProjectsModel,
  buildScheduleModel,
  buildSubsModel,
  buildThoughtsModel,
  buildTodoModel,
  buildWeightModel,
  clampDateWindow,
  type ShareDateWindow,
  type ShareModuleId,
} from "./shareModels";

function useMeasurementList(enabled: boolean) {
  const { isDemo, demoData } = useDemoMode();
  const q = useQuery({
    queryKey: ["measurement_records"],
    enabled: enabled && !isDemo,
    queryFn: () =>
      readRecordList<any>(
        (supabase.from as any)("measurement_records").select("*").order("date", { ascending: true }),
      ),
  });
  return isDemo ? { data: demoData.measurement_records, isLoading: false } : q;
}

function useFinanceRangeRecords(startStr: string, endStr: string, enabled: boolean) {
  const { isDemo, demoData } = useDemoMode();
  const q = useQuery({
    queryKey: ["share_finance_range", startStr, endStr],
    enabled: enabled && !isDemo,
    queryFn: () =>
      readRecordList<any>(
        supabase
          .from("finance_records")
          .select("*")
          .gte("date", startStr)
          .lte("date", endStr)
          .order("date", { ascending: false }),
      ),
  });
  return isDemo
    ? {
        data: demoData.finance_records.filter((r: any) => {
          const d = String(r.date || "").slice(0, 10);
          return d >= startStr && d <= endStr;
        }),
      }
    : q;
}

function useLearningNoteCount(enabled: boolean) {
  const { user } = useAuth();
  const { isDemo, demoData } = useDemoMode();
  const { data } = useQuery({
    queryKey: ["share_learning_note_count", user?.id],
    enabled: enabled && Boolean(user) && !isDemo,
    staleTime: 0,
    queryFn: async () => {
      // Row-level security restricts notes to courses owned by the account.
      const { count, error } = await supabase
        .from("learning_notes")
        .select("id", { count: "exact", head: true });
      if (error) throw error;
      return count;
    },
  });
  return isDemo ? demoData.learning_notes.length : data ?? null;
}

/**
 * Fetches live data lazily per active share module and arbitrary [start, end] date window,
 * reusing V-Life's existing React Query caches and DemoMode store.
 */
export function useShareModuleData(
  activeModule: ShareModuleId,
  dateWindow: ShareDateWindow,
  enabled = true,
  selectedThoughtId?: string | null,
) {
  const { lang } = useLang();
  const zh = lang === "zh";
  const { data: settings } = useSettings();
  const now = new Date();
  const todayStr = getLocalDateString(now, settings?.day_start_hour || 0);
  const clamped = useMemo(() => clampDateWindow(dateWindow), [dateWindow.start, dateWindow.end]);
  const endObj = useMemo(() => parseISO(clamped.end), [clamped.end]);
  const refYear = endObj.getFullYear();
  const refMonth = endObj.getMonth() + 1;

  const needTodo = enabled && activeModule === "todo";
  const needFinance = enabled && activeModule === "finance";
  const needCalories = enabled && activeModule === "calories";
  const needSchedule = enabled && activeModule === "schedule";
  const needWeight = enabled && activeModule === "weight";
  const needProjects = enabled && activeModule === "projects";
  const needSubs = enabled && activeModule === "subs";
  const needThoughts = enabled && activeModule === "thoughts";

  const { data: todayTasks = [] } = useTodayTasks();
  const { data: todayProjectTasks = [] } = useTodayProjectTasks(todayStr, needTodo);
  const { data: userPoints } = useUserPoints();

  const { data: financeMonthRecords = [] } = useFinanceByMonth(refYear, refMonth);
  const { data: financeRangeRecords = [] } = useFinanceRangeRecords(clamped.start, clamped.end, needFinance);
  const { data: calorieRecords = [] } = calorieHooks.useList();

  const schedStart = useMemo(() => {
    const d = parseISO(clamped.start);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [clamped.start]);
  const schedEnd = useMemo(() => {
    const d = addDays(parseISO(clamped.end), 1);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [clamped.end]);
  const { data: scheduleEvents = [] } = useScheduleByRange(schedStart, schedEnd, needSchedule);

  const { data: weightRecords = [] } = useRecentWeightTrend(needWeight);
  const { data: measurementRecords = [] } = useMeasurementList(needWeight);

  const { data: projects = [] } = useProjects(needProjects);
  const activeProject = projects.find((p: any) => p.status === "active") || projects[0];
  const { data: projectTasks = [] } = useProjectTasks(needProjects ? activeProject?.id : undefined);

  const { data: subscriptions = [] } = useSubscriptions(needSubs);

  const { data: thoughts } = thoughtHooks.useList();
  const noteCount = useLearningNoteCount(needThoughts);

  return useMemo(() => {
    const budget = Number(settings?.monthly_budget || 5000);
    const calorieTarget = Number(settings?.calorie_target || 2000);
    const targetWeight = settings?.target_weight ? Number(settings.target_weight) : null;
    const streak = Number((userPoints as any)?.current_streak || 0);

    const effectiveWindow: ShareDateWindow = { start: clamped.start, end: clamped.end };

    return {
      todayStr,
      todo: buildTodoModel({
        todayTasks: needTodo ? todayTasks : [],
        projectTasks: needTodo ? todayProjectTasks : [],
        streak,
        zh,
      }),
      finance: buildFinanceModel({
        records: needFinance ? financeRangeRecords : [],
        monthRecords: needFinance ? financeMonthRecords : [],
        dateWindow: effectiveWindow,
        todayStr,
        budget,
        zh,
      }),
      calories: buildCaloriesModel({
        records: needCalories ? calorieRecords : [],
        dateWindow: effectiveWindow,
        todayStr,
        target: calorieTarget,
        zh,
      }),
      schedule: buildScheduleModel({
        events: needSchedule ? scheduleEvents : [],
        dateWindow: effectiveWindow,
        todayStr,
        zh,
      }),
      weight: buildWeightModel({
        weights: needWeight ? weightRecords : [],
        measurements: needWeight ? measurementRecords : [],
        targetWeight,
        dateWindow: effectiveWindow,
        todayStr,
        zh,
      }),
      projects: buildProjectsModel({
        projects: needProjects ? projects : [],
        tasks: needProjects ? projectTasks : [],
        zh,
      }),
      subs: buildSubsModel({
        subscriptions: needSubs ? subscriptions : [],
        todayStr,
        zh,
      }),
      thoughts: buildThoughtsModel({
        thoughts: needThoughts ? thoughts : undefined,
        noteCount: needThoughts ? noteCount : null,
        selectedThoughtId,
        zh,
      }),
      dateDisplay: format(subDays(now, 0), "yyyy.MM.dd"),
      needTodo,
      needFinance,
      needCalories,
      needSchedule,
      needWeight,
      needProjects,
      needSubs,
      needThoughts,
    };
  }, [
    settings,
    todayStr,
    userPoints,
    clamped.start,
    clamped.end,
    todayTasks,
    todayProjectTasks,
    financeRangeRecords,
    financeMonthRecords,
    calorieRecords,
    scheduleEvents,
    weightRecords,
    measurementRecords,
    projects,
    projectTasks,
    subscriptions,
    thoughts,
    noteCount,
    selectedThoughtId,
    zh,
    needTodo,
    needFinance,
    needCalories,
    needSchedule,
    needWeight,
    needProjects,
    needSubs,
    needThoughts,
  ]);
}
