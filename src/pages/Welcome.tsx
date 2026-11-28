import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Compass,
  CreditCard,
  Expand,
  Kanban,
  Languages,
  Moon,
  Search,
  Sparkles,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLang } from "@/contexts/LanguageContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useLiquidGlass, type GlassSurface } from "@/hooks/useLiquidGlass";
import { createImageBackdrop } from "@/lib/liquidGlass";
import { prefersReducedMotionNow } from "@/lib/continuity";
import { switchThemeWithTransition } from "@/lib/themeTransition";
import { HolographicPassCard } from "@/components/landing/HolographicPassCard";
import { LandingAISandbox } from "@/components/landing/LandingAISandbox";
import "@/styles/auth-stage.css";
import "@/styles/welcome-landing.css";

type ModuleKey = "schedule" | "finance" | "projects" | "notes" | "subscriptions" | "search";

interface ModuleSpec {
  key: ModuleKey;
  tabZh: string;
  tabEn: string;
  badgeZh: string;
  badgeEn: string;
  titleZh: string;
  titleEn: string;
  descZh: string;
  descEn: string;
  image: string;
  imageAltZh: string;
  imageAltEn: string;
  icon: typeof CalendarDays;
  metrics: Array<{
    value: string;
    unitZh: string;
    unitEn: string;
    labelZh: string;
    labelEn: string;
    accent?: boolean;
  }>;
}

interface LightboxItem {
  src: string;
  alt: string;
  caption: string;
}

const MODULE_SPECS: ModuleSpec[] = [
  {
    key: "schedule",
    tabZh: "四日日程",
    tabEn: "Schedule",
    badgeZh: "今天 · 日程计划",
    badgeEn: "Today · Schedule",
    titleZh: "未来四天一眼看清，任务和日程自动同步",
    titleEn: "See four days clearly, with tasks and schedule always in sync",
    descZh:
      "日、四日、周、月视图随时切换，同一时段有多件事会自动错开排列、绝不遮挡；项目里的任务可以一键排进「今日待办」，还能每 5 分钟自动同步到你的 iPhone 和 Mac 日历。",
    descEn:
      "Switch smoothly across 1-day, 4-day, week, and month views with overlapping events neatly staggered—never hidden. Pull any project task straight into Today and auto-sync to Apple Calendar every 5 minutes.",
    image: "/landing/showcase/schedule.webp",
    imageAltZh: "V-Life 日程计划四日视图，展示柔和配色与重叠日程错开排布",
    imageAltEn: "V-Life 4-day schedule view with soft tones and staggered overlapping events",
    icon: CalendarDays,
    metrics: [
      { value: "4", unitZh: "种视图", unitEn: "views", labelZh: "日 / 四日 / 周 / 月随时切换", labelEn: "1D / 4D / Week / Month views", accent: true },
      { value: "5", unitZh: "分钟", unitEn: "min", labelZh: "自动同步到 iPhone / Mac 日历", labelEn: "Auto-syncs to Apple Calendar" },
      { value: "8", unitZh: "款色带", unitEn: "tones", labelZh: "白天清透、深夜护眼的柔和配色", labelEn: "Day-bright & night-gentle colors" },
      { value: "02:00", unitZh: "作息", unitEn: "cutoff", labelZh: "熬夜党可自定义凌晨几点算新一天", labelEn: "Set your own late-night day cutoff" },
    ],
  },
  {
    key: "finance",
    tabZh: "多币种记账",
    tabEn: "Finance & FX",
    badgeZh: "生活 · 记账与预算",
    badgeEn: "Life · Finance & Budget",
    titleZh: "外币消费自动折算，钱花在哪一眼有数",
    titleEn: "Automatic currency conversion and clear spending insights",
    descZh:
      "支持人民币、美元、日元消费自动按当天参考汇率折算汇总，月度预算进度与 13 类开销占比直观呈现；搭配 16+8 轻断食打卡，拍张小票或发张截图就能帮你自动记好账和热量。",
    descEn:
      "Log CNY, USD, and JPY expenses with automatic live conversion, track monthly budgets across 13 categories, pair with 16+8 fasting logs, or snap a receipt to record spend and calories.",
    image: "/landing/showcase/finance.webp",
    imageAltZh: "V-Life 多币种记账界面，展示月度预算进度、分类环图和每日支出趋势图",
    imageAltEn: "V-Life multi-currency finance dashboard with category donut and daily trend chart",
    icon: Wallet,
    metrics: [
      { value: "3", unitZh: "种货币", unitEn: "currencies", labelZh: "人民币 / 美元 / 日元自动折算", labelEn: "Auto CNY / USD / JPY conversion", accent: true },
      { value: "13", unitZh: "类开销", unitEn: "categories", labelZh: "花在吃住行多少、剩多少预算一目了然", labelEn: "Clear category shares & budget" },
      { value: "16+8", unitZh: "打卡", unitEn: "fasting", labelZh: "进食时间窗与三餐运动热量联动计算", labelEn: "Fasting window & net calorie tracking" },
      { value: "识图", unitZh: "记账", unitEn: "receipts", labelZh: "拍张小票或截图，金额分类自动填好", labelEn: "Snap receipts to log automatically" },
    ],
  },
  {
    key: "projects",
    tabZh: "项目看板",
    tabEn: "Projects",
    badgeZh: "成长 · 项目管理",
    badgeEn: "Growth · Projects",
    titleZh: "四步推进看板，把大目标拆成每天能做的事",
    titleEn: "Four-step boards turning big goals into doable daily steps",
    descZh:
      "待办、进行中、等待中、已完成四列顺手拖拽，每完成一个任务或里程碑，项目进度条都会真实往前走；长期习惯可以独立打卡，还能挑一款自己喜欢的柔和封面。",
    descEn:
      "Drag tasks smoothly across Todo, In Progress, Waiting, and Done while project progress updates from every task and milestone—with separate habit check-ins and 9 soft cover styles.",
    image: "/landing/showcase/projects.webp",
    imageAltZh: "V-Life 项目管理四列看板界面，展示任务卡片、里程碑与项目进度",
    imageAltEn: "V-Life four-column project Kanban board with milestones and progress",
    icon: Kanban,
    metrics: [
      { value: "4", unitZh: "步看板", unitEn: "columns", labelZh: "拖起来顺手有质感，键盘也能调位置", labelEn: "Smooth drag & keyboard sorting", accent: true },
      { value: "9", unitZh: "款封面", unitEn: "covers", labelZh: "鼠尾草、海盐、琥珀等柔和肌理", labelEn: "Soft tactile project covers" },
      { value: "1", unitZh: "键排期", unitEn: "tap today", labelZh: "哪一步今天要做，直接放进今日待办", labelEn: "Send any step straight to Today" },
      { value: "1", unitZh: "处浮球", unitEn: "goal orb", labelZh: "日程右下角可常驻本周目标提醒", labelEn: "Keep weekly goals visible in Schedule" },
    ],
  },
  {
    key: "notes",
    tabZh: "专注笔记",
    tabEn: "Focus Notes",
    badgeZh: "成长 · 学习笔记",
    badgeEn: "Growth · Learning Notes",
    titleZh: "按课程整理笔记，复杂公式也能排得清清楚楚",
    titleEn: "Course-organized notes with clean math and distraction-free focus",
    descZh:
      "按课程归类并自由调整顺序，原生支持复杂数学公式与清单排版；点一下进入沉浸模式，收起所有干扰专心读写，写完还能让 AI 顺手帮你梳理重点和条理。",
    descEn:
      "Group notes by course in your own order with crisp math and checklist formatting. Switch to Zen mode to hide distractions, and let AI polish structure or summarize key takeaways.",
    image: "/landing/showcase/learning-notes.webp",
    imageAltZh: "V-Life 学习笔记专注模式界面，展示笔记排版与数学公式推导",
    imageAltEn: "V-Life Zen learning notes view rendering clean notes and math equations",
    icon: BookOpen,
    metrics: [
      { value: "公式", unitZh: "排版", unitEn: "math", labelZh: "行内与独立数学公式都能清晰呈现", labelEn: "Crisp inline & block equations", accent: true },
      { value: "沉浸", unitZh: "模式", unitEn: "Zen mode", labelZh: "一键收起侧栏，只留纸面专心读写", labelEn: "Hide sidebars for deep focus" },
      { value: "AI", unitZh: "润色", unitEn: "polish", labelZh: "写完顺手帮你理清重点、补全条理", labelEn: "Summarize & refine your notes" },
      { value: "自由", unitZh: "精简", unitEn: "modular", labelZh: "用不到的侧栏板块随时隐藏，不乱眼睛", labelEn: "Hide unused modules anytime" },
    ],
  },
  {
    key: "subscriptions",
    tabZh: "订阅与库存",
    tabEn: "Subs & Stock",
    badgeZh: "生活 · 用品与订阅",
    badgeEn: "Life · Belongings & Subs",
    titleZh: "自动扣款与临期食材提前提醒，不花冤枉钱",
    titleEn: "Catch renewals and expiring groceries before they slip by",
    descZh:
      "把软件会员、日用消耗品、耐用品更换期和冰箱食材放进同一处：下个月总共要扣多少钱提前算好，试用结束前 3 天和牛奶过期前 3 天自动置顶提醒。",
    descEn:
      "Keep subscriptions, household essentials, durable gear, and pantry expiry in one place—know next month's renewal total upfront and get pinned alerts 3 days before charges or expiry.",
    image: "/landing/showcase/subscriptions.webp",
    imageAltZh: "V-Life 用品与订阅服务管理界面，展示多币种月费统计与续费倒计时提醒",
    imageAltEn: "V-Life subscriptions and belongings manager with multi-currency renewal alerts",
    icon: CreditCard,
    metrics: [
      { value: "30", unitZh: "天预估", unitEn: "days", labelZh: "未来一个月要扣多少钱提前算清", labelEn: "Upcoming 30-day renewal total", accent: true },
      { value: "3", unitZh: "天提醒", unitEn: "days", labelZh: "试用结束与食材临期自动置顶提醒", labelEn: "Pinned trial & expiry alerts" },
      { value: "3", unitZh: "类清单", unitEn: "lists", labelZh: "日用消耗、耐用品与会员订阅分栏管理", labelEn: "Consumables, gear & subscriptions" },
      { value: "自动", unitZh: "汇总", unitEn: "FX totals", labelZh: "外币与人民币订阅自动折算总月费", labelEn: "Unified multi-currency totals" },
    ],
  },
  {
    key: "search",
    tabZh: "全局搜索",
    tabEn: "Global Search",
    badgeZh: "效率 · ⌘K 快速找到",
    badgeEn: "Speed · ⌘K Instant Find",
    titleZh: "不管记在哪，按一下 ⌘K 就能立刻找到",
    titleEn: "Press ⌘K to find anything across your life in seconds",
    descZh:
      "不用回忆当时记在哪个页面，按下 ⌘K 就能一次搜遍待办、日程、项目、账单、库存、随想和课程笔记；选中敲回车直接打开那一页，并把目标条目亮出来。",
    descEn:
      "No need to remember where you saved it—press ⌘K to search tasks, events, projects, expenses, pantry stock, thoughts, and course notes, then jump straight to the highlighted line.",
    image: "/landing/showcase/search.webp",
    imageAltZh: "V-Life 全局搜索界面，展示跨模块实时搜索结果与快捷键提示",
    imageAltEn: "V-Life global search showing cross-module matches and keyboard navigation",
    icon: Search,
    metrics: [
      { value: "⌘K", unitZh: "直达", unitEn: "shortcut", labelZh: "在任何页面按一下就能开始搜", labelEn: "Summon from any screen", accent: true },
      { value: "全库", unitZh: "覆盖", unitEn: "unified", labelZh: "日程、待办、账单、笔记一次搜齐", labelEn: "Search every module at once" },
      { value: "1", unitZh: "步定位", unitEn: "jump", labelZh: "回车直接打开对应页并高亮那一行", labelEn: "Jump right to the matching row" },
      { value: "↑↓", unitZh: "键盘", unitEn: "keys", labelZh: "全键盘上下挑选，手不用离开键盘", labelEn: "Navigate completely by keyboard" },
    ],
  },
];

const HERO_GLASS_SURFACES: GlassSurface[] = [
  { selector: "[data-welcome-hero-glass]", lens: true, group: "welcome-hero" },
];

export default function WelcomePage() {
  const { user } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const { enterDemo } = useDemoMode();
  const { resolvedTheme, setTheme } = useTheme();
  const navigate = useNavigate();

  const isDark = resolvedTheme === "dark";

  const [scrolled, setScrolled] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleKey>("schedule");
  const [lightboxItem, setLightboxItem] = useState<LightboxItem | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Liquid Glass backdrop sampling root for Hero
  const heroRootRef = useRef<HTMLElement>(null);
  const heroImgRef = useRef<HTMLImageElement>(null);

  const heroBackdrop = useMemo(
    () => createImageBackdrop(() => heroImgRef.current, "/landing/hero-plate.webp"),
    [],
  );

  useLiquidGlass(heroRootRef, { backdrop: heroBackdrop, surfaces: HERO_GLASS_SURFACES });

  // Sticky top bar shadow state
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Open/close native <dialog> lightbox cleanly
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (lightboxItem) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [lightboxItem]);

  // Fallback light-dismiss for browsers without <dialog closedby="any"> support (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => setLightboxItem(null);
    dialog.addEventListener("close", handleClose);

    let handleBackdropClick: ((event: globalThis.MouseEvent) => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      handleBackdropClick = (event: globalThis.MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isInsideDialog =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!isInsideDialog) {
          dialog.close();
        }
      };
      dialog.addEventListener("click", handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      if (handleBackdropClick) {
        dialog.removeEventListener("click", handleBackdropClick);
      }
    };
  }, []);

  // Scroll-triggered one-shot section reveals (never leaves offscreen sections stuck at opacity:0)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof IntersectionObserver === "undefined") return;

    const seen = new WeakSet<Element>();
    let userScrolled = window.scrollY > 8;
    const markScrolled = () => {
      userScrolled = true;
    };
    window.addEventListener("scroll", markScrolled, { passive: true, once: true });

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting || seen.has(entry.target)) return;
          seen.add(entry.target);
          revealObserver.unobserve(entry.target);
          const el = entry.target as HTMLElement;
          if (userScrolled && el.animate) {
            const delayStr = el.style.getPropertyValue("--reveal-delay") || "0ms";
            const delay = parseFloat(delayStr) || 0;
            el.animate(
              [
                { opacity: 0.16, transform: "translate3d(0, 18px, 0)" },
                { opacity: 1, transform: "translate3d(0, 0, 0)" },
              ],
              {
                duration: 480,
                delay,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "none",
              },
            );
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" },
    );

    document.querySelectorAll<HTMLElement>(".welcome-reveal").forEach((node) => revealObserver.observe(node));

    // Fallback parallax when CSS animation-timeline: view() is unavailable
    let cleanupParallax: (() => void) | undefined;
    if (!CSS.supports("(animation-timeline: view()) and (animation-range: entry)")) {
      const hero = heroRootRef.current;
      const fg = hero?.querySelector<HTMLElement>(".welcome-hero-fg");
      if (hero && fg) {
        const onParallaxScroll = () => {
          const rect = hero.getBoundingClientRect();
          const vh = window.innerHeight || 900;
          if (rect.bottom >= 0 && rect.top <= vh) {
            const p = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)));
            fg.style.transform = `translate3d(0, ${(32 * (1 - p * 1.6)).toFixed(1)}px, 0)`;
          }
        };
        onParallaxScroll();
        window.addEventListener("scroll", onParallaxScroll, { passive: true });
        cleanupParallax = () => window.removeEventListener("scroll", onParallaxScroll);
      }
    }

    return () => {
      window.removeEventListener("scroll", markScrolled);
      revealObserver.disconnect();
      cleanupParallax?.();
    };
  }, []);

  const handleEnterWorkspace = () => {
    navigate(user ? "/" : "/auth");
  };

  const handleGuestTour = () => {
    enterDemo();
    navigate("/");
  };

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotionNow() ? "auto" : "smooth" });
  };

  const handleAnchorJump = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: prefersReducedMotionNow() ? "auto" : "smooth", block: "start" });
      window.history.replaceState(null, "", `#${id}`);
    }
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % MODULE_SPECS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + MODULE_SPECS.length) % MODULE_SPECS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = MODULE_SPECS.length - 1;
    else return;

    e.preventDefault();
    const nextTab = MODULE_SPECS[nextIdx];
    setActiveModule(nextTab.key);
    document.getElementById(`welcome-tab-${nextTab.key}`)?.focus();
  };

  const openLightbox = (src: string, alt: string, caption: string) => {
    setLightboxItem({ src, alt, caption });
  };

  const currentModule = MODULE_SPECS.find((item) => item.key === activeModule) ?? MODULE_SPECS[0];
  const CurrentModuleIcon = currentModule.icon;

  return (
    <div className="welcome-root">
      {/* ==================== STICKY HEADER ==================== */}
      <header className="welcome-header" data-scrolled={scrolled ? "true" : "false"}>
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            to="/welcome"
            onClick={handleScrollTop}
            aria-label={t("V-Life 首页", "V-Life Home")}
            className="vlife-logo-link flex items-center gap-2.5 select-none shrink-0"
          >
            <span className="vlife-logo-frame">
              <img
                src="/v-life-logo.webp"
                alt="V-Life"
                width={36}
                height={36}
                className="vlife-logo-img h-9 w-9 rounded-xl object-contain shrink-0"
              />
            </span>
            <span className="font-display text-[18px] font-bold tracking-tight text-foreground">
              V-Life
            </span>
          </Link>

          <nav
            aria-label={t("页面导航", "Page sections")}
            className="hidden md:flex items-center gap-7 text-[13.5px] font-medium text-muted-foreground"
          >
            <a href="#sandbox" onClick={handleAnchorJump("sandbox")} className="hover:text-foreground transition-colors">
              {t("AI 快速记", "AI Capture")}
            </a>
            <a href="#domains" onClick={handleAnchorJump("domains")} className="hover:text-foreground transition-colors">
              {t("六大模块", "Modules")}
            </a>
            <a href="#pass" onClick={handleAnchorJump("pass")} className="hover:text-foreground transition-colors">
              {t("V-Life Pass", "V-Life Pass")}
            </a>
            <a href="#search" onClick={handleAnchorJump("search")} className="hover:text-foreground transition-colors">
              {t("产品展示", "Showcase")}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t("切换为英文", "Switch to Chinese")}
              className="auth-utility-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-foreground cursor-pointer"
            >
              <Languages className="h-4 w-4 text-muted-foreground shrink-0" />
              <span>{lang === "zh" ? "中文" : "EN"}</span>
            </button>

            <button
              type="button"
              onClick={(e) => switchThemeWithTransition(setTheme, isDark ? "light" : "dark", e.currentTarget)}
              aria-label={isDark ? t("切换为浅色模式", "Switch to light mode") : t("切换为深色模式", "Switch to dark mode")}
              className="auth-utility-pill inline-flex h-9 w-9 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium text-foreground cursor-pointer"
            >
              {isDark ? (
                <Moon data-theme-icon="" className="h-4 w-4 text-muted-foreground shrink-0" />
              ) : (
                <Sun data-theme-icon="" className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
              <span className="hidden sm:inline">{isDark ? t("深色", "Dark") : t("浅色", "Light")}</span>
            </button>

            <button
              type="button"
              onClick={handleEnterWorkspace}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[hsl(var(--action))] hover:bg-[hsl(var(--action-hover))] px-4 text-[13px] font-medium text-[hsl(var(--action-foreground))] transition-colors cursor-pointer"
            >
              <span>{user ? t("进入工作台", "Open App") : t("登录 / 注册", "Sign In")}</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* ==================== SCREEN 1: HERO + 3-LAYER VITRUM STAGE + AI SANDBOX ==================== */}
        <section ref={heroRootRef} id="sandbox" className="welcome-hero welcome-anchor-target">
          {/* Layer 0: 2K Clean Vitrum Opal & Frosted Acrylic Background Plate */}
          <div className="welcome-hero-plate-wrap" aria-hidden="true">
            <img
              ref={heroImgRef}
              src="/landing/hero-plate.webp"
              alt=""
              width={2560}
              height={1440}
              fetchPriority="high"
              className="welcome-hero-plate"
            />
          </div>
          <div className="welcome-hero-air" aria-hidden="true" />

          {/* Layer 2: Crisp Typography, CTAs, Liquid Glass Eyebrow & Live AI Sandbox */}
          <div className="welcome-hero-ui max-w-[1140px] mx-auto px-5 sm:px-8">
            <div className="max-w-[760px] mx-auto text-center flex flex-col items-center">
              {/* Liquid Glass Eyebrow Pill (samples hero-plate.webp with Rim Lens) */}
              <div
                data-welcome-hero-glass=""
                className="welcome-glass-surface inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium mb-5"
              >
                <span className="h-2 w-2 rounded-full bg-cat-blue shrink-0" />
                <span className="welcome-glass-ink">
                  {t(
                    "今天 · 生活 · 成长 — 会搭把手的个人生活工作台",
                    "Today · Life · Growth — Your Calm Personal Life Workspace",
                  )}
                </span>
              </div>

              <h1 className="welcome-h1 font-display text-foreground">
                {lang === "zh" ? (
                  <>
                    日程、待办、账本与笔记
                    <br />
                    收进同一处顺手推进
                  </>
                ) : (
                  "Schedule, tasks, ledger, and notes—moved forward in one place"
                )}
              </h1>

              <p className="mt-4 max-w-[58ch] text-[15px] sm:text-[16.5px] leading-[1.68] text-muted-foreground">
                {t(
                  "像发消息一样告诉 Cirrus AI，顺手帮你排好日程、拆进待办、记下花费和热量；平时自己点点划划也很顺手，AI 改任何内容都会先给你确认，写错了也能一键撤回。",
                  "Tell Cirrus AI in plain words to arrange schedules, add today's tasks, log expenses, and estimate calories—while keeping full manual control with preview confirmation and one-click undo.",
                )}
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleEnterWorkspace}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[hsl(var(--action))] hover:bg-[hsl(var(--action-hover))] px-6 text-[14px] font-medium text-[hsl(var(--action-foreground))] shadow-sm transition-colors cursor-pointer"
                >
                  <span>{user ? t("打开我的工作台", "Open My Workspace") : t("立即开始使用", "Get Started")}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleGuestTour}
                  className="auth-utility-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-medium text-foreground cursor-pointer"
                >
                  <Compass className="h-4 w-4 text-cat-blue" />
                  <span>{t("免注册游客参观", "Try Guest Demo")}</span>
                </button>
              </div>
            </div>

            {/* Interactive Soft Bento Workspace + Springing Metal-Edge AI Pill + Shockwave Halo */}
            <div className="mt-10 sm:mt-12 pb-10 sm:pb-16">
              <LandingAISandbox />
            </div>
          </div>

          {/* Layer 3: Transparent Foreground Opal & Frosted Acrylic Blocks overlapping bottom corners */}
          <div className="welcome-hero-fg-wrap" aria-hidden="true">
            <img
              src="/landing/hero-fg-acrylic.webp"
              alt=""
              width={2048}
              height={768}
              className="welcome-hero-fg"
            />
          </div>
        </section>

        {/* ==================== SCREEN 2: INTERACTIVE 6-MODULE PRODUCT SHOWCASE ==================== */}
        <section id="domains" className="welcome-section welcome-anchor-target bg-card/65 border-y border-[var(--line)]">
          <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
            <div className="welcome-reveal max-w-[680px] space-y-2.5 mb-8 sm:mb-10">
              <div className="font-mono-data text-[12px] font-semibold uppercase tracking-wider text-cat-blue">
                {t("核心模块导览 · 6 MODULES", "CORE WORKSPACE MODULES")}
              </div>
              <h2 className="welcome-h2 font-display text-foreground">
                {t("六大模块，串联日常执行与长期成长", "Six focused modules for daily flow and long-term growth")}
              </h2>
              <p className="text-[15px] leading-[1.68] text-muted-foreground">
                {t(
                  "点开下方标签就能看到真实界面：日程、记账、项目、笔记、订阅和搜索彼此打通，同一件事不用在好几个地方反复记。",
                  "Switch tabs to inspect real screens across schedule, finance, projects, notes, subscriptions, and search—all connected so you never enter the same detail twice.",
                )}
              </p>
            </div>

            {/* 1px Hairline Underline Tab Rail */}
            <div
              role="tablist"
              aria-label={t("V-Life 六大核心模块", "V-Life six core modules")}
              className="welcome-tab-rail mb-8 sm:mb-10"
            >
              {MODULE_SPECS.map((mod, idx) => {
                const TabIcon = mod.icon;
                return (
                  <button
                    key={mod.key}
                    id={`welcome-tab-${mod.key}`}
                    type="button"
                    role="tab"
                    tabIndex={activeModule === mod.key ? 0 : -1}
                    aria-selected={activeModule === mod.key}
                    aria-controls={`welcome-panel-${mod.key}`}
                    onClick={() => setActiveModule(mod.key)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className="welcome-tab-btn inline-flex items-center gap-2"
                  >
                    <TabIcon className="h-4 w-4 shrink-0" />
                    <span>{t(mod.tabZh, mod.tabEn)}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Module Details + Real Product Screenshot */}
            <div
              key={currentModule.key}
              id={`welcome-panel-${currentModule.key}`}
              role="tabpanel"
              aria-labelledby={`welcome-tab-${currentModule.key}`}
              className="welcome-tab-panel grid grid-cols-1 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] gap-8 xl:gap-12 items-center"
            >
              {/* Left: Module Copy + 2x2 Hairline Metric Grid */}
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2 rounded-full bg-background border border-[var(--line)] px-3 py-1 text-[12px] font-medium text-muted-foreground mb-4">
                  <CurrentModuleIcon className="h-3.5 w-3.5 text-cat-blue" />
                  <span>{t(currentModule.badgeZh, currentModule.badgeEn)}</span>
                </div>

                <h3 className="font-display text-[22px] sm:text-[26px] font-bold leading-[1.24] tracking-tight text-foreground">
                  {t(currentModule.titleZh, currentModule.titleEn)}
                </h3>

                <p className="mt-3.5 text-[14.5px] sm:text-[15px] leading-[1.72] text-muted-foreground">
                  {t(currentModule.descZh, currentModule.descEn)}
                </p>

                <dl className="mt-7 grid grid-cols-2 border-t border-[var(--line-strong)]">
                  {currentModule.metrics.map((m, idx) => (
                    <div
                      key={m.labelEn}
                      className={`py-4 ${idx % 2 === 0 ? "pr-4 border-r border-[var(--line)]" : "pl-4"} ${
                        idx < 2 ? "border-b border-[var(--line)]" : ""
                      }`}
                    >
                      <dd className="flex items-baseline gap-1.5">
                        <span
                          className={`font-mono-data text-[22px] sm:text-[26px] font-bold tracking-tight ${
                            m.accent ? "text-cat-blue" : "text-foreground"
                          }`}
                        >
                          {m.value}
                        </span>
                        <span className="text-[12.5px] font-medium text-muted-foreground">
                          {t(m.unitZh, m.unitEn)}
                        </span>
                      </dd>
                      <dt className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
                        {t(m.labelZh, m.labelEn)}
                      </dt>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Right: Framed Real Product Screenshot */}
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    openLightbox(
                      currentModule.image,
                      t(currentModule.imageAltZh, currentModule.imageAltEn),
                      `${t(currentModule.tabZh, currentModule.tabEn)} — ${t(currentModule.titleZh, currentModule.titleEn)}`,
                    )
                  }
                  className="welcome-shot-frame group block w-full text-left cursor-zoom-in"
                  aria-label={t(`放大查看 ${currentModule.tabZh} 界面截图`, `Inspect ${currentModule.tabEn} screenshot fullscreen`)}
                >
                  <div className="welcome-window-chrome" aria-hidden="true">
                    <span className="welcome-chrome-dot" />
                    <span className="welcome-chrome-dot" />
                    <span className="welcome-chrome-dot" />
                    <span className="ml-2 font-mono-data text-[11px] text-muted-foreground/80">
                      {t(currentModule.badgeZh, currentModule.badgeEn)}
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] bg-muted overflow-hidden">
                    <img
                      src={currentModule.image}
                      alt={t(currentModule.imageAltZh, currentModule.imageAltEn)}
                      width={1800}
                      height={1125}
                      loading="lazy"
                      className="w-full h-full object-cover object-top block"
                    />
                    <span className="welcome-zoom-hint">
                      <Expand className="h-3.5 w-3.5" />
                      <span>{t("放大查看", "Zoom")}</span>
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* 6-Module Visual Thumbnail Switcher Strip */}
            <div className="mt-9 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
              {MODULE_SPECS.map((mod) => {
                const isSelected = mod.key === activeModule;
                return (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => setActiveModule(mod.key)}
                    aria-pressed={isSelected}
                    className="welcome-thumb-card text-left cursor-pointer"
                    data-active={isSelected ? "true" : "false"}
                  >
                    <div className="aspect-[16/10] overflow-hidden rounded-[9px] bg-muted border border-[var(--line)]">
                      <img
                        src={mod.image}
                        alt=""
                        width={1800}
                        height={1125}
                        loading="lazy"
                        className="w-full h-full object-cover object-top block"
                      />
                    </div>
                    <div className="mt-2 px-0.5 text-[12.5px] font-medium truncate text-foreground">
                      {t(mod.tabZh, mod.tabEn)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ==================== SCREEN 3: FULL-BLEED NON-LINEAR GRADIENT STAGE (V-LIFE PASS & HOLOGRAPHIC CARD) ==================== */}
        <section id="pass" className="welcome-fullbleed-band welcome-anchor-target">
          <div className="relative z-10 max-w-[1160px] mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] gap-12 xl:gap-16 items-center">
              {/* Left Column: V-Life Pass Plans & New User Trial */}
              <div className="welcome-reveal space-y-6 min-w-0">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] border border-white/15 px-3.5 py-1 text-[12px] font-medium text-sky-200">
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                  <span>{t("V-LIFE PASS · 新用户送 7 天 AI 试用", "V-LIFE PASS · 7-DAY FREE AI TRIAL")}</span>
                </div>

                <h2 className="welcome-h2 font-display text-white">
                  {lang === "zh" ? (
                    <>
                      所有生活工具免费使用
                      <br />
                      加一张 Pass，AI 随时搭把手
                    </>
                  ) : (
                    "Every workspace tool free forever, plus Pass when you want zero-setup AI"
                  )}
                </h2>

                <p className="text-[15px] sm:text-[16px] leading-[1.72] text-slate-200/85 max-w-[54ch]">
                  {t(
                    "日程、待办、记账、笔记等全部功能都能一直免费用；新注册即送 7 天 AI 试用，每天 30 次随心改数据。想一直开箱即用，就开一张 V-Life Pass（月卡 / 年卡）；平时也支持免费接入自己的模型密钥。",
                    "All core tools are free forever—and new accounts get a 7-day AI trial with 30 effortless updates per day. Keep that zero-setup convenience with V-Life Pass (30d / 365d), or plug in your own model key anytime.",
                  )}
                </p>

                {/* Two-tier Pass Plan Comparison */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 max-w-[580px]">
                  {/* Free + 7-Day Trial Tier */}
                  <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-4 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-[15px] font-semibold text-white whitespace-nowrap">
                        {t("基础版 · 免费起步", "Free · Starter")}
                      </span>
                      <span className="font-mono-data text-[12.5px] font-semibold text-slate-300 whitespace-nowrap shrink-0">
                        {t("¥0 / 永久", "$0 / Forever")}
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-slate-300/85">
                      <li>· {t("新用户送 7 天 AI 试用，每天 30 次随心改数据", "7-day AI trial: 30 updates/day")}</li>
                      <li>· {t("全部日程、账本、笔记与双端同步免费用", "All tools & cross-device sync free")}</li>
                      <li>· {t("支持自备密钥唤醒 AI，数据随时完整导出", "Bring your own key & export anytime")}</li>
                    </ul>
                  </div>

                  {/* V-Life Pass Tier */}
                  <div className="rounded-2xl border border-sky-400/35 bg-sky-400/[0.08] p-4 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-[15px] font-semibold text-white whitespace-nowrap">
                        V-Life Pass
                      </span>
                      <span className="font-mono-data text-[12.5px] font-semibold text-sky-300 whitespace-nowrap shrink-0">
                        {t("30 天 / 365 天", "30d / 365d Pass")}
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-slate-100/90">
                      <li>· {t("不用配任何密钥，登录就能直接用 AI", "Zero setup—log in and start using AI")}</li>
                      <li>· {t("每天 50 次随心操作、每月上千次充裕额度，日常根本用不完", "50 daily updates & generous monthly quota you won't run out of")}</li>
                      <li>· {t("说话排日程、拍小票自动记账全包办", "Voice, text & receipt photo capture")}</li>
                    </ul>
                  </div>
                </div>

                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate(user ? "/settings#settings-ai" : "/auth")}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-white hover:bg-slate-100 px-5 text-[13.5px] font-semibold text-slate-950 transition-colors cursor-pointer"
                  >
                    <span>{user ? t("查看我的 Pass 额度", "View My Pass Quota") : t("注册领 7 天试用 / 激活 Pass", "Claim 7-Day Trial / Activate Pass")}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <span className="text-[12.5px] text-slate-300/75">
                    {t("输入兑换码即可开通，续期天数自动往后顺延", "Redeem a code anytime—extra days stack automatically")}
                  </span>
                </div>
              </div>

              {/* Right Column: The Single 3D Holographic V-Life Pass Card */}
              <div
                className="welcome-reveal flex justify-center lg:justify-end min-w-0"
                style={{ "--reveal-delay": "100ms" } as CSSProperties}
              >
                <HolographicPassCard />
              </div>
            </div>
          </div>
        </section>

        {/* ==================== SCREEN 4: PRODUCT FEATURE SHOWCASE ==================== */}
        <section id="search" className="welcome-section welcome-anchor-target">
          <div className="max-w-[1160px] mx-auto px-5 sm:px-8 space-y-16 sm:space-y-24">
            {/* Showcase Block A: 桌面与手机双端 + 首页结构拆解 */}
            <div className="welcome-reveal space-y-7">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="max-w-[600px] space-y-2">
                  <div className="font-mono-data text-[12px] font-semibold uppercase tracking-wider text-cat-blue">
                    {t("双端联动 · 首页结构拆解", "WEB + MOBILE · DASHBOARD ANATOMY")}
                  </div>
                  <h2 className="welcome-h2 font-display text-foreground">
                    {t("桌面规划与手机速记，关键信息一眼聚焦", "Desktop planning and mobile capture, focused at a glance")}
                  </h2>
                </div>
                <p className="text-[14.5px] leading-relaxed text-muted-foreground max-w-[44ch]">
                  {t(
                    "电脑上规划全周，手机上随时记一笔，两边打开永远一致；点击下方展示图还能放大细看每个按钮的用意。",
                    "Plan your week on desktop and capture moments on mobile—always in sync. Click either showcase plate to inspect details.",
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <button
                  type="button"
                  onClick={() =>
                    openLightbox(
                      "/landing/showcase/poster-device-pair.webp",
                      t("V-Life 桌面端与 iOS 手机端双端联动展示", "V-Life Web and iOS dual-device overview"),
                      t("桌面与手机双端联动：本周日程、待办进度、今日支出与剩余热量实时同步", "Desktop & Mobile sync: weekly schedule, task progress, daily spend, and calorie budget"),
                    )
                  }
                  className="welcome-poster-frame group block w-full text-left cursor-zoom-in"
                  aria-label={t("放大查看双端联动产品展示图", "Inspect dual-device showcase poster")}
                >
                  <img
                    src="/landing/showcase/poster-device-pair.webp"
                    alt={t(
                      "V-Life 桌面端与手机端双端展示海报，呈现首页概览同步界面",
                      "V-Life desktop and iOS mobile showcase poster",
                    )}
                    width={2000}
                    height={1125}
                    loading="lazy"
                    className="w-full h-auto block"
                  />
                  <span className="welcome-zoom-hint">
                    <Expand className="h-3.5 w-3.5" />
                    <span>{t("放大查看", "Zoom")}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openLightbox(
                      "/landing/showcase/poster-home-callout.webp",
                      t("V-Life 首页概览功能标注拆解图", "V-Life dashboard annotated callout poster"),
                      t("首页三大核心区域：01 本周日程矩阵 · 02 今日待办一目了然 · 03 全局 AI 入口", "Dashboard zones: 01 Weekly schedule matrix · 02 Today's priority tasks · 03 Global AI pill"),
                    )
                  }
                  className="welcome-poster-frame group block w-full text-left cursor-zoom-in"
                  aria-label={t("放大查看首页功能拆解标注图", "Inspect dashboard callout poster")}
                >
                  <img
                    src="/landing/showcase/poster-home-callout.webp"
                    alt={t(
                      "V-Life 首页概览功能拆解图，标注本周日程矩阵、今日待办清单与底部 AI 悬浮胶囊",
                      "Annotated V-Life dashboard highlighting weekly schedule, today's tasks, and AI pill",
                    )}
                    width={2000}
                    height={1125}
                    loading="lazy"
                    className="w-full h-auto block"
                  />
                  <span className="welcome-zoom-hint">
                    <Expand className="h-3.5 w-3.5" />
                    <span>{t("放大查看", "Zoom")}</span>
                  </span>
                </button>
              </div>
            </div>

            {/* Showcase Block B: AI 多模态快速记录 + 4-Item Trust & Control Promises */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] gap-10 xl:gap-14 items-center">
              <div className="welcome-reveal space-y-6 min-w-0">
                <div className="space-y-2.5">
                  <div className="font-mono-data text-[12px] font-semibold uppercase tracking-wider text-cat-blue">
                    {t("顺手好用 · 稳妥可控 · 数据属于你", "EFFORTLESS · SAFE · YOUR DATA")}
                  </div>
                  <h2 className="welcome-h2 font-display text-foreground">
                    {lang === "zh" ? (
                      <>
                        说话或发图就能记一笔
                        <br />
                        改得放心，记录永远带得走
                      </>
                    ) : (
                      "Capture by voice, text, or photo—always under your control"
                    )}
                  </h2>
                </div>

                <div className="divide-y divide-[var(--line-strong)] border-y border-[var(--line-strong)]">
                  {[
                    {
                      num: "01",
                      titleZh: "拿不准先看再改，赶时间一句直达",
                      titleEn: "Preview First or Save Instantly",
                      descZh: "重要调整会先列给你预览，点头才执行；日常随手记可直接落盘，写错了随时一键撤回。",
                      descEn: "Preview multi-field edits before saving, or switch to direct capture with one-click undo.",
                    },
                    {
                      num: "02",
                      titleZh: "想省心开 Pass，想折腾用自己的密钥",
                      titleEn: "Hosted Pass or Your Own Model Key",
                      descZh: "可以用新用户试用或兑换码直接开箱用内置 AI，也可以填上自己的常用模型密钥，两边互不打扰。",
                      descEn: "Start with the 7-day trial or Pass out of the box, or plug in your own model key anytime.",
                    },
                    {
                      num: "03",
                      titleZh: "外部 AI 助手也能按你的规矩帮忙",
                      titleEn: "Let External AI Assistants Help Safely",
                      descZh: "支持通过开放接口连接你常用的外部 AI 助手，只读还是可写由你划界，权限随时可以收回。",
                      descEn: "Connect your favorite external AI assistants with fine-grained read/write permissions you can revoke anytime.",
                    },
                    {
                      num: "04",
                      titleZh: "你的生活记录永远完整属于你",
                      titleEn: "Your Life Records Stay Yours Forever",
                      descZh: "支持把所有日程、账本和笔记一键导出留存；哪怕攒了几年的大档案，恢复导入中断了也能接着传。",
                      descEn: "Export every schedule, expense, and note in one click—and resume large imports seamlessly if interrupted.",
                    },
                  ].map((row) => (
                    <div key={row.num} className="py-4 flex items-start gap-4">
                      <span className="font-mono-data text-[12.5px] font-semibold text-cat-blue pt-0.5 shrink-0">
                        {row.num}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <h3 className="font-display text-[15.5px] font-semibold text-foreground">
                          {t(row.titleZh, row.titleEn)}
                        </h3>
                        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                          {t(row.descZh, row.descEn)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="welcome-reveal space-y-4 min-w-0"
                style={{ "--reveal-delay": "80ms" } as CSSProperties}
              >
                <button
                  type="button"
                  onClick={() =>
                    openLightbox(
                      "/landing/showcase/poster-ai-callout.webp",
                      t("V-Life Cirrus AI 多模态快速记录标注图", "V-Life Cirrus AI multi-modal capture callout"),
                      t("Cirrus AI 全局入口（⌘J）：支持粘贴小票图片识别、确认/直接/对话三种模式", "Cirrus AI (⌘J): receipt photo recognition with Confirm, Direct, and Chat modes"),
                    )
                  }
                  className="welcome-poster-frame group block w-full text-left cursor-zoom-in"
                  aria-label={t("放大查看 Cirrus AI 多模态快速记录海报", "Inspect Cirrus AI callout poster")}
                >
                  <img
                    src="/landing/showcase/poster-ai-callout.webp"
                    alt={t(
                      "V-Life Cirrus AI 多模态快速记录展示海报，标注快捷键、执行模式与快捷入口",
                      "V-Life Cirrus AI multi-modal quick capture showcase poster",
                    )}
                    width={2000}
                    height={1125}
                    loading="lazy"
                    className="w-full h-auto block"
                  />
                  <span className="welcome-zoom-hint">
                    <Expand className="h-3.5 w-3.5" />
                    <span>{t("放大查看", "Zoom")}</span>
                  </span>
                </button>

                {/* 3 Additional Real Product Screens Strip */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { src: "/landing/showcase/pantry.webp", labelZh: "食材保质期", labelEn: "Pantry" },
                    { src: "/landing/showcase/goals.webp", labelZh: "目标与习惯", labelEn: "Goals" },
                    { src: "/landing/showcase/settings.webp", labelZh: "设置与备份", labelEn: "Settings" },
                  ].map((item) => (
                    <button
                      key={item.src}
                      type="button"
                      onClick={() =>
                        openLightbox(
                          item.src,
                          t(`V-Life ${item.labelZh} 界面`, `V-Life ${item.labelEn} view`),
                          t(`V-Life ${item.labelZh} 真实界面`, `V-Life ${item.labelEn} interface`),
                        )
                      }
                      className="welcome-thumb-card group text-left cursor-zoom-in"
                      aria-label={t(`放大查看 ${item.labelZh}`, `Inspect ${item.labelEn}`)}
                    >
                      <div className="aspect-[16/10] overflow-hidden rounded-[8px] bg-muted border border-[var(--line)]">
                        <img
                          src={item.src}
                          alt={t(item.labelZh, item.labelEn)}
                          width={1800}
                          height={1125}
                          loading="lazy"
                          className="w-full h-full object-cover object-top block"
                        />
                      </div>
                      <div className="mt-1.5 px-0.5 text-[12px] font-medium text-muted-foreground group-hover:text-foreground transition-colors truncate">
                        {t(item.labelZh, item.labelEn)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== SCREEN 5: C1 TWILIGHT CLOSING CARD ==================== */}
        <section className="px-5 sm:px-8 pt-4 pb-16 sm:pb-24">
          <div className="max-w-[1140px] mx-auto">
            <div className="welcome-closing-card welcome-reveal px-6 py-16 sm:px-14 sm:py-24 text-center">
              <img
                src="/landing/closing-twilight.webp"
                alt=""
                width={2048}
                height={1024}
                loading="lazy"
                className="welcome-closing-plate"
              />
              <div className="welcome-closing-scrim" aria-hidden="true" />

              <div className="relative z-10 max-w-[640px] mx-auto flex flex-col items-center">
                <h2 className="welcome-h2 font-display text-white">
                  {t(
                    "现在开始，按你自己的节奏打理生活",
                    "Start organizing daily life at your own calm pace",
                  )}
                </h2>
                <p className="mt-3.5 text-[15px] sm:text-[16px] leading-[1.68] text-slate-200/90 max-w-[48ch]">
                  {t(
                    "不用花一下午搭复杂模板，打开就能顺手记起来。注册即领 7 天 AI 试用，也可以先以游客身份逛逛全部模块。",
                    "Skip the template setup and start right away. Sign up for a 7-day AI trial, or tour every module in Guest Demo mode.",
                  )}
                </p>

                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleEnterWorkspace}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white hover:bg-slate-100 px-6 text-[14px] font-semibold text-slate-950 transition-colors cursor-pointer"
                  >
                    <span>{user ? t("进入工作台", "Open Workspace") : t("登录 / 创建账号", "Sign In / Create Account")}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleGuestTour}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white/14 hover:bg-white/22 border border-white/25 px-5 text-[14px] font-medium text-white backdrop-blur-md transition-colors cursor-pointer"
                  >
                    <Compass className="h-4 w-4" />
                    <span>{t("免注册游客参观", "Launch Guest Tour")}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ==================== OPEN BORDERLESS FOOTER ==================== */}
      <footer className="pb-14 pt-4 px-5 sm:px-8">
        <div className="max-w-[1140px] mx-auto grid grid-cols-1 md:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,0.6fr))] gap-10">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/v-life-logo.webp"
                alt="V-Life"
                width={32}
                height={32}
                loading="lazy"
                className="h-8 w-8 rounded-lg object-contain"
              />
              <span className="font-display text-[17px] font-bold tracking-tight text-foreground">
                V-Life
              </span>
            </div>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground max-w-[34ch]">
              {t(
                "连接今天、生活与成长的个人工作台。真实记录归自己所有，AI 顺手相助。",
                "Personal workspace uniting Today, Life, and Growth—your records stay yours, with AI ready on command.",
              )}
            </p>
            <div className="inline-flex items-center gap-2 text-[12.5px] text-muted-foreground pt-1">
              <span className="h-2 w-2 rounded-full bg-cat-blue" />
              <span>{t("中英双语 · 浅色与深色自适应 · PWA 支持", "Bilingual · Light & Dark · PWA Ready")}</span>
            </div>
          </div>

          <div className="space-y-2.5 text-[13.5px]">
            <div className="font-semibold text-foreground">{t("今天与行动", "Today")}</div>
            <ul className="space-y-2 text-muted-foreground">
              <li><Link to="/" className="hover:text-foreground transition-colors">{t("首页概览", "Dashboard")}</Link></li>
              <li><Link to="/schedule" className="hover:text-foreground transition-colors">{t("日程计划", "Schedule")}</Link></li>
              <li><Link to="/today" className="hover:text-foreground transition-colors">{t("今日待办", "Today's Todo")}</Link></li>
              <li><Link to="/todos" className="hover:text-foreground transition-colors">{t("代办仓库", "Task Library")}</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5 text-[13.5px]">
            <div className="font-semibold text-foreground">{t("生活账本", "Life")}</div>
            <ul className="space-y-2 text-muted-foreground">
              <li><Link to="/finance" className="hover:text-foreground transition-colors">{t("多币种记账", "Finance & FX")}</Link></li>
              <li><Link to="/calories" className="hover:text-foreground transition-colors">{t("热量与断食", "Calories & Fasting")}</Link></li>
              <li><Link to="/pantry" className="hover:text-foreground transition-colors">{t("食材管理", "Pantry")}</Link></li>
              <li><Link to="/belongings" className="hover:text-foreground transition-colors">{t("用品与订阅", "Belongings & Subs")}</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5 text-[13.5px]">
            <div className="font-semibold text-foreground">{t("成长与入口", "Growth & Access")}</div>
            <ul className="space-y-2 text-muted-foreground">
              <li><Link to="/projects" className="hover:text-foreground transition-colors">{t("项目管理", "Projects")}</Link></li>
              <li><Link to="/learning-notes" className="hover:text-foreground transition-colors">{t("学习笔记", "Learning Notes")}</Link></li>
              <li><Link to="/settings" className="hover:text-foreground transition-colors">{t("设置与备份", "Settings & Backup")}</Link></li>
              <li><Link to="/auth" className="hover:text-foreground transition-colors">{t("账号登录", "Sign In")}</Link></li>
            </ul>
          </div>
        </div>
      </footer>

      {/* ==================== NATIVE MODAL LIGHTBOX FOR PRODUCT SCREENSHOTS ==================== */}
      <dialog
        ref={dialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-label={lightboxItem?.caption ?? t("产品截图预览", "Product screenshot preview")}
        className="welcome-lightbox"
      >
        {lightboxItem && (
          <div className="welcome-lightbox-inner">
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-[var(--line)]">
              <p className="text-[13.5px] font-medium text-foreground truncate">
                {lightboxItem.caption}
              </p>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label={t("关闭预览", "Close preview")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted hover:bg-muted/80 text-foreground transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-2 sm:p-4 bg-background/60 flex items-center justify-center overflow-auto max-h-[82dvh]">
              <img
                src={lightboxItem.src}
                alt={lightboxItem.alt}
                className="max-w-full max-h-[76dvh] w-auto h-auto rounded-lg object-contain"
              />
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
