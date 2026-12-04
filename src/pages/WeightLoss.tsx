import { readRecordList } from "@/lib/readRecordList";
import { useSearchTarget } from "@/components/SearchFocus";
import { Paragraph } from "@/components/ui/typography";
import { moduleFigure } from "@/components/concepts/catalog";
import { EmptyState } from "@/components/ui/empty-state";
import { CollectionFeedback } from "@/components/concepts/CollectionFeedback";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { useState, useEffect, useMemo, useRef } from "react";
import { useLang } from "@/contexts/LanguageContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useSettings, useUpdateSettings, useCaloriesByDate } from "@/hooks/useData";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, UtensilsCrossed, Timer } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { format, subDays, subMonths, subYears } from "date-fns";
import { zhCN } from "date-fns/locale";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { ArcScope } from "@/components/arc/ArcScope";
import { DateField } from "@/components/arc/DateField";
import { TrendLine } from "@/components/arc/ShareCharts";
import AnimatedCounter from "@/vendor/uiarc/registry/components/animated-counter/animated-counter";
import SegmentedControl from "@/vendor/uiarc/registry/components/segmented-control/segmented-control";
import { useToast } from "@/hooks/use-toast";
import { useLocalDate } from "@/hooks/useLocalDate";
import { ShareCardTrigger } from "@/components/share/ShareCardTrigger";

// ========== Hooks ==========
function useWeightRecords() {
  const { isDemo, demoData } = useDemoMode();
  const supa = useQuery({
    queryKey: ["weight_records"],
    queryFn: async () => {
      return readRecordList<any>((supabase.from as any)("weight_records")
        .select("*").order("date", { ascending: true }));
    },
    enabled: !isDemo,
  });
  if (isDemo) {
    const sorted = [...demoData.weight_records].sort((a: any, b: any) => a.date.localeCompare(b.date));
    return { data: sorted, isLoading: false, error: null } as any;
  }
  return supa;
}

function useMeasurementRecords() {
  const { isDemo, demoData } = useDemoMode();
  const supa = useQuery({
    queryKey: ["measurement_records"],
    queryFn: async () => {
      return readRecordList<any>((supabase.from as any)("measurement_records")
        .select("*").order("date", { ascending: true }));
    },
    enabled: !isDemo,
  });
  if (isDemo) {
    const sorted = [...demoData.measurement_records].sort((a: any, b: any) => a.date.localeCompare(b.date));
    return { data: sorted, isLoading: false, error: null } as any;
  }
  return supa;
}

type TimeRange = "week" | "month" | "year";

function RangeSwitch({ value, onChange }: { value: TimeRange; onChange: (value: TimeRange) => void }) {
  const { t } = useLang();
  return (
    <ArcScope>
      <SegmentedControl
        label={t("时间范围", "Time range")}
        value={value}
        onValueChange={(next) => onChange(next as TimeRange)}
        options={[
          { value: "week", label: t("周", "Week") },
          { value: "month", label: t("月", "Month") },
          { value: "year", label: t("年", "Year") },
        ]}
      />
    </ArcScope>
  );
}

function filterByRange(records: any[], range: TimeRange): any[] {
  if (records.length === 0) return [];
  const now = new Date();
  let cutoff: Date;
  switch (range) {
    case "week": cutoff = subDays(now, 7); break;
    case "month": cutoff = subMonths(now, 1); break;
    case "year": cutoff = subYears(now, 1); break;
  }
  // Always include from first record date if it's before cutoff
  const firstDate = new Date(records[0].date);
  if (firstDate < cutoff) cutoff = firstDate;
  return records.filter(r => new Date(r.date) >= cutoff);
}

// ========== Fasting Timer ==========
function FastingTimer({ startHour, startMinute = 0 }: { startHour: number; startMinute?: number }) {
  const { t, lang } = useLang();
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const eatingStartMin = startHour * 60 + startMinute;
  const eatingEndMin = (eatingStartMin + 8 * 60) % (24 * 60);
  const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();

  let isEating: boolean;
  let minutesUntilSwitch: number;

  if (eatingEndMin > eatingStartMin) {
    isEating = currentTotalMinutes >= eatingStartMin && currentTotalMinutes < eatingEndMin;
    if (isEating) minutesUntilSwitch = eatingEndMin - currentTotalMinutes;
    else if (currentTotalMinutes < eatingStartMin) minutesUntilSwitch = eatingStartMin - currentTotalMinutes;
    else minutesUntilSwitch = (24 * 60 - currentTotalMinutes) + eatingStartMin;
  } else {
    isEating = currentTotalMinutes >= eatingStartMin || currentTotalMinutes < eatingEndMin;
    if (isEating) {
      minutesUntilSwitch = currentTotalMinutes >= eatingStartMin
        ? (24 * 60 - currentTotalMinutes) + eatingEndMin
        : eatingEndMin - currentTotalMinutes;
    } else {
      minutesUntilSwitch = eatingStartMin - currentTotalMinutes;
      if (minutesUntilSwitch < 0) minutesUntilSwitch += 24 * 60;
    }
  }

  const hoursLeft = Math.floor(minutesUntilSwitch / 60);
  const minsLeft = minutesUntilSwitch % 60;
  const switchingSoon = minutesUntilSwitch <= 60;
  const formatTime = (totalMin: number) => `${String(Math.floor(totalMin / 60) % 24).padStart(2, "0")}:${String(totalMin % 60).padStart(2, "0")}`;
  const DAY = 24 * 60;
  const windowSegments = eatingEndMin > eatingStartMin
    ? [[eatingStartMin, eatingEndMin]]
    : [[eatingStartMin, DAY], [0, eatingEndMin]];
  const tone = switchingSoon ? "tone-warn" : isEating ? "text-success" : "tone-ok";
  const phase = isEating ? t("进食窗口", "Eating window") : t("禁食中", "Fasting");

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{t("16+8 轻断食", "16+8 Intermittent Fasting")}</CardTitle>
        <span className={`status-text ${tone}`}>{switchingSoon ? t("即将切换", "Switching soon") : phase}</span>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-end gap-3">
          {isEating ? <UtensilsCrossed className="h-5 w-5 mb-1.5 text-muted-foreground" /> : <Timer className="h-5 w-5 mb-1.5 text-muted-foreground" />}
          <div>
            <Paragraph className="text-xs text-muted-foreground">{isEating ? t("距离开始禁食", "Until fasting") : t("距离可以进食", "Until eating")}</Paragraph>
            <Paragraph className="font-mono-data text-3xl font-semibold text-foreground tracking-tight" aria-live="polite">
              {hoursLeft}<span className="text-base text-muted-foreground mx-1">{t("小时", "h")}</span>{String(minsLeft).padStart(2, "0")}<span className="text-base text-muted-foreground ml-1">{t("分", "m")}</span>
            </Paragraph>
          </div>
        </div>
        <div>
          <div className="relative h-2 bg-muted" role="img" aria-label={`${t("进食窗口", "Eating window")} ${formatTime(eatingStartMin)}–${formatTime(eatingEndMin)}`}>
            {windowSegments.map(([from, to]) => (
              <div key={from} className="absolute inset-y-0 bg-foreground/75" style={{ left: `${(from / DAY) * 100}%`, width: `${((to - from) / DAY) * 100}%` }} />
            ))}
            <div className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-destructive" style={{ left: `calc(${(currentTotalMinutes / DAY) * 100}% - 1px)` }} aria-hidden />
          </div>
          <div className="mt-2 flex justify-between font-mono-data text-[11px] text-muted-foreground">
            <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
          </div>
        </div>
        <Paragraph className="text-sm text-muted-foreground">
          {t("进食", "Eat")} <span className="font-mono-data text-foreground">{formatTime(eatingStartMin)}–{formatTime(eatingEndMin)}</span>
          <span className="mx-2 text-border">|</span>
          {t("禁食", "Fast")} <span className="font-mono-data text-foreground">{formatTime(eatingEndMin)}–{formatTime(eatingStartMin)}</span>
          <span className="mx-2 text-border">|</span>
          <span className="inline-block h-2.5 w-0.5 bg-destructive align-middle mr-1.5" aria-hidden />{t("现在", "Now")}
        </Paragraph>
      </CardContent>
    </Card>
  );
}

// ========== Today Calorie Summary ==========
function TodayCalorieSummary() {
  const { t } = useLang();
  const today = useLocalDate();
  const { data: records = [] } = useCaloriesByDate(today);
  const totalIntake = records.filter((r: any) => r.meal_type !== "exercise").reduce((sum: number, r: any) => sum + r.calories, 0);
  const totalBurned = records.filter((r: any) => r.meal_type === "exercise").reduce((sum: number, r: any) => sum + r.calories, 0);
  const netCalories = totalIntake - totalBurned;

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("今日热量概览", "Today's Calorie Summary")}</CardTitle></CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><div className="text-2xl font-bold text-foreground font-mono-data">{totalIntake}</div><div className="text-xs text-muted-foreground">{t("摄入 kcal", "Intake kcal")}</div></div>
          <div><div className="text-2xl font-bold text-foreground font-mono-data">{totalBurned}</div><div className="text-xs text-muted-foreground">{t("消耗 kcal", "Burned kcal")}</div></div>
          <div><div className="text-2xl font-bold text-foreground font-mono-data">{netCalories}</div><div className="text-xs text-muted-foreground">{t("净摄入 kcal", "Net kcal")}</div>{netCalories > 2000 && <div className="status-text tone-warn mt-1 justify-center">{t("高于 2000", "Above 2000")}</div>}</div>
        </div>
      </CardContent>
    </Card>
  );
}

// ========== Weight Tracker ==========
function WeightTracker({ targetWeight }: { targetWeight: number | null }) {
  const { t, lang } = useLang();
  const { isDemo, addRecord, updateRecord, deleteRecord: demoDeleteRecord } = useDemoMode();
  const { data: records = [], isLoading, error, refetch } = useWeightRecords();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const target = useSearchTarget();
  const [timeRange, setTimeRange] = useState<TimeRange>("month");
  const [showTarget, setShowTarget] = useState(true);
  const [scrubbedWeight, setScrubbedWeight] = useState<number | null>(null);
  const [form, setForm] = useState({ date: format(new Date(), "yyyy-MM-dd"), weight: "", notes: "" });

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (isDemo) {
        const existing = (records as any[]).find((r: any) => r.date === payload.date);
        if (existing) {
          updateRecord("weight_records", existing.id, payload);
        } else {
          addRecord("weight_records", { ...payload, user_id: "demo-user" });
        }
        return payload;
      }
      const { data, error } = await (supabase.from as any)("weight_records")
        .upsert(payload, { onConflict: "user_id,date" }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["weight_records"] }); setDialogOpen(false); toast({ title: t("已记录", "Logged") }); },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (isDemo) {
        demoDeleteRecord("weight_records", id);
        return;
      }
      const { error } = await (supabase.from as any)("weight_records").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["weight_records"] }),
  });

  const filteredRecords = useMemo(() => filterByRange(records, timeRange), [records, timeRange]);

  const chartData = filteredRecords.map((r: any) => ({
    date: format(new Date(r.date), "MM/dd"),
    Weight: Number(r.weight),
    ...(targetWeight && showTarget ? { Target: targetWeight } : {}),
  }));

  const latestWeight = records.length > 0 ? Number(records[records.length - 1].weight) : null;
  const firstWeight = records.length > 0 ? Number(records[0].weight) : null;
  const diff = latestWeight && firstWeight ? (latestWeight - firstWeight).toFixed(1) : null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">{t("体重记录", "Weight Log")}</CardTitle>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm" className="h-7"><Plus className="h-3 w-3 mr-1" />{t("记录", "Log")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t("记录体重", "Log Weight")}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label htmlFor="wl-weight-date">{t("日期", "Date")}</Label><DateField id="wl-weight-date" label={t("日期", "Date")} value={form.date} onChange={(date) => setForm({ ...form, date })} /></div>
              <div><Label htmlFor="wl-weight-value">{t("体重", "Weight")} (kg)</Label><Input id="wl-weight-value" type="number" step="0.1" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} placeholder={lang === "zh" ? "如 65.5" : "e.g. 65.5"} /></div>
              <div><Label htmlFor="wl-weight-notes">{t("备注", "Notes")}</Label><Input id="wl-weight-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              <Button className="w-full" onClick={() => {
                if (!form.weight) return;
                saveMutation.mutate({ date: form.date, weight: Number(form.weight), notes: form.notes || null });
              }}>{t("保存", "Save")}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="space-y-4">
        {latestWeight && (
          <div className="flex items-baseline gap-3">
            <ArcScope className="inline-flex">
              <AnimatedCounter value={scrubbedWeight ?? latestWeight} suffix=" kg" decimals={1} locale={lang === "zh" ? "zh-CN" : "en-US"} />
            </ArcScope>
            {diff && (
              <span className={`text-sm font-medium ${Number(diff) < 0 ? "text-success" : Number(diff) > 0 ? "text-destructive" : "text-muted-foreground"}`}>
                {Number(diff) > 0 ? "+" : ""}{diff} kg
              </span>
            )}
            {targetWeight && (
              <span className="text-xs text-muted-foreground">{t("目标:", "Target:")} {targetWeight} kg</span>
            )}
          </div>
        )}

        {targetWeight && (
          <label htmlFor="weight-show-target" className="inline-flex min-h-11 items-center gap-2.5 text-sm cursor-pointer">
            <Switch id="weight-show-target" aria-label={t("显示目标线", "Show target line")} checked={showTarget} onCheckedChange={setShowTarget} />
            <span className="text-muted-foreground">{t("显示目标线", "Show target line")}</span>
          </label>
        )}

        <RangeSwitch value={timeRange} onChange={setTimeRange} />

        {records.length === 0 ? <CollectionFeedback loading={isLoading} error={error} retry={refetch}>
          <EmptyState figure={moduleFigure.weight} compact surface="card" title={t("变化，从第一个记录开始", "Change starts with a first record")}
            hint={t("留下今天的体重，之后再看趋势。", "Log today's weight and follow the trend over time.")}
            action={<Button variant="outline" onClick={() => setDialogOpen(true)}>{t("记录体重", "Log weight")}</Button>} />
        </CollectionFeedback> : chartData.length >= 2 ? (
          <TrendLine
            data={filteredRecords.map((record: any) => ({
              key: record.date,
              label: format(new Date(record.date), lang === "zh" ? "M月d日" : "MMM d", { locale: lang === "zh" ? zhCN : undefined }),
              axisLabel: format(new Date(record.date), "MM/dd"),
              values: {
                weight: Number(record.weight),
                ...(targetWeight && showTarget ? { target: targetWeight } : {}),
              },
            }))}
            series={[
              { key: "weight", label: t("体重", "Weight"), color: "hsl(var(--cat-teal))", area: true },
              ...(targetWeight && showTarget ? [{ key: "target", label: t("目标", "Target"), color: "hsl(var(--cat-green))", dashed: true, area: false }] : []),
            ]}
            label={t("体重趋势", "Weight trend")}
            unit="kg"
            height={220}
            formatValue={(value) => value.toFixed(1)}
            emptyLabel={t("暂无数据", "No data")}
            onActiveChange={(_index, datum) => {
              const value = datum?.values.weight;
              setScrubbedWeight(typeof value === "number" ? value : null);
            }}
          />
        ) : (
          <Paragraph className="text-xs text-muted-foreground text-center py-8">{t("需要至少2条记录才能显示曲线图", "At least 2 records needed to display chart")}</Paragraph>
        )}

        {records.length > 0 && (
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {[...records].reverse().filter((r, i) => i < 20 || r.id === target.get("focus")).map((r: any) => (
              <div key={r.id} data-search-id={r.id} className="flex items-center justify-between text-sm py-1">
                <span className="text-muted-foreground">{format(new Date(r.date), "MM/dd EEE", { locale: lang === "zh" ? zhCN : undefined })}</span>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{r.weight} kg</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5 text-destructive"
                    onClick={() => deleteMutation.mutate(r.id)}
                    aria-label={t(`删除 ${format(new Date(r.date), "MM/dd")} 体重记录`, `Delete weight record for ${format(new Date(r.date), "MM/dd")}`)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

      </CardContent>
    </Card>
  );
}

// ========== Measurement Tracker ==========
const MEASUREMENT_FIELDS = [
  { key: "waist", label: "腰围", color: "hsl(var(--cat-orange))" },
  { key: "hip", label: "臀围", color: "hsl(var(--cat-purple))" },
  { key: "chest", label: "胸围", color: "hsl(var(--cat-blue))" },
  { key: "arm", label: "臂围", color: "hsl(var(--cat-green))" },
  { key: "thigh", label: "大腿围", color: "hsl(var(--cat-teal))" },
] as const;

function MeasurementTracker() {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.location.hash === "#measurements") card.current?.scrollIntoView({ block: "start" });
  }, []);
  const { t, lang } = useLang();
  const { isDemo, addRecord, updateRecord, deleteRecord: demoDeleteRecord } = useDemoMode();
  const { data: records = [], isLoading, error, refetch } = useMeasurementRecords();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const target = useSearchTarget();
  const [timeRange, setTimeRange] = useState<TimeRange>("month");
  const [form, setForm] = useState<Record<string, string>>({ date: format(new Date(), "yyyy-MM-dd") });

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (isDemo) {
        const existing = (records as any[]).find((r: any) => r.date === payload.date);
        if (existing) {
          updateRecord("measurement_records", existing.id, payload);
        } else {
          addRecord("measurement_records", { ...payload, user_id: "demo-user" });
        }
        return payload;
      }
      const { data, error } = await (supabase.from as any)("measurement_records")
        .upsert(payload, { onConflict: "user_id,date" }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["measurement_records"] }); setDialogOpen(false); toast({ title: t("已记录", "Logged") }); },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (isDemo) {
        demoDeleteRecord("measurement_records", id);
        return;
      }
      const { error } = await (supabase.from as any)("measurement_records").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["measurement_records"] }),
  });

  const filteredRecords = useMemo(() => filterByRange(records, timeRange), [records, timeRange]);

  const MEASUREMENT_LABELS: Record<string, string> = {
    "腰围": t("腰围", "Waist"), "臀围": t("臀围", "Hip"), "胸围": t("胸围", "Chest"),
    "臂围": t("臂围", "Arm"), "大腿围": t("大腿围", "Thigh"),
  };

  const chartData = filteredRecords.map((r: any) => {
    const point: any = { date: format(new Date(r.date), "MM/dd") };
    MEASUREMENT_FIELDS.forEach(({ key, label }) => {
      if (r[key] != null) point[MEASUREMENT_LABELS[label] || label] = Number(r[key]);
    });
    return point;
  });

  const latest = records.length > 0 ? records[records.length - 1] : null;

  return (
    <Card ref={card} id="measurements" className="scroll-mt-24">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">{t("围度记录", "Body Measurements")}</CardTitle>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm" className="h-7"><Plus className="h-3 w-3 mr-1" />{t("记录", "Log")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t("记录围度", "Log Measurements")} (cm)</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label htmlFor="wl-measure-date">{t("日期", "Date")}</Label><DateField id="wl-measure-date" label={t("日期", "Date")} value={form.date || ""} onChange={(date) => setForm({ ...form, date })} /></div>
              {MEASUREMENT_FIELDS.map(({ key, label }) => (
                <div key={key}>
                  <Label htmlFor={`wl-measure-${key}`}>{MEASUREMENT_LABELS[label] || label} (cm)</Label>
                  <Input id={`wl-measure-${key}`} type="number" step="0.1" value={form[key] || ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              ))}
              <Button className="w-full" onClick={() => {
                const payload: any = { date: form.date };
                MEASUREMENT_FIELDS.forEach(({ key }) => { if (form[key]) payload[key] = Number(form[key]); });
                saveMutation.mutate(payload);
              }}>{t("保存", "Save")}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="space-y-4">
        {latest && (
          <div className="grid grid-cols-5 gap-2 text-center">
            {MEASUREMENT_FIELDS.map(({ key, label, color }) => (
              <div key={key}>
                <div className="text-lg font-bold font-mono-data" style={{ color }}>{latest[key] != null ? `${latest[key]}` : "-"}</div>
                <div className="text-[10px] text-muted-foreground">{MEASUREMENT_LABELS[label] || label}</div>
              </div>
            ))}
          </div>
        )}

        <RangeSwitch value={timeRange} onChange={setTimeRange} />

        {records.length === 0 ? <CollectionFeedback loading={isLoading} error={error} retry={refetch}>
          <EmptyState figure={moduleFigure.measurements} compact surface="card" title={t("换一把尺子，看见改变", "Another way to see your progress")}
            hint={t("记录腰围等身体尺寸，与过去的自己比较。", "Track body measurements and compare with your earlier records.")}
            action={<Button variant="outline" onClick={() => setDialogOpen(true)}>{t("记录围度", "Log measurements")}</Button>} />
        </CollectionFeedback> : chartData.length >= 2 ? (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} className="fill-muted-foreground" />
              <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11 }} className="fill-muted-foreground" />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {MEASUREMENT_FIELDS.map(({ label, color }) => (
                <Line key={label} type="monotone" dataKey={MEASUREMENT_LABELS[label] || label} stroke={color} strokeWidth={2} dot={{ r: 2 }} connectNulls />
              ))}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <Paragraph className="text-xs text-muted-foreground text-center py-8">{t("需要至少2条记录才能显示曲线图", "At least 2 records needed to display chart")}</Paragraph>
        )}

        {records.length > 0 && (
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {[...records].reverse().filter((r, i) => i < 20 || r.id === target.get("focus")).map((r: any) => (
              <div key={r.id} data-search-id={r.id} className="flex items-center justify-between text-sm py-1">
                <span className="text-muted-foreground">{format(new Date(r.date), "MM/dd EEE", { locale: lang === "zh" ? zhCN : undefined })}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs">
                    {MEASUREMENT_FIELDS.filter(({ key }) => r[key] != null).map(({ key, label }) => `${MEASUREMENT_LABELS[label] || label}${r[key]}`).join(" / ")}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5 text-destructive"
                    onClick={() => deleteMutation.mutate(r.id)}
                    aria-label={t(`删除 ${format(new Date(r.date), "MM/dd")} 围度记录`, `Delete measurement record for ${format(new Date(r.date), "MM/dd")}`)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

      </CardContent>
    </Card>
  );
}

// ========== Main Page ==========
export default function WeightLossPage() {
  const { t, lang } = useLang();
  const { data: settings, isLoading, error, refetch } = useSettings();
  const readingSettings = Boolean(!settings && isLoading && !error);
  const showSettingsSkeleton = useDelayedBusy(readingSettings);
  const updateSettings = useUpdateSettings();
  const { toast } = useToast();
  const [editStart, setEditStart] = useState<string>("");
  const [editStartMin, setEditStartMin] = useState<string>("0");
  const [editTarget, setEditTarget] = useState<string>("");

  useEffect(() => {
    if (settings) {
      setEditStart(String((settings as any).fasting_start_hour ?? 12));
      setEditStartMin(String((settings as any).fasting_start_minute ?? 0));
      setEditTarget(String((settings as any).target_weight ?? ""));
    }
  }, [settings]);

  const startHour = settings?.fasting_start_hour ?? 12;
  const startMinute = settings?.fasting_start_minute ?? 0;
  const targetWeight = settings?.target_weight ? Number(settings.target_weight) : null;

  const handleSaveSettings = async () => {
    const h = parseInt(editStart);
    const m = parseInt(editStartMin) || 0;
    if (isNaN(h) || h < 0 || h > 23) return;
    if (m < 0 || m > 59) return;
    const tw = editTarget ? Number(editTarget) : null;
    await updateSettings.mutateAsync({ fasting_start_hour: h, fasting_start_minute: m, target_weight: tw } as any);
    toast({ title: t("设置已保存", "Settings saved") });
  };

  return (
    <AppLayout title={t("减肥专项", "Weight Loss")} titleAdornment={<ShareCardTrigger module="weight" />}>
      <div className="space-y-4">
        {settings && !showSettingsSkeleton ? <FastingTimer startHour={startHour} startMinute={startMinute} /> :
          <CollectionFeedback loading={!error && (readingSettings || showSettingsSkeleton)} error={!settings} errorTitle={t("暂时无法读取断食和体重目标设置", "Fasting and target weight settings could not be loaded")} retry={refetch}
            skeleton={<div className={`min-h-32 rounded-md bg-muted ${showSettingsSkeleton ? "" : "invisible"}`} />}>{null}</CollectionFeedback>}
        <TodayCalorieSummary />
        <WeightTracker targetWeight={targetWeight} />
        <MeasurementTracker />

        {settings && <Card>
          <CardHeader><CardTitle className="text-base">{t("设置", "Settings")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="wl-eating-start-h" className="shrink-0">{t("进食开始", "Eating starts at")}</Label>
              <Input id="wl-eating-start-h" type="number" min={0} max={23} value={editStart} onChange={(e) => setEditStart(e.target.value)} className="w-20" aria-label={t("时", "Hour")} />
              <span className="text-sm text-muted-foreground">{t("时", "h")}</span>
              <Input id="wl-eating-start-m" type="number" min={0} max={59} step={5} value={editStartMin} onChange={(e) => setEditStartMin(e.target.value)} className="w-20" aria-label={t("分", "Minute")} />
              <span className="text-sm text-muted-foreground">{t("分", "m")}</span>
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="wl-target-weight" className="shrink-0">{t("目标体重", "Target Weight")}</Label>
              <Input id="wl-target-weight" type="number" step="0.1" value={editTarget} onChange={(e) => setEditTarget(e.target.value)} className="w-24" placeholder="kg" />
              <span className="text-sm text-muted-foreground">kg</span>
            </div>
            <Button size="sm" onClick={handleSaveSettings}>{t("保存设置", "Save Settings")}</Button>
            <Paragraph className="text-xs text-muted-foreground">
              {t("进食时段", "Eating window")}：{startHour}:{String(startMinute).padStart(2, "0")} - {Math.floor(((startHour * 60 + startMinute) + 8 * 60) / 60) % 24}:{String(((startHour * 60 + startMinute) + 8 * 60) % 60).padStart(2, "0")} | {t("时区", "Timezone")}：{Intl.DateTimeFormat().resolvedOptions().timeZone}
            </Paragraph>
          </CardContent>
        </Card>}
      </div>
    </AppLayout>
  );
}
