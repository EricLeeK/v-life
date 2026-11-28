import { useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, Compass, Minus, Sparkles } from "lucide-react";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useLang } from "@/contexts/LanguageContext";
import { DesignPreviewBar } from "@/components/concepts/DesignPreviewBar";

const HIDDEN_DEMO_PILL_PATHS = new Set(["/welcome", "/auth", "/reset-password", "/oauth/consent"]);

export function DemoBanner() {
  const { isDemo, exitDemo, designPreviewState } = useDemoMode();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { lang, t } = useLang();
  const [minimized, setMinimized] = useState(false);

  const fullRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState<{ width: number; height: number } | null>(null);

  const visible = isDemo && !designPreviewState && !HIDDEN_DEMO_PILL_PATHS.has(pathname);

  useLayoutEffect(() => {
    if (!visible) return;
    const target = minimized ? miniRef.current : fullRef.current;
    if (!target) return;

    const update = () => {
      const w = Math.ceil(target.offsetWidth);
      const h = Math.ceil(target.offsetHeight);
      if (w > 0 && h > 0) {
        setBoxSize((prev) => (prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    };

    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(target);
    return () => ro.disconnect();
  }, [minimized, visible, lang]);

  if (!isDemo) return null;
  if (designPreviewState) return <DesignPreviewBar state={designPreviewState} />;
  if (HIDDEN_DEMO_PILL_PATHS.has(pathname)) return null;

  const handleExit = () => {
    exitDemo();
    navigate("/auth", { replace: true });
  };

  return (
    <aside
      aria-label={t("游览模式提示", "Guest tour notice")}
      className="pointer-events-none fixed right-3 top-[54px] lg:top-auto lg:bottom-4 lg:right-4 z-[90] flex justify-end"
    >
      <div
        className="demo-acrylic-pill demo-acrylic-shell pointer-events-auto relative overflow-hidden text-foreground"
        data-minimized={minimized ? "true" : "false"}
        style={
          boxSize
            ? { width: `${boxSize.width}px`, height: `${boxSize.height}px` }
            : undefined
        }
      >
        {/* Expanded prominent card */}
        <div
          ref={fullRef}
          aria-hidden={minimized}
          className="demo-acrylic-full absolute right-0 top-0 lg:top-auto lg:bottom-0 w-[min(340px,calc(100vw-24px))] p-3.5"
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-cat-blue/14 text-cat-blue shrink-0">
                <Compass className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13.5px] font-semibold leading-tight text-foreground">
                    {t("正在游览体验模式", "Guest Tour Mode")}
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-cat-blue shrink-0" aria-hidden="true" />
                </div>
                <p className="text-[12px] leading-snug text-muted-foreground mt-0.5">
                  {t("可自由试用日程、待办、记账与 AI；演示数据不会永久保存。", "Try schedule, tasks, finance & AI freely — demo data stays local.")}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMinimized(true)}
              tabIndex={minimized ? -1 : 0}
              aria-label={t("收起游览提示", "Minimize tour notice")}
              title={t("收起为小徽章", "Minimize")}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-foreground/10 cursor-pointer transition-colors -mt-0.5 -mr-0.5"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground">
              <Sparkles className="h-3 w-3 text-cat-blue shrink-0" aria-hidden="true" />
              <span>{t("注册后云端多端同步", "Cloud sync with an account")}</span>
            </span>
            <button
              type="button"
              onClick={handleExit}
              tabIndex={minimized ? -1 : 0}
              className="inline-flex items-center gap-1 rounded-full bg-[hsl(var(--action))] hover:bg-[hsl(var(--action-hover))] text-[hsl(var(--action-foreground))] px-3.5 py-1.5 text-[12px] font-medium cursor-pointer transition-colors whitespace-nowrap shadow-sm"
            >
              <span>{t("注册开始", "Sign up")}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Minimized compact pill */}
        <div
          ref={miniRef}
          aria-hidden={!minimized}
          className="demo-acrylic-mini absolute right-0 top-0 lg:top-auto lg:bottom-0 inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-1.5 py-1 whitespace-nowrap"
        >
          <button
            type="button"
            onClick={() => setMinimized(false)}
            tabIndex={minimized ? 0 : -1}
            title={t("展开游览模式提示", "Expand tour notice")}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-foreground/90 hover:text-foreground cursor-pointer px-1 py-0.5 rounded-full transition-colors"
          >
            <span className="h-2 w-2 rounded-full bg-cat-blue shrink-0" aria-hidden="true" />
            <span>{t("游览中", "Tour")}</span>
          </button>
          <button
            type="button"
            onClick={handleExit}
            tabIndex={minimized ? 0 : -1}
            className="inline-flex items-center gap-0.5 rounded-full bg-[hsl(var(--action))] hover:bg-[hsl(var(--action-hover))] text-[hsl(var(--action-foreground))] px-2.5 py-1 text-[11.5px] font-medium cursor-pointer transition-colors"
          >
            <span>{t("注册", "Sign up")}</span>
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </aside>
  );
}
