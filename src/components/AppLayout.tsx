import { Heading, Paragraph } from "@/components/ui/typography";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type Context, type ReactNode, type RefObject } from "react";
import { SearchFocus } from "./SearchFocus";
import { Outlet, useLocation } from "react-router-dom";
import { Suspense } from "react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { MobileNav } from "@/components/MobileNav";
import { DemoBanner } from "@/components/DemoBanner";
import { useIsMobile } from "@/hooks/use-mobile";
import { useLang } from "@/contexts/LanguageContext";
import { AppCommandPalette } from "@/components/arc/AppCommandPalette";
import { RouteLoadBoundary } from "@/components/RouteLoadBoundary";
import { isFullBleedPath, RouteSkeleton, routeSkeletonSpec } from "@/components/routeSkeletons";
import { cn } from "@/lib/utils";
import { HairlineFigure, type HairlineName } from "@/components/concepts/HairlineFigure";
import { installContinuityOriginTracker, prefersReducedMotionNow, useSharedElement } from "@/lib/continuity";

interface AppLayoutProps {
  children: React.ReactNode;
  title?: string;
  /** Compact inline adornment placed directly beside the level-one page title (e.g. share icon). */
  titleAdornment?: ReactNode;
  /** One line under the title: what this page is for. */
  description?: ReactNode;
  /** Primary page actions, aligned with the title. */
  actions?: ReactNode;
  /** A compact chapter illustration, only once content is available. */
  concept?: HairlineName;
  /** Reduce the space between the page heading and the controls below it. */
  compactHeader?: boolean;
  /** Pages that draw their own level-one heading (home greeting, archive, fortune) turn this off. */
  header?: boolean;
  /** 工作台页面（学习笔记/项目管理）使用：内容贴满主区域，与顶部导航一体，无内边距 */
  fullBleed?: boolean;
}

type PageChrome = {
  mounted: boolean;
  title?: string;
  header: boolean;
  fullBleed: boolean;
};

const EMPTY_CHROME: PageChrome = { mounted: false, header: true, fullBleed: false };

type AppShellContextValue = { setChrome: (chrome: PageChrome) => void };

// Keep a single context instance across Vite HMR / Fast Refresh reloads so
// lazy-loaded pages and the mounted AppShell never see different contexts and
// nest a second AppChrome (duplicate header + empty sidebar spacer).
const APP_SHELL_CONTEXT_KEY = Symbol.for("vlife.AppShellContext");
const appShellGlobal = globalThis as typeof globalThis & {
  [APP_SHELL_CONTEXT_KEY]?: Context<AppShellContextValue | null>;
};
const AppShellContext =
  appShellGlobal[APP_SHELL_CONTEXT_KEY] ??
  (appShellGlobal[APP_SHELL_CONTEXT_KEY] = createContext<AppShellContextValue | null>(null));

function PageHeader({ title, titleAdornment, description, actions, concept, compactHeader }: Pick<AppLayoutProps, "titleAdornment" | "description" | "actions" | "concept" | "compactHeader"> & { title: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useSharedElement("route-page-title", headingRef, { kind: "fullscreen", uniformScale: true });
  return (
    <header className={cn("page-header", concept && "has-concept", compactHeader && "page-header-compact")}>
      <div className="page-header-copy min-w-0">
        <div className="flex items-center gap-2">
          <Heading ref={headingRef} as="h1" className="heading-font text-foreground">{title}</Heading>
          {titleAdornment}
        </div>
        {description && <Paragraph>{description}</Paragraph>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
      {concept && <HairlineFigure name={concept} className="page-header-art" />}
    </header>
  );
}

function PageFrame({
  children, title, titleAdornment, description, actions, concept, compactHeader, header = true, fullBleed = false,
}: AppLayoutProps) {
  const isMobile = useIsMobile();
  const showPageHeader = !!title && header && !fullBleed;
  if (!isMobile && fullBleed) {
    return <div className="h-full w-full">{children}</div>;
  }
  return (
    <div className={isMobile ? "w-full p-4" : "w-full px-6 py-6 lg:px-10"} style={isMobile ? undefined : { maxWidth: "100rem" }}>
      {showPageHeader && <PageHeader title={title!} titleAdornment={titleAdornment} description={description} actions={actions} concept={concept} compactHeader={compactHeader} />}
      {children}
    </div>
  );
}

const BAR_TITLE_CLASS = "min-w-0 truncate text-[13px] font-medium text-muted-foreground";
const TUCK_START = 14;
const TUCK_END = 62;

/**
 * The page's large title tucking into the top bar as it scrolls away.
 * Scroll position is written straight to the element (one rAF-coalesced style write per
 * frame), so scrolling never re-renders the shell around it.
 */
function BarTitle({ title, tucks, scroller, asHeading }: {
  title?: string;
  /** The page shows its own large title, so the bar copy only appears once that has scrolled away. */
  tucks: boolean;
  scroller: HTMLElement | Window | null;
  asHeading?: boolean;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const follows = !!title && tucks && !asHeading;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!follows) {
      el.style.opacity = "";
      el.style.transform = "";
      el.removeAttribute("aria-hidden");
      return;
    }

    let frame = 0;
    let last = -1;
    const apply = () => {
      frame = 0;
      const y = !scroller ? 0 : scroller instanceof Window ? scroller.scrollY : scroller.scrollTop;
      const raw = Math.min(1, Math.max(0, (y - TUCK_START) / (TUCK_END - TUCK_START)));
      // Reduced motion keeps the state change and drops the travel.
      const progress = prefersReducedMotionNow() ? (raw > 0.5 ? 1 : 0) : raw;
      if (progress === last) return;
      const wasShown = last > 0.08;
      last = progress;
      el.style.opacity = progress.toFixed(3);
      el.style.transform = progress === 1 || prefersReducedMotionNow() ? "" : `translate3d(0, ${((1 - progress) * 7).toFixed(2)}px, 0)`;
      const shown = progress > 0.08;
      if (shown !== wasShown || !el.hasAttribute("data-tuck")) {
        el.setAttribute("data-tuck", shown ? "in" : "out");
        if (shown) el.removeAttribute("aria-hidden");
        else el.setAttribute("aria-hidden", "true");
      }
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(apply);
    };

    apply();
    scroller?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      scroller?.removeEventListener("scroll", onScroll);
      el.removeAttribute("data-tuck");
    };
  }, [follows, scroller, title]);

  if (!title) return null;
  if (asHeading) return <Heading as="h1" className={BAR_TITLE_CLASS}>{title}</Heading>;
  return <Paragraph ref={ref} className={BAR_TITLE_CLASS}>{title}</Paragraph>;
}

function AppChrome({
  children, title, showPageHeader, fullBleed, barAsHeading, mainRef,
}: {
  children: ReactNode;
  title?: string;
  showPageHeader: boolean;
  fullBleed: boolean;
  barAsHeading: boolean;
  mainRef: RefObject<HTMLElement | null>;
}) {
  const isMobile = useIsMobile();
  const [scroller, setScroller] = useState<HTMLElement | Window | null>(null);

  useEffect(() => {
    installContinuityOriginTracker();
    setScroller(isMobile ? window : mainRef.current);
  }, [isMobile, mainRef]);

  const bar = <BarTitle title={title} tucks={showPageHeader} scroller={scroller} asHeading={barAsHeading} />;
  const actions = <div className="ml-auto flex shrink-0 items-center gap-1"><DemoBanner /><AppCommandPalette /></div>;

  if (isMobile) {
    return (
      <div className="app-shell-frame mobile-app-shell min-h-screen bg-background text-foreground">
        <header
          className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 h-12 flex items-center"
        >
          {bar}
          {actions}
        </header>
        <main>{children}</main>
        <MobileNav />
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className={`app-shell-frame ${fullBleed ? "h-screen" : "min-h-screen"} flex w-full bg-background text-foreground`}>
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-12 flex items-center border-b border-border px-4 gap-3 shrink-0 bg-background">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
            {bar}
            {actions}
          </header>
          <main ref={mainRef} className={`flex-1 min-h-0 bg-background ${fullBleed ? "overflow-auto [scrollbar-gutter:stable]" : "flex justify-center"}`}>
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function ShellOutlet() {
  const { pathname, key, search } = useLocation();
  return (
    <RouteLoadBoundary key={pathname}>
      <Suspense fallback={<RouteSkeleton pathname={pathname} />}>
        <SearchFocus key={new URLSearchParams(search).has("focus") ? key : pathname}><Outlet /></SearchFocus>
      </Suspense>
    </RouteLoadBoundary>
  );
}

export function AppShell({ pending = false }: { pending?: boolean }) {
  const { pathname } = useLocation();
  const { t } = useLang();
  const isMobile = useIsMobile();
  const mainRef = useRef<HTMLElement>(null);
  const [chrome, setChromeState] = useState<PageChrome>(EMPTY_CHROME);
  const setChrome = useCallback((next: PageChrome) => {
    setChromeState((prev) => (
      prev.mounted === next.mounted && prev.title === next.title && prev.header === next.header && prev.fullBleed === next.fullBleed
        ? prev
        : next
    ));
  }, []);
  const shell = useMemo(() => ({ setChrome }), [setChrome]);
  const spec = routeSkeletonSpec(pathname);
  const title = chrome.mounted ? chrome.title : t(spec.titleZh, spec.titleEn);
  const header = chrome.mounted ? chrome.header : spec.header;
  const pageFullBleed = chrome.mounted ? chrome.fullBleed : isFullBleedPath(pathname);
  const fullBleed = !isMobile && pageFullBleed;
  const showPageHeader = !!title && header && !pageFullBleed;

  return (
    <AppShellContext.Provider value={shell}>
      <AppChrome title={title} showPageHeader={showPageHeader} fullBleed={fullBleed} barAsHeading={pageFullBleed} mainRef={mainRef}>
        {pending ? <RouteSkeleton pathname={pathname} /> : <ShellOutlet />}
      </AppChrome>
    </AppShellContext.Provider>
  );
}

export function AppLayout({
  children, title, titleAdornment, description, actions, concept, compactHeader, header = true, fullBleed = false,
}: AppLayoutProps) {
  const shell = useContext(AppShellContext);
  const isMobile = useIsMobile();
  const mainRef = useRef<HTMLElement>(null);
  const setChrome = shell?.setChrome;

  useLayoutEffect(() => {
    if (!setChrome) return;
    setChrome({ mounted: true, title, header, fullBleed });
    return () => setChrome(EMPTY_CHROME);
  }, [setChrome, title, header, fullBleed]);

  const frame = (
    <PageFrame title={title} titleAdornment={titleAdornment} description={description} actions={actions} concept={concept} compactHeader={compactHeader} header={header} fullBleed={fullBleed}>
      {children}
    </PageFrame>
  );

  if (shell) return frame;

  const showPageHeader = !!title && header && !fullBleed;
  return (
    <AppChrome title={title} showPageHeader={showPageHeader} fullBleed={!isMobile && fullBleed} barAsHeading={fullBleed} mainRef={mainRef}>
      {frame}
    </AppChrome>
  );
}
