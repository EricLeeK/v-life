import { useRef, useCallback, useMemo } from "react";
import { EventBlock, HOUR_HEIGHT, TOTAL_HOURS, clipEventToDay, timeToY, yToTime } from "./EventBlock";

interface PositionedEvent {
  event: any;
  leftPct: number;
  widthPct: number;
  zOrder: number;
}

// Minimum vertical clearance (in px, 1px = 1min at HOUR_HEIGHT=60) before a later
// overlapping event can cascade from the left instead of splitting side-by-side.
const HEADER_CLEARANCE_PX = 40;
const CASCADE_STEP_PCT = 7;

function layoutOverlappingEvents(events: any[], day: Date): PositionedEvent[] {
  if (events.length === 0) return [];
  if (events.length === 1) {
    return [{ event: events[0], leftPct: 0, widthPct: 100, zOrder: 10 }];
  }

  const items = events.map((event) => {
    const { dayEnd, startDate, safeEndDate } = clipEventToDay(event, day);
    const start = timeToY(startDate);
    const rawEnd = dayEnd && safeEndDate.getTime() === dayEnd.getTime()
      ? TOTAL_HOURS * HOUR_HEIGHT
      : timeToY(safeEndDate);
    const end = Math.max(rawEnd, start + HOUR_HEIGHT / 4);
    return { event, start, end, col: 0 };
  });

  items.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));

  const results: PositionedEvent[] = [];
  let cluster: typeof items = [];
  let clusterMaxEnd = -1;

  const overlaps = (a: typeof items[number], b: typeof items[number]) =>
    a.start < b.end - 0.5 && b.start < a.end - 0.5;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];

    for (const item of cluster) {
      let col = colEnds.findIndex((endY) => endY <= item.start + 0.5);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.end);
      } else {
        colEnds[col] = item.end;
      }
      item.col = col;
    }

    const totalCols = Math.max(1, colEnds.length);

    // 1. Compute left offset per item (Google Calendar cascade vs side-by-side)
    const lefts = new Map<typeof items[number], number>();
    for (const item of cluster) {
      if (item.col === 0) {
        lefts.set(item, 0);
        continue;
      }
      const earlierColNeighbors = cluster.filter(
        (other) => other !== item && other.col < item.col && overlaps(item, other),
      );
      const needsSideBySide = earlierColNeighbors.some(
        (other) => other.start > item.start + 0.5 || item.start - other.start < HEADER_CLEARANCE_PX,
      );
      const leftPct = needsSideBySide
        ? (item.col / totalCols) * 100
        : Math.min(item.col * CASCADE_STEP_PCT, 45);
      lefts.set(item, leftPct);
    }

    // 2. Compute width per item based on higher-column overlapping neighbors
    for (const item of cluster) {
      const leftPct = lefts.get(item) ?? 0;
      const laterColNeighbors = cluster.filter(
        (other) => other !== item && other.col > item.col && overlaps(item, other),
      );

      let rightPct = 100;
      for (const other of laterColNeighbors) {
        const otherLeft = lefts.get(other) ?? 100;
        if (other.start >= item.start - 0.5 && other.start - item.start < HEADER_CLEARANCE_PX) {
          // Near-same start time: stop cleanly at the neighbor's left edge
          rightPct = Math.min(rightPct, otherLeft);
        } else if (other.start < item.start - 0.5) {
          // Higher-column neighbor started earlier and sits on top-right: tuck cleanly behind it
          rightPct = Math.min(rightPct, Math.min(100, otherLeft + 35));
        }
      }

      const widthPct = Math.max(20, rightPct - leftPct);
      results.push({
        event: item.event,
        leftPct,
        widthPct,
        zOrder: 10 + item.col,
      });
    }

    cluster = [];
    clusterMaxEnd = -1;
  };

  for (const item of items) {
    if (cluster.length === 0 || item.start < clusterMaxEnd - 0.5) {
      cluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.end);
    } else {
      flushCluster();
      cluster.push(item);
      clusterMaxEnd = item.end;
    }
  }
  flushCluster();

  return results;
}

export function DayColumn({ day, events, onEdit, onDragEnd, onCreateAt, isToday, isLastColumn }: {
  day: Date;
  events: any[];
  onEdit: (e: any) => void;
  onDragEnd: (id: string, newStart: Date, newEnd: Date) => void;
  onCreateAt: (start: Date, end: Date) => void;
  isToday?: boolean;
  isLastColumn?: boolean;
}) {
  const rightInset = isLastColumn ? 14 : 0;
  const colRef = useRef<HTMLDivElement>(null);
  const dragCreate = useRef<{ startY: number; indicator: HTMLDivElement | null } | null>(null);

  const positionedEvents = useMemo(() => layoutOverlappingEvents(events, day), [events, day]);

  const createAtDefaultTime = useCallback(() => {
    const start = new Date(day);
    start.setHours(9, 0, 0, 0);
    const end = new Date(start);
    end.setHours(10, 0, 0, 0);
    onCreateAt(start, end);
  }, [day, onCreateAt]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    // Only when the column itself is focused (not an event child)
    if ((e.target as HTMLElement) !== colRef.current) return;
    e.preventDefault();
    createAtDefaultTime();
  }, [createAtDefaultTime]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const col = colRef.current;
    if (!col) return;
    const rect = col.getBoundingClientRect();
    const y = e.clientY - rect.top + col.scrollTop;

    const indicator = document.createElement("div");
    indicator.className = "absolute left-1 right-1 rounded-lg pointer-events-none";
    indicator.style.cssText = `background: hsl(var(--primary) / 0.12); border: 1px dashed hsl(var(--primary) / 0.6); z-index: 5;`;
    indicator.style.top = `${y}px`;
    indicator.style.height = `${HOUR_HEIGHT}px`;
    col.appendChild(indicator);
    dragCreate.current = { startY: y, indicator };

    const onMouseMove = (ev: MouseEvent) => {
      if (!dragCreate.current?.indicator || !col) return;
      const rect2 = col.getBoundingClientRect();
      const currentY = ev.clientY - rect2.top + col.scrollTop;
      const topY = Math.min(dragCreate.current.startY, currentY);
      const bottomY = Math.max(dragCreate.current.startY, currentY);
      dragCreate.current.indicator.style.top = `${topY}px`;
      dragCreate.current.indicator.style.height = `${Math.max(HOUR_HEIGHT / 4, bottomY - topY)}px`;
    };

    const onMouseUp = (ev: MouseEvent) => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      if (!dragCreate.current || !col) return;
      const rect2 = col.getBoundingClientRect();
      const endY = ev.clientY - rect2.top + col.scrollTop;
      const topY = Math.min(dragCreate.current.startY, endY);
      const bottomY = Math.max(dragCreate.current.startY, endY);
      if (dragCreate.current.indicator) col.removeChild(dragCreate.current.indicator);
      dragCreate.current = null;
      if (bottomY - topY > 5) {
        const dayBase = new Date(day);
        dayBase.setHours(0, 0, 0, 0);
        const start = yToTime(topY, dayBase);
        const end = yToTime(bottomY, dayBase);
        if (end.getTime() - start.getTime() < 15 * 60 * 1000) {
          end.setTime(start.getTime() + 60 * 60 * 1000);
        }
        onCreateAt(start, end);
      }
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }, [day, onCreateAt]);

  return (
    <div
      ref={colRef}
      role="region"
      tabIndex={0}
      aria-label={`Schedule for ${day.toLocaleDateString()}. Press Enter or Space to add an event at 9:00 AM.`}
      className={`schedule-day-column border-l relative focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary ${isToday ? "bg-accent/30" : "border-border/50"}`}
      style={{ height: `${TOTAL_HOURS * HOUR_HEIGHT}px` }}
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
    >
      {Array.from({ length: TOTAL_HOURS * 2 }).map((_, i) => (
        <div key={i} className="absolute left-0 right-0 border-b"
          style={{
            top: `${i * (HOUR_HEIGHT / 2)}px`,
            borderColor: i % 2 === 0 ? "hsl(var(--border))" : "hsl(var(--border) / 0.3)",
          }} />
      ))}
      {positionedEvents.map(({ event, leftPct, widthPct, zOrder }) => (
        <EventBlock
          key={event.id}
          event={event}
          day={day}
          onEdit={onEdit}
          onDragEnd={onDragEnd}
          leftPct={leftPct}
          widthPct={widthPct}
          zOrder={zOrder}
          rightInset={rightInset}
        />
      ))}
    </div>
  );
}
