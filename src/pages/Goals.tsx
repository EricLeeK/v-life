import { readRecordList } from "@/lib/readRecordList";
import { useSearchTarget } from "@/components/SearchFocus";
import { RecordDeleteButton } from "@/components/RecordDeleteButton";
import { deleteRecordById, removeConfirmedRow } from "@/lib/confirmedDelete";
import { Heading, Paragraph } from "@/components/ui/typography";
import { moduleFigure } from "@/components/concepts/catalog";
import { EmptyState } from "@/components/ui/empty-state";
import { CollectionFeedback } from "@/components/concepts/CollectionFeedback";
import { ReadFailure } from "@/components/ui/read-failure";
import { Skeleton } from "@/components/ui/skeleton";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { useReadFeedback } from "@/hooks/useReadFeedback";
import { useState, useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AppLayout } from "@/components/AppLayout";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, ChevronDown, ChevronUp, CalendarDays, Target } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { startOfWeek, startOfMonth, startOfYear, format, endOfWeek, addWeeks, addMonths, subWeeks, subMonths } from "date-fns";
import { zhCN } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";
import { useLang } from "@/contexts/LanguageContext";
import { GoalStats } from "@/components/charts/GoalStats";
import { motionTokens } from "@/lib/motion-tokens";

function useGoals(type?: string) {
  const { isDemo, demoData } = useDemoMode();
  const supa = useQuery({
    queryKey: ["goals", type],
    queryFn: async () => {
      let query = (supabase.from as any)("goals").select("*").order("period_start", { ascending: false });
      if (type) query = query.eq("type", type);
      return readRecordList<any>(query);
    },
    enabled: !isDemo,
  });
  if (isDemo) {
    let goals = demoData.goals;
    if (type) goals = goals.filter((g: any) => g.type === type);
    goals = [...goals].sort((a: any, b: any) => b.period_start.localeCompare(a.period_start));
    return { data: goals, isLoading: false, error: null } as any;
  }
  return supa;
}

type GoalType = "week" | "month" | "year";

function generatePeriodOptions(type: GoalType, lang: string): { value: string; label: string }[] {
  const now = new Date();
  const options: { value: string; label: string }[] = [];

  if (type === "week") {
    for (let i = -4; i <= 4; i++) {
      const d = addWeeks(startOfWeek(now, { weekStartsOn: 1 }), i);
      const end = endOfWeek(d, { weekStartsOn: 1 });
      const value = format(d, "yyyy-MM-dd");
      const label = lang === "zh"
        ? `${format(d, "MM/dd")} - ${format(end, "MM/dd")}${i === 0 ? " (本周)" : ""}`
        : `${format(d, "MM/dd")} - ${format(end, "MM/dd")}${i === 0 ? " (This Week)" : ""}`;
      options.push({ value, label });
    }
  } else if (type === "month") {
    for (let i = -3; i <= 6; i++) {
      const d = addMonths(startOfMonth(now), i);
      const value = format(d, "yyyy-MM-dd");
      const label = lang === "zh"
        ? `${format(d, "yyyy年M月")}${i === 0 ? " (本月)" : ""}`
        : `${format(d, "MMMM yyyy")}${i === 0 ? " (This Month)" : ""}`;
      options.push({ value, label });
    }
  } else {
    for (let i = -1; i <= 2; i++) {
      const y = now.getFullYear() + i;
      const value = `${y}-01-01`;
      const label = lang === "zh"
        ? `${y}年${i === 0 ? " (今年)" : ""}`
        : `${y}${i === 0 ? " (This Year)" : ""}`;
      options.push({ value, label });
    }
  }
  return options;
}

function GoalColumn({ type, label }: { type: GoalType; label: string }) {
  const icon = type === "year" ? <Target className="h-4 w-4 text-muted-foreground" /> : <CalendarDays className="h-4 w-4 text-muted-foreground" />;
  const query = useGoals(type);
  const { data: allGoals = [] } = query;
  const feedback = useReadFeedback(query, `goals:${type}`);
  const loading = query.data === undefined && (query.isLoading || query.isPaused) && !feedback.failed;
  const showWait = useDelayedBusy(loading, 300, 0);
  const qc = useQueryClient();
  const { toast } = useToast();
  const { t, lang } = useLang();
  const failureTitle = {
    week: t("周目标暂时无法读取", "Couldn't load weekly goals"),
    month: t("月目标暂时无法读取", "Couldn't load monthly goals"),
    year: t("年目标暂时无法读取", "Couldn't load yearly goals"),
  }[type];
  const loadingLabel = {
    week: t("正在读取周目标", "Loading weekly goals"),
    month: t("正在读取月目标", "Loading monthly goals"),
    year: t("正在读取年目标", "Loading yearly goals"),
  }[type];
  const { isDemo, addRecord, updateRecord, deleteRecord: demoDeleteRecord } = useDemoMode();
  const target = useSearchTarget();
  const [showAll, setShowAll] = useState(target.get("periodType") === type);
  const [newTitle, setNewTitle] = useState("");

  const now = new Date();
  const currentPeriodStart = useMemo(() => {
    if (type === "week") return format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd");
    if (type === "month") return format(startOfMonth(now), "yyyy-MM-dd");
    return format(startOfYear(now), "yyyy-MM-dd");
  }, [type]);

  const [selectedPeriod, setSelectedPeriod] = useState(currentPeriodStart);
  const periodOptions = useMemo(() => generatePeriodOptions(type, lang), [type, lang]);

  const currentGoals = useMemo(() => allGoals.filter(g => g.period_start === currentPeriodStart), [allGoals, currentPeriodStart]);

  const groupedGoals = useMemo(() => {
    if (!showAll) return null;
    const groups: Record<string, any[]> = {};
    allGoals.forEach(g => {
      const key = g.period_start;
      if (!groups[key]) groups[key] = [];
      groups[key].push(g);
    });
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [showAll, allGoals]);

  const createMutation = useMutation({
    mutationFn: async ({ title, period }: { title: string; period: string }) => {
      if (isDemo) {
        addRecord("goals", { type, period_start: period, title, is_completed: false, user_id: "demo-user" });
        return;
      }
      const { error } = await (supabase.from as any)("goals").insert({ type, period_start: period, title });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["goals"] }); setNewTitle(""); },
  });

  const toggleMutation = useMutation({
    networkMode: "always",
    mutationFn: async ({ id, is_completed }: { id: string; is_completed: boolean }) => {
      if (isDemo) {
        updateRecord("goals", id, { is_completed });
        return;
      }
      const { error } = await (supabase.from as any)("goals").update({ is_completed }).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, is_completed }) => {
      await qc.cancelQueries({ queryKey: ["goals"] });
      const undo: Array<() => void> = [];
      type Goal = { id: string; is_completed: boolean };
      type Groups = Record<string, Goal[]>;
      for (const [key, data] of qc.getQueriesData<Goal[] | Groups>({ queryKey: ["goals"] })) {
        if (!data) continue;
        const lists = Array.isArray(data) ? [data] : Object.values(data);
        const old = lists.flat().find(goal => goal.id === id);
        if (!old) continue;
        const apply = (current: Goal[] | Groups | undefined, value: boolean, expected: boolean) => {
          const update = (rows: Goal[]) => rows.map(goal => goal.id === id && goal.is_completed === expected ? {...goal,is_completed:value} : goal);
          if (!current) return undefined;
          if (Array.isArray(current)) return update(current);
          return Object.fromEntries(Object.entries(current).map(([period, rows]) => [period,update(rows)]));
        };
        qc.setQueryData(key, apply(data,is_completed,old.is_completed));
        undo.push(() => qc.setQueryData<Goal[] | Groups>(key,current => apply(current,old.is_completed,is_completed)));
      }
      return undo;
    },
    onError: (_error, _variables, undo) => undo?.forEach(restore => restore()),
    onSettled: () => qc.invalidateQueries({ queryKey: ["goals"] }),
  });

  const deleteMutation = useMutation({
    networkMode: "always",
    mutationFn: async (id: string) => {
      if (isDemo) {
        demoDeleteRecord("goals", id);
        return;
      }
      await deleteRecordById("goals", id);
    },
    onSuccess: (_, id) => removeConfirmedRow(qc, ["goals"], id),
  });

  const formatPeriod = (dateStr: string) => {
    const d = new Date(dateStr);
    if (type === "week") {
      const end = endOfWeek(d, { weekStartsOn: 1 });
      return `${format(d, "MM/dd")} - ${format(end, "MM/dd")}`;
    }
    if (type === "month") return lang === "zh" ? format(d, "yyyy年M月") : format(d, "MMMM yyyy");
    return lang === "zh" ? format(d, "yyyy年") : format(d, "yyyy");
  };

  const isCurrent = (dateStr: string) => dateStr === currentPeriodStart;

  const renderGoalItem = (goal: any, i: number = 0) => (
    <div key={goal.id} data-search-id={goal.id} style={{ ['--i' as any]: i }} className="enter-up flex items-center gap-2 group py-1">
      <Checkbox
        checked={goal.is_completed}
        onCheckedChange={(v) => toggleMutation.mutate({ id: goal.id, is_completed: !!v })}
        aria-label={t(`标记“${goal.title}”完成状态`, `Toggle completion for “${goal.title}”`)}
      />
      <span className={`flex-1 text-sm ${goal.is_completed ? "line-through text-muted-foreground" : ""}`}>
        {goal.title}
      </span>
      {toggleMutation.isError && toggleMutation.variables?.id === goal.id && <span role="alert" className="text-xs text-destructive">{t("未能保存目标", "Could not save goal")} <button onClick={() => toggleMutation.mutate({id:goal.id, is_completed:toggleMutation.variables!.is_completed})}>{t("重试", "Retry")}</button></span>}
      <RecordDeleteButton className="h-5 w-5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-destructive"
        label={t(`删除“${goal.title}”`, `Delete “${goal.title}”`)} onDelete={() => deleteMutation.mutateAsync(goal.id)}>
        <Trash2 className="h-3 w-3" />
      </RecordDeleteButton>
    </div>
  );

  return (
    <section className="flex flex-col h-full border-t border-foreground/80 pt-3">
      <div className="pb-3">
        <div className="flex items-center justify-between">
          <Heading as="h2" className="heading-font text-base font-semibold flex items-center gap-2">{icon}{label}</Heading>
          <Button variant="ghost" size="sm" className="h-6 text-xs gap-1"
            onClick={() => setShowAll(!showAll)}>
            {showAll ? <><ChevronUp className="h-3 w-3" />{t("当前", "Current")}</> : <><ChevronDown className="h-3 w-3" />{t("全部", "All")}</>}
          </Button>
        </div>
        {!showAll && <Paragraph className="mt-0.5 text-xs text-muted-foreground font-mono-data">{formatPeriod(currentPeriodStart)}</Paragraph>}
      </div>
      <div className="relative flex flex-1 flex-col gap-2">
        {loading && (
          <div className="flex min-h-11 items-center" role="status" aria-label={loadingLabel} aria-busy="true">
            {showWait && <><Skeleton aria-hidden="true" className="mr-2 size-4" /><Skeleton aria-hidden="true" className="h-3 w-32" /></>}
          </div>
        )}
        <AnimatePresence mode="popLayout">
          {feedback.failed && <ReadFailure key="read-failure" size="row" title={failureTitle} {...feedback} />}
        </AnimatePresence>
        {!loading && (!showAll ? (
          <>
            {!feedback.failed && currentGoals.length === 0 && <Paragraph className="flex min-h-11 items-center text-xs text-muted-foreground">{t("暂无目标", "No goals")}</Paragraph>}
            {currentGoals.map(renderGoalItem)}
          </>
        ) : (
          <div className="space-y-3 max-h-[50vh] overflow-y-auto">
            {groupedGoals?.map(([period, goals]) => (
              <div key={period}>
                <div className={`text-xs font-medium mb-1 ${isCurrent(period) ? "text-primary font-bold" : "text-muted-foreground"}`}>
                  {formatPeriod(period)}{isCurrent(period) ? lang === "zh" ? " ← 当前" : " ← Current" : ""}
                </div>
                {goals.map(renderGoalItem)}
              </div>
            ))}
            {!feedback.failed && groupedGoals?.length === 0 && <Paragraph className="flex min-h-11 items-center text-xs text-muted-foreground">{t("暂无历史目标", "No history")}</Paragraph>}
          </div>
        ))}

        {/* Add with period selector */}
        <div className="pt-2 space-y-1">
          <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
            <SelectTrigger className="h-7 text-xs" aria-label={t(`${label}周期`, `${label} period`)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {periodOptions.map(opt => (
                <SelectItem key={opt.value} value={opt.value} className={opt.value === currentPeriodStart ? "font-bold text-primary" : ""}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex gap-1">
            <Input data-goal-input={type} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder={t("添加目标...", "Add goal...")}
              aria-label={t(`添加${label}`, `Add ${label}`)}
              className="h-7 text-xs" onKeyDown={(e) => e.key === "Enter" && newTitle.trim() && createMutation.mutate({ title: newTitle.trim(), period: selectedPeriod })} />
            <Button size="icon" className="h-7 w-7 shrink-0" disabled={!newTitle.trim()}
              aria-label={t(`保存${label}`, `Save ${label}`)}
              onClick={() => newTitle.trim() && createMutation.mutate({ title: newTitle.trim(), period: selectedPeriod })}>
              <Plus className="h-3 w-3" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function GoalsPage() {
  const { t } = useLang();
  const { data: allGoals = [], isLoading, error, refetch } = useGoals();
  const reduceMotion = useReducedMotion();
  const overviewState = isLoading ? "loading" : error ? "failed" : allGoals.length ? "populated" : "empty";
  return (
    <AppLayout concept={allGoals.length > 0 ? moduleFigure.goals : undefined} title={t("目标", "Goals")} description={t("周、月、年，三把尺子量同一件事：你想成为什么样的人。", "Week, month, year: three rulers for the same question.")}>
      <div className="space-y-8">
        {allGoals.length > 0 ? <GoalStats goals={allGoals as any[]} /> : <CollectionFeedback
          loading={isLoading}
          error={error}
          retry={refetch}
          skeleton={
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 animate-pulse" aria-hidden="true">
              {Array.from({ length: 3 }, (_, idx) => (
                <div key={idx} className="rounded-xl border border-border/50 bg-card p-4 space-y-2.5">
                  <div className="h-3 w-16 rounded bg-muted" />
                  <div className="h-6 w-20 rounded bg-muted" />
                  <div className="h-1.5 w-full rounded-full bg-muted/70" />
                </div>
              ))}
            </div>
          }
        >
          <EmptyState figure={moduleFigure.goals} title={t("先定一个，够得着的目标", "Begin with a goal within reach")}
            hint={t("这一周想完成什么？从下面的周目标写起。", "What would you like to finish this week? Start with a weekly goal below.")}
            action={<Button onClick={() => document.querySelector<HTMLInputElement>('[data-goal-input="week"]')?.focus()}>{t("写下周目标", "Set a weekly goal")}</Button>} />
        </CollectionFeedback>}
        <motion.div layout={reduceMotion ? false : "position"} layoutDependency={overviewState}
          transition={{ layout: motionTokens.transition.reflow }}
          className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-10">
          <GoalColumn type="week" label={t("周目标", "Weekly")} />
          <GoalColumn type="month" label={t("月目标", "Monthly")} />
          <GoalColumn type="year" label={t("年目标", "Yearly")} />
        </motion.div>
      </div>
    </AppLayout>
  );
}
