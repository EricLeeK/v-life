import { useRef, useCallback } from "react";
import { format, isBefore, isEqual } from "date-fns";
import { Check } from "lucide-react";

const HOUR_HEIGHT = 60;
const VISIBLE_START = 0;
const VISIBLE_END = 24;
const TOTAL_HOURS = VISIBLE_END - VISIBLE_START;
const SNAP_MINUTES = 15;

const IMPORTANCE_COLORS: Record<string, string> = {
  "紧急": "hsl(var(--sched-coral))",
  "重要": "hsl(var(--sched-peach))",
  "普通": "hsl(var(--sched-sky))",
  "低": "hsl(var(--sched-stone))",
};

export { HOUR_HEIGHT, VISIBLE_START, VISIBLE_END, TOTAL_HOURS, SNAP_MINUTES, IMPORTANCE_COLORS };

export function timeToY(date: Date): number {
  const hours = date.getHours() + date.getMinutes() / 60;
  return (hours - VISIBLE_START) * HOUR_HEIGHT;
}

export function yToTime(y: number, dayDate: Date): Date {
  const totalMinutes = ((y / HOUR_HEIGHT) + VISIBLE_START) * 60;
  const snapped = Math.max(0, Math.min(TOTAL_HOURS * 60, Math.round(totalMinutes / SNAP_MINUTES) * SNAP_MINUTES));
  const isNextDayMidnight = snapped >= TOTAL_HOURS * 60;
  const hours = isNextDayMidnight ? 0 : Math.floor(snapped / 60);
  const minutes = isNextDayMidnight ? 0 : snapped % 60;
  const d = new Date(dayDate);
  d.setHours(hours, minutes, 0, 0);
  if (isNextDayMidnight) d.setDate(d.getDate() + 1);
  return d;
}

export function clipEventToDay(event: { start_time: string; end_time: string }, day?: Date) {
  const eventStart = new Date(event.start_time);
  const eventEnd = new Date(event.end_time);
  const dayStart = day ? new Date(day) : null;
  if (dayStart) dayStart.setHours(0, 0, 0, 0);
  const dayEnd = dayStart ? new Date(dayStart) : null;
  if (dayEnd) dayEnd.setDate(dayEnd.getDate() + 1);
  const startDate = dayStart && isBefore(eventStart, dayStart) ? dayStart : eventStart;
  const endDate = dayEnd && isBefore(dayEnd, eventEnd) ? dayEnd : eventEnd;
  const safeEndDate = isBefore(endDate, startDate) || isEqual(endDate, startDate)
    ? new Date(startDate.getTime() + SNAP_MINUTES * 60 * 1000)
    : endDate;
  return { eventStart, eventEnd, dayEnd, startDate, safeEndDate };
}

export function EventBlock({
  event,
  day,
  onEdit,
  onDragEnd,
  leftPct = 0,
  widthPct = 100,
  zOrder = 10,
  rightInset = 0,
}: {
  event: any;
  day?: Date;
  onEdit: (e: any) => void;
  onDragEnd: (id: string, newStart: Date, newEnd: Date) => void;
  leftPct?: number;
  widthPct?: number;
  zOrder?: number;
  rightInset?: number;
}) {
  const { eventStart, eventEnd, dayEnd, startDate, safeEndDate } = clipEventToDay(event, day);
  const color = event.color || IMPORTANCE_COLORS[event.importance || "普通"] || "hsl(var(--sched-sky))";

  const top = timeToY(startDate);
  const bottom = dayEnd && safeEndDate.getTime() === dayEnd.getTime()
    ? TOTAL_HOURS * HOUR_HEIGHT
    : timeToY(safeEndDate);
  const height = Math.max(bottom - top, HOUR_HEIGHT / 4);

  const isCompleted = event.status === "已完成";
  const isCancelled = event.status === "已取消";
  const isInProgress = event.status === "进行中";
  const isCompact = height <= 30;
  const isTall = height >= 68;

  const dragState = useRef<{ mode: "move" | "resize"; startY: number; origTop: number; origHeight: number; dragged: boolean } | null>(null);
  const blockRef = useRef<HTMLDivElement>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent, mode: "move" | "resize") => {
    e.stopPropagation();
    e.preventDefault();
    dragState.current = { mode, startY: e.clientY, origTop: top, origHeight: height, dragged: false };
    if (blockRef.current) blockRef.current.style.transition = "none";

    const onMouseMove = (ev: MouseEvent) => {
      if (!dragState.current || !blockRef.current) return;
      const dy = ev.clientY - dragState.current.startY;
      if (Math.abs(dy) > 3) dragState.current.dragged = true;
      if (dragState.current.mode === "move") {
        const maxTop = TOTAL_HOURS * HOUR_HEIGHT - dragState.current.origHeight;
        const newTop = Math.max(0, Math.min(maxTop, dragState.current.origTop + dy));
        blockRef.current.style.top = `${newTop}px`;
      } else {
        const maxHeight = TOTAL_HOURS * HOUR_HEIGHT - dragState.current.origTop;
        const newHeight = Math.max(HOUR_HEIGHT / 4, Math.min(maxHeight, dragState.current.origHeight + dy));
        blockRef.current.style.height = `${newHeight}px`;
      }
    };

    const onMouseUp = (ev: MouseEvent) => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      if (!dragState.current) return;
      const wasDragged = dragState.current.dragged;
      const dy = ev.clientY - dragState.current.startY;
      const dayDate = new Date(startDate);
      dayDate.setHours(0, 0, 0, 0);
      if (wasDragged) {
        if (dragState.current.mode === "move") {
          const newTop = Math.max(0, dragState.current.origTop + dy);
          const duration = Math.max(SNAP_MINUTES * 60 * 1000, eventEnd.getTime() - eventStart.getTime());
          const newStart = yToTime(newTop, dayDate);
          const newEnd = new Date(newStart.getTime() + duration);
          if (blockRef.current) {
            blockRef.current.style.transition = "top var(--duration-md) var(--ease-spring)";
            blockRef.current.style.top = `${timeToY(newStart)}px`;
          }
          onDragEnd(event.id, newStart, newEnd);
        } else {
          const maxHeight = TOTAL_HOURS * HOUR_HEIGHT - dragState.current.origTop;
          const newHeight = Math.max(HOUR_HEIGHT / 4, Math.min(maxHeight, dragState.current.origHeight + dy));
          const newEnd = yToTime(dragState.current.origTop + newHeight, dayDate);
          onDragEnd(event.id, eventStart, newEnd);
        }
      } else if (mode === "move") {
        onEdit(event);
      }
      dragState.current = null;
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }, [top, height, startDate, eventStart, eventEnd, event, onDragEnd, onEdit]);

  const isDefaultSpan = leftPct === 0 && widthPct === 100;
  const positionStyle: React.CSSProperties = isDefaultSpan
    ? {
        left: "4px",
        right: `${4 + rightInset}px`,
      }
    : {
        left: `calc((100% - ${rightInset}px) * ${leftPct / 100} + 3px)`,
        width: `calc((100% - ${rightInset}px) * ${widthPct / 100} - 6px)`,
      };

  const startStr = format(startDate, "HH:mm");
  const endStr = format(safeEndDate, "HH:mm");

  return (
    <div
      ref={blockRef}
      data-search-id={event.id}
      role="button"
      tabIndex={0}
      aria-label={`${event.title} ${startStr} - ${endStr}`}
      className={`absolute cursor-pointer select-none motion-reduce:!transition-none group focus-visible:outline-none hover:!z-30 ${
        height <= 20 ? "pb-[2px]" : "pb-[3px]"
      } ${isCancelled ? "opacity-45" : isCompleted ? "opacity-65" : ""}`}
      style={{
        ...positionStyle,
        top: `${top}px`,
        height: `${height}px`,
        zIndex: zOrder,
        transition: "top var(--duration-md) var(--ease-spring)",
      }}
      onMouseDown={(e) => handleMouseDown(e, "move")}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
          e.preventDefault();
          onEdit(event);
        }
      }}
    >
      <div
        className="relative h-full w-full rounded-[7px] overflow-hidden group-focus-visible:ring-2 group-focus-visible:ring-primary"
        style={{
          background: `color-mix(in srgb, ${color} 13%, hsl(var(--card)))`,
          boxShadow: `0 0 0 1.5px hsl(var(--card)), inset 0 0 0 1px color-mix(in srgb, ${color} 26%, transparent), 0 1px 2px rgba(0, 0, 0, 0.04)`,
        }}
      >
        {/* Left accent bar — inset concentric with 7px corner radius */}
        <div
          aria-hidden="true"
          className={`absolute left-[4px] w-[3px] rounded-full pointer-events-none ${
            isCompact ? "top-[4px] bottom-[4px]" : "top-[6px] bottom-[6px]"
          }`}
          style={{ backgroundColor: color }}
        />

        {isCompact ? (
          <div className="h-full pl-[13px] pr-2 flex items-center justify-between gap-1.5 overflow-hidden">
            <div className="flex items-center gap-1 min-w-0">
              {isCompleted && <Check className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />}
              {isInProgress && (
                <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} aria-hidden="true" />
              )}
              <span className={`text-[11px] font-semibold text-foreground truncate leading-none ${isCompleted || isCancelled ? "line-through text-muted-foreground" : ""}`}>
                {event.title}
              </span>
            </div>
            <span className="text-[10px] font-mono-data tabular-nums text-muted-foreground shrink-0 leading-none">
              {startStr}
            </span>
          </div>
        ) : (
          <div className="h-full pl-[13px] pr-2 py-1.5 flex flex-col gap-0.5 overflow-hidden">
            <div className="flex items-center gap-1 min-w-0">
              {isCompleted && <Check className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />}
              {isInProgress && (
                <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} aria-hidden="true" />
              )}
              <span className={`text-xs font-semibold text-foreground truncate leading-tight ${isCompleted || isCancelled ? "line-through text-muted-foreground" : ""}`}>
                {event.title}
              </span>
            </div>
            <span className="text-[11px] font-mono-data tabular-nums text-muted-foreground leading-tight truncate">
              {startStr} – {endStr}
            </span>
            {isTall && event.notes && (
              <p className="text-[11px] text-muted-foreground/85 leading-snug line-clamp-2 mt-0.5">
                {event.notes}
              </p>
            )}
          </div>
        )}

        {/* Subtle centered resize pill */}
        <div
          className="absolute bottom-0 left-0 right-0 h-2.5 cursor-s-resize flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          onMouseDown={(e) => handleMouseDown(e, "resize")}
        >
          <span
            className="w-7 h-[3px] rounded-full"
            style={{ backgroundColor: `color-mix(in srgb, ${color} 55%, transparent)` }}
          />
        </div>
      </div>
    </div>
  );
}
