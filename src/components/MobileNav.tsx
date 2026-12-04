import { Heading } from "@/components/ui/typography";
import { LayoutDashboard, Carrot, Package, CalendarDays, Flame, Wallet, CheckSquare, CalendarCheck, Lightbulb, Target, Settings, Scale, LogOut, Languages, BookOpen, ShoppingBag, Sparkles, Sun, Moon } from "@/components/icons/ModuleIcons";
import { MoreHorizontal, UserPlus, X } from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useState, useEffect, useRef, useId, type CSSProperties, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { curve, durationMs } from "@/lib/motion-tokens";
import { switchThemeWithTransition } from "@/lib/themeTransition";
import { cn } from "@/lib/utils";
import { TravelIndicator } from "@/components/ui/travel-indicator";
import { useAuth } from "@/contexts/AuthContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useLang } from "@/contexts/LanguageContext";
import { useSettings } from "@/hooks/useData";
import { POINTS_FEATURE_ENABLED } from "@/lib/featureFlags";

function MobileMenuLayer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  return <motion.div key="more-menu" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : .15, ease: curve.in } }} transition={{ duration: reduced ? 0 : .2, ease: curve.out }} className="fixed inset-0 z-[60] bg-background/80 backdrop-blur-sm md:hidden" onClick={onClose} role="presentation" aria-hidden={!present} inert={!present}>{children}</motion.div>;
}

export function MobileNav() {
  const [showMore, setShowMore] = useState(false);
  const reduced = useReducedMotion();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { isDemo, exitDemo } = useDemoMode();
  const { t, lang, toggleLang } = useLang();
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const { data: settings } = useSettings();
  const hiddenFeatures = settings?.hidden_features || [];
  const morePanelId = useId();
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // The panel belongs to the More button: it grows out of, and folds back into, that corner of the bar.
  const [moreOrigin, setMoreOrigin] = useState("100% 100%");
  const toggleMore = () => {
    const rect = moreButtonRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0) setMoreOrigin(`${(rect.left + rect.width / 2).toFixed(1)}px 100%`);
    setShowMore((open) => !open);
  };

  const primaryItems = [
        { title: t("首页", "Home"), url: "/", icon: LayoutDashboard },
        { title: t("日程", "Schedule"), url: "/schedule", icon: CalendarDays },
        { title: t("记账", "Finance"), url: "/finance", icon: Wallet },
        { title: t("代办仓库", "Task Library"), url: "/todos", icon: CheckSquare },
      ];

  const moreItems = [
    { title: t("食材管理", "Pantry"), url: "/pantry", icon: Carrot },
    { title: t("用品管理", "Belongings"), url: "/belongings", icon: Package },
    { title: t("热量记录", "Calories"), url: "/calories", icon: Flame },
    { title: t("目标", "Goals"), url: "/goals", icon: Target },
    { title: t("随想", "Thoughts"), url: "/thoughts", icon: Lightbulb },
    { title: t("今日待办", "Today"), url: "/today", icon: CalendarCheck },
    { title: t("学习笔记", "Learning Notes"), url: "/learning-notes", icon: BookOpen },
    { title: t("减肥", "Weight"), url: "/weight-loss", icon: Scale },
    { title: t("运势", "Fortune"), url: "/fortune", icon: Sparkles },
    ...(POINTS_FEATURE_ENABLED ? [{ title: t("商店", "Shop"), url: "/shop", icon: ShoppingBag }] : []),
    { title: t("设置", "Settings"), url: "/settings", icon: Settings },
  ];

  const visiblePrimaryItems = primaryItems.filter((item) => {
    const key = item.url.replace("/", "");
    return !hiddenFeatures.includes(key);
  });

  const visibleMoreItems = moreItems.filter((item) => {
    const key = item.url.replace("/", "");
    return !hiddenFeatures.includes(key);
  });
  const moreActive = showMore || !visiblePrimaryItems.some(item => item.url === "/" ? pathname === "/" : pathname === item.url || pathname.startsWith(`${item.url}/`));
  const closeMore = () => {
    setShowMore(false);
    moreButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!showMore) return;

    const panel = panelRef.current;
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((el) => el.offsetParent !== null);

    const first = focusables()[0];
    first?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setShowMore(false);
        moreButtonRef.current?.focus();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = focusables();
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showMore]);

  return (
    <>
      {/* More panel overlay */}
      <AnimatePresence>
      {showMore && (
        <MobileMenuLayer key="more-menu" onClose={closeMore}>
          <motion.div
            ref={panelRef}
            id={morePanelId}
            role="dialog"
            aria-modal="true"
            aria-label={t("更多功能菜单", "More features menu")}
            initial={reduced ? false : { scale: .96, y: 8 }} animate={{ scale: 1, y: 0 }}
            exit={reduced ? undefined : { scale: .96, y: 8, transition: { duration: durationMs.directional / 1000, ease: curve.in } }}
            transition={reduced ? { duration: 0 } : { duration: durationMs.directional / 1000, ease: curve.out }}
            style={{ transformOrigin: moreOrigin }}
            className="mobile-more-panel absolute bottom-16 left-0 right-0 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-t-lg bg-card border border-border p-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
              <Heading as="h2" className="text-sm font-semibold">{t("更多功能", "More features")}</Heading>
              <button type="button" aria-label={t("关闭更多菜单", "Close more menu")} className="paper-button inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={closeMore}><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {visibleMoreItems.map((item, index) => (
                <NavLink
                  key={item.url}
                  to={item.url}
                  end={item.url === "/"}
                  style={{ "--stagger-index": Math.min(index, 9) } as CSSProperties}
                  className="continuity-stagger-item paper-button min-h-16 flex flex-col items-center justify-center gap-1.5 p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  activeClassName="bg-muted text-foreground"
                  onClick={() => setShowMore(false)}
                >
                  <item.icon className="h-5 w-5" />
                  <span className="text-xs">{item.title}</span>
                </NavLink>
              ))}
              <button
                type="button"
                onClick={(e) => switchThemeWithTransition(setTheme, isDark ? "light" : "dark", e.currentTarget)}
                aria-label={isDark ? t("切换为浅色模式", "Switch to light mode") : t("切换为深色模式", "Switch to dark mode")}
                className="min-h-16 flex flex-col items-center justify-center gap-1 p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <span data-theme-icon="" className="inline-flex h-5 w-5 items-center justify-center">
                  {isDark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                </span>
                <span className="text-xs">{isDark ? t("深色", "Dark") : t("浅色", "Light")}</span>
              </button>
              <button
                type="button"
                onClick={toggleLang}
                className="min-h-16 flex flex-col items-center justify-center gap-1 p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <Languages className="h-5 w-5" />
                <span className="text-xs">{lang === "zh" ? "EN" : "中文"}</span>
              </button>
              {isDemo ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowMore(false);
                    exitDemo();
                    navigate("/auth", { replace: true });
                  }}
                  className="min-h-16 flex flex-col items-center justify-center gap-1 p-2 rounded-lg text-cat-blue hover:bg-muted transition-colors font-medium"
                >
                  <UserPlus className="h-5 w-5" />
                  <span className="text-xs">{t("去注册", "Sign up")}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={signOut}
                  className="min-h-16 flex flex-col items-center justify-center gap-1 p-2 rounded-lg text-destructive hover:bg-muted hover:text-destructive/80 transition-colors"
                >
                  <LogOut className="h-5 w-5" />
                  <span className="text-xs">{t("退出", "Exit")}</span>
                </button>
              )}
            </div>
          </motion.div>
        </MobileMenuLayer>
      )}
      </AnimatePresence>

      {/* Bottom nav bar */}
      <nav data-shell-fixed="bottom" aria-label={t("移动主导航", "Mobile navigation")} className={cn("fixed bottom-0 left-0 right-0 bg-card border-t border-border pb-[env(safe-area-inset-bottom,0px)] md:hidden", showMore ? "z-[70]" : "z-50")}>
        <div className="relative isolate flex items-center h-16 gap-1 px-2">
          {visiblePrimaryItems.map((item) => (
            <NavLink
              key={item.url}
              to={item.url}
              end={item.url === "/"}
              className="mobile-nav-item relative min-h-11 min-w-11 flex-1 flex flex-col items-center justify-center gap-0.5 rounded-lg p-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
              activeClassName="text-foreground"
              onClick={() => setShowMore(false)}
            >
              {({ isActive }) => <>
                {isActive && !showMore && <TravelIndicator group="mobile-active" className="mobile-nav-surface absolute inset-0 z-0 rounded-lg bg-muted" />}
                <item.icon className="relative z-10 h-5 w-5" />
                <span className="mobile-nav-label relative z-10 text-[11px]">{item.title}</span>
              </>}
            </NavLink>
          ))}
          <button
            ref={moreButtonRef}
            type="button"
            onClick={toggleMore}
            aria-expanded={showMore}
            aria-controls={morePanelId}
            aria-label={t("更多菜单", "More menu")}
            className={cn(
              "mobile-nav-item relative min-h-11 min-w-11 flex-1 flex flex-col items-center justify-center gap-0.5 rounded-lg p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors",
              moreActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {moreActive && <TravelIndicator group="mobile-active" className="mobile-nav-surface absolute inset-0 z-0 rounded-lg bg-muted" />}
            <MoreHorizontal className="relative z-10 h-5 w-5" />
            <span className="mobile-nav-label relative z-10 text-[11px]">{t("更多", "More")}</span>
          </button>
        </div>
      </nav>
    </>
  );
}
