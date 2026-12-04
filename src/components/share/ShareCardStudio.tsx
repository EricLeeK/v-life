import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { addDays, endOfWeek, format, startOfWeek, subDays } from "date-fns";
import { Check, Copy, Download, RotateCcw } from "lucide-react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { ArcScope } from "@/components/arc/ArcScope";
import SegmentedControl from "@/vendor/uiarc/registry/components/segmented-control/segmented-control";
import DateRangePicker, {
  type DateRange,
  type DateRangePreset,
} from "@/vendor/uiarc/registry/components/date-range-picker/date-range-picker";
import { useLang } from "@/contexts/LanguageContext";
import { motionTokens } from "@/lib/motion-tokens";
import type { ArmedPruneTarget } from "./PrunableBlock";
import { ShareCardRenderer } from "./ShareCardRenderer";
import { copyShareCardPng, ensureShareFontsLoaded, exportShareCardPng } from "./shareExport";
import {
  MAX_SHARE_RANGE_DAYS,
  SHARE_MODULES,
  type PruneOption,
  type ShareDateWindow,
  type ShareModuleId,
  type ShareQrMode,
} from "./shareModels";
import { useShareModuleData } from "./useShareModuleData";

interface ShareCardStudioProps {
  initialModule?: ShareModuleId;
  compact?: boolean;
  onPreferredCardWidthChange?: (width: number) => void;
  dismissArmedRef?: React.MutableRefObject<(() => boolean) | null>;
}

function todayIso(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function defaultWindowForModule(moduleId: ShareModuleId): ShareDateWindow {
  const today = new Date();
  const iso = format(today, "yyyy-MM-dd");
  if (moduleId === "weight") {
    return { start: format(subDays(today, 6), "yyyy-MM-dd"), end: iso };
  }
  return { start: iso, end: iso };
}

function parseLocalIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function ShareCardStudio({
  initialModule = "todo",
  compact = false,
  onPreferredCardWidthChange,
  dismissArmedRef,
}: ShareCardStudioProps) {
  const { t, lang } = useLang();
  const zh = lang === "zh";
  const reduced = useReducedMotion();
  const moduleGroup = useId();
  const cardRef = useRef<HTMLDivElement>(null);

  const [moduleId] = useState<ShareModuleId>(initialModule);
  const [dateWindow, setDateWindow] = useState<ShareDateWindow>(() =>
    defaultWindowForModule(initialModule),
  );
  const [selectedThoughtId, setSelectedThoughtId] = useState<string | null>(null);
  const [qrMode, setQrMode] = useState<ShareQrMode>("corner");
  const [prunedByMod, setPrunedByMod] = useState<Record<string, Set<string>>>({});
  const [armedTarget, setArmedTarget] = useState<ArmedPruneTarget | null>(null);
  const [hideInlineAmounts, setHideInlineAmounts] = useState(false);
  const [exporting, setExporting] = useState<"png" | "copy" | null>(null);
  const [feedback, setFeedback] = useState<{ title: string; description?: string; error?: boolean } | null>(null);
  const [copiedFlag, setCopiedFlag] = useState(false);

  useEffect(() => {
    void ensureShareFontsLoaded();
  }, []);

  const data = useShareModuleData(moduleId, dateWindow, true, selectedThoughtId);
  const activeMeta = SHARE_MODULES.find((m) => m.id === moduleId) ?? SHARE_MODULES[0];
  const prunedIds = prunedByMod[moduleId] ?? new Set<string>();

  const multiScheduleWidth =
    moduleId === "schedule" && data.schedule.isMultiDay && data.schedule.calendar
      ? data.schedule.calendar.recommendedWidthPx
      : null;
  const preferredCardWidth = multiScheduleWidth ?? (compact ? 516 : 560);

  useEffect(() => {
    onPreferredCardWidthChange?.(preferredCardWidth);
  }, [preferredCardWidth, onPreferredCardWidthChange]);

  useEffect(() => {
    setArmedTarget(null);
    setFeedback(null);
  }, [dateWindow.start, dateWindow.end, selectedThoughtId, moduleId]);

  const armedTargetRef = useRef<ArmedPruneTarget | null>(null);
  armedTargetRef.current = armedTarget;

  useEffect(() => {
    if (!dismissArmedRef) return;
    dismissArmedRef.current = () => {
      if (!armedTargetRef.current) return false;
      setArmedTarget(null);
      return true;
    };
    return () => {
      dismissArmedRef.current = null;
    };
  }, [dismissArmedRef]);

  useEffect(() => {
    if (!armedTarget) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-prune-id]")) {
        return;
      }
      setArmedTarget(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setArmedTarget(null);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    if (!dismissArmedRef) window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      if (!dismissArmedRef) window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [armedTarget, dismissArmedRef]);

  const togglePrune = (id: string) => {
    setArmedTarget(null);
    setPrunedByMod((prev) => {
      const nextSet = new Set(prev[moduleId] ?? []);
      if (nextSet.has(id)) nextSet.delete(id);
      else nextSet.add(id);
      return { ...prev, [moduleId]: nextSet };
    });
  };

  const resetCurrentPrune = () => {
    setArmedTarget(null);
    setPrunedByMod((prev) => ({ ...prev, [moduleId]: new Set() }));
    if (moduleId === "finance") setHideInlineAmounts(false);
    setFeedback({ title: t("已恢复该卡全部内容", "Restored all items") });
  };

  const currentOptions: PruneOption[] = useMemo(() => {
    return data[moduleId].options;
  }, [data, moduleId]);

  const groupedOptions = useMemo(() => {
    const map = new Map<string, PruneOption[]>();
    currentOptions.forEach((opt) => {
      const arr = map.get(opt.group) ?? [];
      arr.push(opt);
      map.set(opt.group, arr);
    });
    return Array.from(map.entries());
  }, [currentOptions]);

  const pickerPresets: DateRangePreset[] = useMemo(
    () => [
      { label: t("今天", "Today"), range: (today) => ({ start: today, end: today }) },
      { label: t("昨天", "Yesterday"), range: (today) => ({ start: addDays(today, -1), end: addDays(today, -1) }) },
      { label: t("近 3 天", "Last 3 days"), range: (today) => ({ start: addDays(today, -2), end: today }) },
      { label: t("近 7 天", "Last 7 days"), range: (today) => ({ start: addDays(today, -6), end: today }) },
      {
        label: t("本周", "This week"),
        range: (today) => ({
          start: startOfWeek(today, { weekStartsOn: 1 }),
          end: endOfWeek(today, { weekStartsOn: 1 }),
        }),
      },
    ],
    [t],
  );

  const pickerValue: DateRange = useMemo(
    () => ({
      start: parseLocalIso(dateWindow.start),
      end: parseLocalIso(dateWindow.end),
    }),
    [dateWindow.start, dateWindow.end],
  );

  const handleRangeChange = (next: DateRange) => {
    setDateWindow({
      start: format(next.start, "yyyy-MM-dd"),
      end: format(next.end, "yyyy-MM-dd"),
    });
  };

  const clearArmedBeforeExport = async () => {
    if (!armedTarget) return;
    setArmedTarget(null);
    await new Promise<void>((resolve) => {
      if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
        resolve();
        return;
      }
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
    });
  };

  const handleSavePng = async () => {
    if (!cardRef.current || exporting) return;
    setFeedback(null);
    setExporting("png");
    try {
      await clearArmedBeforeExport();
      const filename = `vlife-${moduleId}-${data.todayStr || todayIso()}.png`;
      await exportShareCardPng(cardRef.current, filename, qrMode);
      setFeedback({ title: t("高清 PNG 已保存", "Saved high-DPI PNG"), description: filename });
    } catch (e) {
      setFeedback({
        title: t("导出失败，请重试", "Export failed"),
        description: e instanceof Error ? e.message : String(e),
        error: true,
      });
    } finally {
      setExporting(null);
    }
  };

  const handleCopyPng = async () => {
    if (!cardRef.current || exporting) return;
    setFeedback(null);
    setExporting("copy");
    try {
      await clearArmedBeforeExport();
      await copyShareCardPng(cardRef.current, qrMode);
      setCopiedFlag(true);
      window.setTimeout(() => setCopiedFlag(false), 1800);
      setFeedback({ title: t("图片已复制到剪贴板", "Image copied to clipboard") });
    } catch {
      setFeedback({
        title: t("浏览器不支持直接复制图片，请点击「保存高清 PNG」", "Clipboard image copy unsupported; use Save PNG instead"),
        error: true,
      });
    } finally {
      setExporting(null);
    }
  };

  const activeThoughtId = selectedThoughtId ?? data.thoughts.selectedId;
  const gridLayoutClass = compact
    ? "[@container(min-width:824px)]:grid-cols-[minmax(0,var(--share-card-col))_minmax(288px,1fr)]"
    : "xl:grid-cols-[minmax(0,var(--share-card-col))_minmax(320px,420px)] xl:justify-center";
  const gridStyle = { "--share-card-col": `${preferredCardWidth}px` } as CSSProperties;

  return (
    <div className={`flex flex-col gap-4${compact ? " [container-type:inline-size]" : ""}`}>
      <div className={`grid gap-5 ${gridLayoutClass}`} style={gridStyle}>
        {/* Left: Live Share Card Preview */}
        <div className="min-w-0 flex flex-col gap-3">
          <div className={multiScheduleWidth ? "w-full overflow-x-auto pb-1" : "w-full"}>
            <ShareCardRenderer
              ref={cardRef}
              moduleId={moduleId}
              bgTheme="dot"
              qrMode={qrMode}
              prunedIds={prunedIds}
              hideInlineAmounts={hideInlineAmounts}
              interactive
              compact={compact}
              armedPruneId={armedTarget?.id ?? null}
              onArmedPruneChange={target => {
                if (target) setFeedback(null);
                setArmedTarget(target);
              }}
              onPruneItem={(id, label) => {
                togglePrune(id);
                setFeedback({
                  title: t(`已隐藏「${label}」`, `Removed "${label}"`),
                  description: t("可在右侧面板随时恢复", "Restore anytime on the right panel"),
                });
              }}
              data={data}
              zh={zh}
            />
          </div>
          <div className="grid min-w-0 items-center gap-2 px-1 sm:grid-cols-[minmax(0,1fr)_auto]">
            <span
              role="status"
              aria-live="polite"
              tabIndex={armedTarget || feedback ? 0 : undefined}
              className={`h-12 overflow-y-auto overscroll-contain text-xs transition-colors [overflow-wrap:anywhere] ${
                armedTarget || feedback?.error
                  ? "text-[#dc2626] dark:text-[#f87171]"
                  : "text-muted-foreground"
              }`}
            >
              {armedTarget
                ? t(
                    `已标红「${armedTarget.label}」：再次点击确认删除，点空白处或按 Esc 取消`,
                    `"${armedTarget.label}" marked — click again to delete, or click outside / Esc to cancel`,
                  )
                : feedback ? (
                    <>{feedback.title}{feedback.description && <span className="block">{feedback.description}</span>}</>
                  ) : t(
                    "点击卡片内区块或条目一次标红，再点一次确认剪除",
                    "Click once on any block or item to mark red, click again to remove",
                  )}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyPng}
                busy={exporting === "copy"}
                busyLabel={t("生成中…", "Generating…")}
                aria-disabled={exporting !== null}
                className="h-9"
              >
                {copiedFlag ? <Check className="mr-1.5 h-3.5 w-3.5 text-cat-green" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
                {t("复制图片", "Copy image")}
              </Button>
              <Button
                size="sm"
                onClick={handleSavePng}
                busy={exporting === "png"}
                busyLabel={t("正在导出…", "Exporting…")}
                aria-disabled={exporting !== null}
                className="h-9"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                {t("保存高清 PNG", "Save PNG")}
              </Button>
            </div>
          </div>
        </div>

        {/* Right: Adaptive Full-Height Customization & Prune Sidebar */}
        <aside className="rounded-surface border border-border bg-card p-4 shadow-sm flex flex-col gap-4 min-w-0 min-h-0">
          {/* Date Range Picker (max 7 days) for range-based modules */}
          {activeMeta.supportsDateRange && (
            <div className="flex flex-col gap-2 border-b border-border pb-3.5 shrink-0 min-w-0">
              <span className="text-xs font-semibold text-foreground">
                {t("时间范围", "Date range")}
              </span>
              <ArcScope className="w-full min-w-0" data-share-date-picker="">
                <DateRangePicker
                  selectionMode="range"
                  maxSpanDays={MAX_SHARE_RANGE_DAYS}
                  value={pickerValue}
                  onChange={handleRangeChange}
                  label={t("选择分享时间范围（最多 7 天）", "Select date range (max 7 days)")}
                  placeholder={t("选择日期范围", "Select dates")}
                  presets={pickerPresets}
                  locale={lang === "zh" ? "zh-CN" : "en-US"}
                  weekStartsOn={1}
                  months={1}
                  className="max-w-full"
                  boundary={() =>
                    typeof document !== "undefined"
                      ? document.querySelector<HTMLElement>("[data-share-picker-bounds]")
                      : null
                  }
                />
              </ArcScope>
            </div>
          )}

          {/* Single-Thought Picker for Thoughts module */}
          {moduleId === "thoughts" && data.thoughts.allThoughts.length > 0 && (
            <div className="space-y-2 border-b border-border pb-3.5 shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  {t("选择要分享的随想", "Pick a thought")}
                </h3>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {data.thoughts.allThoughts.length} {t("条", "items")}
                </span>
              </div>
              <div className="max-h-[180px] space-y-1 overflow-y-auto pr-1">
                {data.thoughts.allThoughts.map((th) => {
                  const selected = th.id === activeThoughtId;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedThoughtId(th.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-control border px-2.5 py-2 text-left text-xs transition-colors ${
                        selected
                          ? "border-primary/40 bg-primary/8 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                      }`}
                    >
                      <span className="min-w-0 truncate">{th.title}</span>
                      {th.date && (
                        <span className="shrink-0 font-mono text-[10.5px] opacity-65 tabular-nums">
                          {th.date}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Prune Checklist — stretches naturally with the card height */}
          <div className="flex flex-1 min-h-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-semibold text-foreground">{t("自由裁剪内容", "Prune card content")}</h3>
                <p className="text-[11px] text-muted-foreground">
                  {t("取消勾选即彻底移除，不留打码痕迹", "Uncheck to cleanly hide without masks")}
                </p>
              </div>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={resetCurrentPrune}>
                <RotateCcw className="mr-1 h-3 w-3" />
                {t("恢复全部", "Reset")}
              </Button>
            </div>

            {moduleId === "finance" && (
              <button
                type="button"
                aria-pressed={!hideInlineAmounts}
                onClick={() => setHideInlineAmounts((v) => !v)}
                className={`flex w-full shrink-0 items-center justify-between rounded-control border px-3 py-2 text-left text-xs font-medium transition-colors ${
                  hideInlineAmounts
                    ? "border-transparent bg-muted text-muted-foreground"
                    : "border-border bg-muted/35 text-foreground hover:bg-muted/60"
                }`}
              >
                <span>{t("分类占比右侧显示具体金额 (¥)", "Show ¥ amounts next to category %")}</span>
                <span
                  className={`inline-flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold ${
                    !hideInlineAmounts ? "bg-primary text-primary-foreground" : "bg-muted-foreground/25 text-transparent"
                  }`}
                >
                  ✓
                </span>
              </button>
            )}

            <LayoutGroup id={`prune-list-${moduleGroup}`}>
              <div className="flex-1 min-h-0 space-y-3 overflow-y-auto pr-1">
                {groupedOptions.map(([group, opts]) => (
                  <div key={group} className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {group}
                    </div>
                    <div className="space-y-1">
                      {opts.map((opt) => {
                        const off = prunedIds.has(opt.id);
                        return (
                          <motion.button
                            key={opt.id}
                            layout={reduced ? false : "position"}
                            transition={reduced ? { duration: 0 } : motionTokens.transition.reflow}
                            type="button"
                            aria-pressed={!off}
                            onClick={() => togglePrune(opt.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-control border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                              off
                                ? "border-transparent bg-muted/60 text-muted-foreground line-through"
                                : "border-border bg-card text-foreground hover:bg-muted/40"
                            }`}
                          >
                            <span className="min-w-0 truncate">{opt.label}</span>
                            <span
                              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-[10px] font-bold transition-colors ${
                                !off ? "bg-primary text-primary-foreground" : "bg-muted-foreground/25 text-transparent"
                              }`}
                            >
                              ✓
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </LayoutGroup>
          </div>

          {/* Corner QR Toggle pinned cleanly at bottom */}
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3 shrink-0">
            <span className="text-xs font-semibold text-foreground shrink-0">{t("角落二维码", "Corner QR")}</span>
            <ArcScope>
              <SegmentedControl
                label={t("角落二维码", "Corner QR")}
                value={qrMode}
                onValueChange={(v) => setQrMode(v as ShareQrMode)}
                options={[
                  { value: "corner", label: t("角落微码", "Show QR") },
                  { value: "off", label: t("不加二维码", "No QR") },
                ]}
              />
            </ArcScope>
          </div>
        </aside>
      </div>
    </div>
  );
}
