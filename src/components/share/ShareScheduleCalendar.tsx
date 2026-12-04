import { PrunableArmedOverlay } from "./PrunableBlock";
import type { ScheduleCardModel } from "./shareModels";

interface ShareScheduleCalendarProps {
  calendar: NonNullable<ScheduleCardModel["calendar"]>;
  prunedIds: Set<string>;
  interactive?: boolean;
  armedId?: string | null;
  onPruneAction?: (id: string, label: string) => void;
  zh: boolean;
}

export function ShareScheduleCalendar({
  calendar,
  prunedIds,
  interactive = false,
  armedId = null,
  onPruneAction,
  zh,
}: ShareScheduleCalendarProps) {
  const dayCount = calendar.days.length;
  const gridCols = `44px repeat(${dayCount}, minmax(0, 1fr))`;
  const hasVisibleEvents = calendar.days.some((col) =>
    col.events.some((ev) => !prunedIds.has(ev.id)),
  );

  return (
    <div className="vlife-sched-cal">
      {/* Day column header bar */}
      <div
        className="vlife-sched-cal-head"
        style={{ gridTemplateColumns: gridCols }}
      >
        <div className="vlife-sched-cal-corner">
          {zh ? "时段" : "Time"}
        </div>
        {calendar.days.map((col) => (
          <div
            key={col.dateStr}
            className={`vlife-sched-cal-dayhead ${col.isToday ? "is-today" : ""}`}
          >
            <span className="vlife-sched-cal-weekday">{col.weekday}</span>
            <span
              className={`vlife-sched-cal-daynum ${col.monthPrefix ? "has-month" : ""}`}
            >
              {col.monthPrefix ? `${col.monthPrefix}${col.dayNum}` : col.dayNum}
            </span>
          </div>
        ))}
      </div>

      {/* Adaptive-height calendar grid body */}
      <div
        className="vlife-sched-cal-body"
        style={{ gridTemplateColumns: gridCols }}
      >
        <div className="vlife-sched-cal-gutter">
          <div
            className="vlife-sched-cal-track"
            style={{ height: `${calendar.gridHeightPx}px` }}
          >
            {calendar.ticks.map((tick) => (
              <span
                key={tick.label}
                className={`vlife-sched-cal-tick ${tick.major ? "is-major" : ""}`}
                style={{ top: `${tick.topPx}px` }}
              >
                {tick.label}
              </span>
            ))}
          </div>
        </div>

        {calendar.days.map((col) => (
          <div
            key={col.dateStr}
            className={`vlife-sched-cal-col ${col.isToday ? "is-today" : ""}`}
          >
            <div
              className="vlife-sched-cal-track"
              style={{ height: `${calendar.gridHeightPx}px` }}
            >
              {calendar.ticks.map((tick) => (
                <div
                  key={tick.label}
                  className={`vlife-sched-cal-hline ${tick.major ? "is-major" : ""}`}
                  style={{ top: `${tick.topPx}px` }}
                />
              ))}

              {col.events.map((ev) => {
                if (prunedIds.has(ev.id)) return null;
                const isArmed = Boolean(interactive && armedId === ev.id);
                const visualHeight = Math.max(22, ev.heightPx - 2);
                const isCompactEv = visualHeight < 34;
                const isTall = visualHeight >= 54;
                const isExtraTall = visualHeight >= 80;
                const isTightHorizontal =
                  ev.overlapCols >= 2 && dayCount >= 5;
                const showCompactTime =
                  isCompactEv && ev.overlapCols === 1 && dayCount <= 5;
                const timeText = isTightHorizontal
                  ? ev.timeLabel
                  : ev.timeRangeLabel;

                const titleText = !interactive
                  ? `${ev.title} (${ev.timeRangeLabel})`
                  : isArmed
                    ? zh
                      ? `${ev.title}（再次点击确认删除）`
                      : `${ev.title} (Click again to delete)`
                    : zh
                      ? `${ev.title}（点击标红，再点删除）`
                      : `${ev.title} (Click to mark, click again to delete)`;

                return (
                  <div
                    key={`${col.dateStr}-${ev.id}`}
                    data-share-match={ev.title}
                    data-prune-id={interactive ? ev.id : undefined}
                    data-prune-armed={isArmed ? "true" : undefined}
                    onClick={(e) => {
                      if (!interactive || !onPruneAction) return;
                      e.stopPropagation();
                      onPruneAction(ev.id, ev.title);
                    }}
                    title={titleText}
                    className={`vlife-sched-cal-event vlife-share-prunable ${
                      isCompactEv ? "is-compact-ev" : ""
                    } ${isTall ? "is-tall-ev" : ""} ${
                      isExtraTall ? "is-extra-tall-ev" : ""
                    } ${isArmed ? "is-armed" : ""}`}
                    style={{
                      top: `${ev.topPx + 1}px`,
                      height: `${visualHeight}px`,
                      left: `calc(${ev.leftPct}% + 2px)`,
                      width: `calc(${ev.widthPct}% - 4px)`,
                      zIndex: isArmed ? 35 : ev.zOrder,
                      background: ev.bg,
                      borderColor: ev.border,
                      color: ev.textColor,
                      opacity: ev.done ? 0.68 : 1,
                    }}
                  >
                    <span
                      className="vlife-sched-cal-event-bar"
                      aria-hidden="true"
                      style={{ backgroundColor: ev.barColor }}
                    />
                    <span className="vlife-sched-cal-event-title">
                      {ev.title}
                    </span>
                    {(!isCompactEv || showCompactTime) && (
                      <span className="vlife-sched-cal-event-time">
                        {isCompactEv ? ev.timeLabel : timeText}
                      </span>
                    )}
                    {isArmed && <PrunableArmedOverlay />}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {!hasVisibleEvents && (
          <div className="vlife-sched-cal-empty">
            {zh ? "该时段暂无日程安排" : "No scheduled events in this range"}
          </div>
        )}
      </div>
    </div>
  );
}
