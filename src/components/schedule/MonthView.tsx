import { useMemo, useState, useEffect, useRef } from "react";
import { useLang } from "@/contexts/LanguageContext";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  isSameMonth,
  isSameDay,
  differenceInMinutes,
} from "date-fns";
import { zhCN } from "date-fns/locale";
import { Plus, Check, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IMPORTANCE_COLORS, clipEventToDay } from "./EventBlock";

function defaultSelectedDate(baseDate: Date, today: Date): Date {
  const target = isSameMonth(today, baseDate) ? today : startOfMonth(baseDate);
  const d = new Date(target);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDuration(minutes: number, lang: string): string {
  if (minutes < 60) return lang === "zh" ? `${minutes}分钟` : `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return lang === "zh" ? `${h}小时` : `${h}h`;
  return lang === "zh" ? `${h}小时${m}分` : `${h}h ${m}m`;
}

export function MonthView({
  baseDate,
  events,
  onEdit,
  onCreateAt,
}: {
  baseDate: Date;
  events: any[];
  onEdit: (e: any) => void;
  onCreateAt: (start: Date, end: Date) => void;
}) {
  const { t, lang } = useLang();
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const [selectedDate, setSelectedDate] = useState<Date>(() => defaultSelectedDate(baseDate, today));
  const weeksGridRef = useRef<HTMLDivElement>(null);
  const [maxRowsPerCell, setMaxRowsPerCell] = useState(4);

  useEffect(() => {
    setSelectedDate((prev) => (isSameMonth(prev, baseDate) ? prev : defaultSelectedDate(baseDate, today)));
  }, [baseDate, today]);

  const monthStart = startOfMonth(baseDate);
  const monthEnd = endOfMonth(baseDate);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const weeks = useMemo(() => {
    const rows: Date[][] = [];
    let day = calStart;
    while (day <= calEnd) {
      const week: Date[] = [];
      for (let i = 0; i < 7; i++) {
        week.push(day);
        day = addDays(day, 1);
      }
      rows.push(week);
    }
    return rows;
  }, [calStart, calEnd]);

  useEffect(() => {
    const el = weeksGridRef.current;
    if (!el) return;

    const recompute = () => {
      const gridHeight = el.clientHeight;
      if (gridHeight <= 0) return;
      const rowHeight = gridHeight / weeks.length;
      // p-1.5 (12px) + date row (24px) + gap (4px) = 40px overhead; each event row is 20px + 2px gap
      const available = rowHeight - 40;
      const fits = Math.max(1, Math.floor((available + 2) / 22));
      setMaxRowsPerCell(fits);
    };

    recompute();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(recompute);
    observer.observe(el);
    return () => observer.disconnect();
  }, [weeks.length]);

  const getEventsForDay = (day: Date) => {
    const dayStart = new Date(day);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    return events
      .filter((e: any) => {
        const start = new Date(e.start_time);
        const end = new Date(e.end_time);
        return start < dayEnd && end > dayStart;
      })
      .sort((a: any, b: any) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
  };

  const openCreateForDay = (day: Date) => {
    const start = new Date(day);
    start.setHours(9, 0, 0, 0);
    const end = new Date(day);
    end.setHours(10, 0, 0, 0);
    onCreateAt(start, end);
  };

  const weekDays =
    lang === "zh"
      ? ["一", "二", "三", "四", "五", "六", "日"]
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const selectedDayEvents = useMemo(() => getEventsForDay(selectedDate), [selectedDate, events]);
  const selectedIsToday = isSameDay(selectedDate, today);

  const selectedDateTitle =
    lang === "zh"
      ? format(selectedDate, "M月d日 · EEEE", { locale: zhCN })
      : format(selectedDate, "EEE, MMM d");

  return (
    <div className="h-full min-h-0 flex flex-col lg:flex-row border border-border rounded-xl overflow-hidden bg-card">
      {/* Left: Full-height Month Grid */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Week header */}
        <div className="grid grid-cols-7 shrink-0 border-b border-border bg-muted/35">
          {weekDays.map((d, idx) => {
            const isWeekend = idx >= 5;
            return (
              <div
                key={d}
                className={`py-2 text-center text-xs font-medium ${
                  isWeekend ? "text-muted-foreground/75" : "text-muted-foreground"
                }`}
              >
                {d}
              </div>
            );
          })}
        </div>

        {/* Weeks — evenly fill remaining height */}
        <div
          ref={weeksGridRef}
          className="flex-1 min-h-0 grid"
          style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(0, 1fr))` }}
        >
          {weeks.map((week, wi) => (
            <div
              key={wi}
              className="grid grid-cols-7 min-h-0 border-b border-border/70 last:border-b-0"
            >
              {week.map((day, di) => {
                const isCurrentMonth = isSameMonth(day, baseDate);
                const isToday = isSameDay(day, today);
                const isSelected = isSameDay(day, selectedDate);
                const isWeekend = di >= 5;
                const dayEvents = getEventsForDay(day);

                return (
                  <div
                    key={day.toISOString()}
                    role="button"
                    tabIndex={0}
                    aria-label={format(day, "yyyy-MM-dd")}
                    aria-pressed={isSelected}
                    className={`min-w-0 min-h-[76px] lg:min-h-0 p-1.5 border-r border-border/70 last:border-r-0 flex flex-col gap-1 cursor-pointer select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary overflow-hidden ${
                      isSelected
                        ? "bg-cat-blue-bg/55 shadow-[inset_0_0_0_1.5px_hsl(var(--cat-blue)/0.55)]"
                        : !isCurrentMonth
                        ? "bg-muted/20 text-muted-foreground/50 hover:bg-muted/35"
                        : isWeekend
                        ? "bg-muted/15 hover:bg-muted/35"
                        : "hover:bg-muted/30"
                    }`}
                    onClick={() => setSelectedDate(day)}
                    onDoubleClick={() => openCreateForDay(day)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedDate(day);
                      }
                    }}
                  >
                    {/* Date number row */}
                    <div className="flex items-center justify-between gap-1 shrink-0">
                      <span
                        className={`text-xs font-medium leading-none flex items-center justify-center ${
                          isToday
                            ? "bg-cat-blue text-primary-foreground rounded-full w-6 h-6 font-semibold"
                            : isSelected
                            ? "text-cat-blue font-semibold px-1"
                            : isCurrentMonth
                            ? "text-foreground/85 px-1"
                            : "text-muted-foreground/55 px-1"
                        }`}
                      >
                        {format(day, "d")}
                      </span>
                    </div>

                    {/* Event rows: dot + title per line, fill cell height then overflow as "+ n 个日程" */}
                    {dayEvents.length > 0 && (() => {
                      const hasOverflow = dayEvents.length > maxRowsPerCell;
                      const visibleCount = hasOverflow ? Math.max(1, maxRowsPerCell - 1) : dayEvents.length;
                      const hiddenCount = dayEvents.length - visibleCount;
                      return (
                        <div className="flex-1 min-h-0 flex flex-col gap-0.5 overflow-hidden">
                          {dayEvents.slice(0, visibleCount).map((ev: any) => {
                            const color =
                              ev.color ||
                              IMPORTANCE_COLORS[ev.importance || "普通"] ||
                              "hsl(var(--sched-sky))";
                            const isDone = ev.status === "已完成";
                            const isCancelled = ev.status === "已取消";
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                aria-label={`${ev.title} ${format(new Date(ev.start_time), "HH:mm")}`}
                                title={`${format(new Date(ev.start_time), "HH:mm")} ${ev.title}`}
                                className={`h-5 w-full flex items-center gap-1.5 px-1 rounded text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary ${
                                  isDone || isCancelled ? "opacity-50" : ""
                                }`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedDate(day);
                                  onEdit(ev);
                                }}
                              >
                                <span
                                  aria-hidden="true"
                                  className="h-[7px] w-[7px] rounded-full shrink-0"
                                  style={{ backgroundColor: color }}
                                />
                                <span
                                  className={`text-[11.5px] leading-none truncate ${
                                    isDone || isCancelled
                                      ? "line-through text-muted-foreground"
                                      : "text-foreground/90"
                                  }`}
                                >
                                  {ev.title}
                                </span>
                              </button>
                            );
                          })}
                          {hiddenCount > 0 && (
                            <div className="h-5 px-1 flex items-center text-[11px] font-medium text-muted-foreground leading-none truncate">
                              {t(`+ ${hiddenCount} 个日程`, `+ ${hiddenCount} more`)}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Right: Selected Day Agenda Panel */}
      <aside
        aria-label={t("选中日期日程详情", "Selected day agenda")}
        className="w-full lg:w-[300px] xl:w-[330px] shrink-0 max-h-[240px] lg:max-h-none border-t lg:border-t-0 lg:border-l border-border bg-muted/15 flex flex-col min-h-0"
      >
        <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2 shrink-0 bg-card/60">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold text-foreground truncate">
                {selectedDateTitle}
              </h2>
              {selectedIsToday && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-cat-blue-bg text-cat-blue shrink-0">
                  {t("今天", "Today")}
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {selectedDayEvents.length > 0
                ? t(`共 ${selectedDayEvents.length} 项日程`, `${selectedDayEvents.length} events`)
                : t("暂无日程安排", "No events scheduled")}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-2.5 text-xs shrink-0"
            onClick={() => openCreateForDay(selectedDate)}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            {t("新建", "New")}
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pl-3 pr-4 py-3 space-y-2">
          {selectedDayEvents.length === 0 ? (
            <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center px-4 py-6 text-muted-foreground">
              <CalendarDays className="h-7 w-7 mb-2 opacity-35" aria-hidden="true" />
              <p className="text-xs">{t("这一天还没有安排", "Nothing planned for this day")}</p>
              <button
                type="button"
                className="mt-2 text-xs font-medium text-cat-blue hover:underline underline-offset-2"
                onClick={() => openCreateForDay(selectedDate)}
              >
                {t("+ 添加日程", "+ Schedule an event")}
              </button>
            </div>
          ) : (
            <div role="list" className="space-y-2">
              {selectedDayEvents.map((ev: any) => {
                const color =
                  ev.color ||
                  IMPORTANCE_COLORS[ev.importance || "普通"] ||
                  "hsl(var(--sched-sky))";
                const { startDate, safeEndDate } = clipEventToDay(ev, selectedDate);
                const mins = Math.max(15, differenceInMinutes(safeEndDate, startDate));
                const isDone = ev.status === "已完成";
                const isCancelled = ev.status === "已取消";
                const isInProgress = ev.status === "进行中";

                return (
                  <div
                    key={ev.id}
                    role="listitem"
                    tabIndex={0}
                    onClick={() => onEdit(ev)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onEdit(ev);
                      }
                    }}
                    className={`relative rounded-[8px] bg-card border border-border/80 pl-3.5 pr-3 py-2.5 cursor-pointer transition-all hover:border-border hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      isCancelled ? "opacity-50" : isDone ? "opacity-65" : ""
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute left-[4px] top-[7px] bottom-[7px] w-[3px] rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isDone && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        )}
                        {isInProgress && (
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`text-xs font-semibold text-foreground leading-snug break-words ${
                            isDone || isCancelled ? "line-through text-muted-foreground" : ""
                          }`}
                        >
                          {ev.title}
                        </span>
                      </div>
                      <span className="text-[10.5px] font-mono-data tabular-nums text-muted-foreground shrink-0">
                        {formatDuration(mins, lang)}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="font-mono-data tabular-nums">
                        {format(startDate, "HH:mm")} – {format(safeEndDate, "HH:mm")}
                      </span>
                      {ev.status && ev.status !== "未开始" && (
                        <span
                          className="text-[10px] px-1.5 py-[1px] rounded font-medium"
                          style={{
                            background: `color-mix(in srgb, ${color} 14%, transparent)`,
                            color,
                          }}
                        >
                          {t(ev.status, {
                            "进行中": "In Progress",
                            "已完成": "Done",
                            "已取消": "Cancelled",
                          }[ev.status as string] || ev.status)}
                        </span>
                      )}
                    </div>

                    {ev.notes && (
                      <p className="mt-1.5 text-[11px] text-muted-foreground/90 leading-relaxed line-clamp-2">
                        {ev.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
