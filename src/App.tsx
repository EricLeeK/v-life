import { ImportNotification } from "@/components/ImportNotification";
import { lazy, Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/AppLayout";
import { installContinuityOriginTracker, recordOriginElement } from "@/lib/continuity";
import type { HaloOrigin } from "@/lib/shockwaveHalo";
import { AppLoadingSkeleton, RouteSkeleton } from "@/components/routeSkeletons";
import { RouteLoadBoundary } from "@/components/RouteLoadBoundary";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { ArcThemeSync } from "@/components/arc/ArcThemeSync";
import { POINTS_FEATURE_ENABLED } from "@/lib/featureFlags";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Sparkles } from "lucide-react";
import { DesignPreviewBar } from "@/components/concepts/DesignPreviewBar";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { LangProvider } from "@/contexts/LanguageContext";
import { DemoModeProvider, useDemoMode } from "@/contexts/DemoModeContext";
import AuthPage from "./pages/Auth";
import ResetPasswordPage from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";
const WelcomePage = lazy(() => import("./pages/Welcome"));
const OAuthConsentPage = lazy(() => import("./pages/OAuthConsent"));

const AIChatPanel = lazy(() => import("@/components/AIChatPanel").then(m => ({ default: m.AIChatPanel })));

// Lazy-loaded pages — each becomes its own chunk, loaded on demand
const Index = lazy(() => import("./pages/Index"));
const PantryPage = lazy(() => import("./pages/Pantry"));
const BelongingsPage = lazy(() => import("./pages/Belongings"));
const SchedulePage = lazy(() => import("./pages/Schedule"));
const CaloriesPage = lazy(() => import("./pages/Calories"));
const FinancePage = lazy(() => import("./pages/Finance"));
const TodosPage = lazy(() => import("./pages/Todos"));
const TodayTodoPage = lazy(() => import("./pages/TodayTodo"));
const ThoughtsPage = lazy(() => import("./pages/Thoughts"));
const LearningNotesPage = lazy(() => import("./pages/LearningNotes"));
const GoalsPage = lazy(() => import("./pages/Goals"));
const WeightLossPage = lazy(() => import("./pages/WeightLoss"));
const ProjectsPage = lazy(() => import("./pages/Projects"));
const ShopPage = lazy(() => import("./pages/Shop"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const HairlineDesignPage = import.meta.env.DEV ? lazy(() => import("./pages/HairlineDesign")) : null;
const FortuneHome = lazy(() => import("./pages/fortune/FortuneHome"));
const TarotPage = lazy(() => import("./pages/fortune/TarotPage"));
const ZodiacPage = lazy(() => import("./pages/fortune/ZodiacPage"));
const ShengxiaoPage = lazy(() => import("./pages/fortune/ShengxiaoPage"));
const IchingPage = lazy(() => import("./pages/fortune/IchingPage"));
const LotPage = lazy(() => import("./pages/fortune/LotPage"));
const BaziPage = lazy(() => import("./pages/fortune/BaziPage"));
const FortuneHistoryPage = lazy(() => import("./pages/fortune/HistoryPage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 3 * 60 * 1000 },
  },
});

function ProtectedRoute() {
  const { user, loading } = useAuth();
  const { isDemo } = useDemoMode();
  const { pathname } = useLocation();
  if (!user && !isDemo && !loading) {
    return <Navigate to={pathname === "/" ? "/welcome" : "/auth"} replace />;
  }
  return <AppShell pending={loading && !isDemo} />;
}

function OAuthConsentRoute() {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  if (loading) return <SessionLoading />;
  if (!user) return <Navigate to={`/auth?returnTo=${encodeURIComponent(pathname + search)}`} replace />;
  return <RouteLoadBoundary><Suspense fallback={<SessionLoading />}><OAuthConsentPage /></Suspense></RouteLoadBoundary>;
}

function AppRoutes() {
  const { designPreviewState } = useDemoMode();
  return (
    <>
      {designPreviewState && <DesignPreviewBar state={designPreviewState} />}
      <Routes>
        {HairlineDesignPage && <Route path="/design/hairline" element={<Suspense fallback={<RouteSkeleton pathname="/" />}><HairlineDesignPage /></Suspense>} />}
        <Route path="/welcome" element={<RouteLoadBoundary><Suspense fallback={<div className="min-h-dvh bg-background" />}><WelcomePage /></Suspense></RouteLoadBoundary>} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/oauth/consent" element={<OAuthConsentRoute />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Index />} />
          <Route path="/pantry" element={<PantryPage />} />
          <Route path="/belongings" element={<BelongingsPage />} />
          <Route path="/schedule" element={<SchedulePage />} />
          <Route path="/calories" element={<CaloriesPage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/todos" element={<TodosPage />} />
          <Route path="/today" element={<TodayTodoPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/thoughts" element={<ThoughtsPage />} />
          <Route path="/preparation/*" element={<Navigate to="/learning-notes" replace />} />
          <Route path="/civil-service/*" element={<Navigate to="/learning-notes" replace />} />
          <Route path="/learning-notes" element={<LearningNotesPage />} />
          <Route path="/weight-loss" element={<WeightLossPage />} />
          {POINTS_FEATURE_ENABLED && <Route path="/shop" element={<ShopPage />} />}
          <Route path="/fortune" element={<FortuneHome />} />
          <Route path="/fortune/tarot" element={<TarotPage />} />
          <Route path="/fortune/zodiac" element={<ZodiacPage />} />
          <Route path="/fortune/shengxiao" element={<ShengxiaoPage />} />
          <Route path="/fortune/iching" element={<IchingPage />} />
          <Route path="/fortune/lot" element={<LotPage />} />
          <Route path="/fortune/bazi" element={<BaziPage />} />
          <Route path="/fortune/history" element={<FortuneHistoryPage />} />
          <Route path="/newspapers/*" element={<Navigate to="/" replace />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

function DeferredAIChatPanel() {
  const [shouldLoad, setShouldLoad] = useState(false);
  const [initialOrigin, setInitialOrigin] = useState<HaloOrigin>({ kind: "bottom" });
  const { pathname, search, key } = useLocation();
  const requestedSession = pathname === "/" ? new URLSearchParams(search).get("chat") : null;
  useEffect(() => { if (requestedSession) setShouldLoad(true); }, [requestedSession]);
  const hideLauncher =
    pathname === "/welcome" ||
    pathname === "/auth" ||
    pathname === "/reset-password" ||
    pathname === "/oauth/consent" ||
    pathname === "/design/hairline";

  useEffect(() => {
    installContinuityOriginTracker();
    if (hideLauncher) return;
    const open = (event: Event) => {
      const detail = (event as CustomEvent<{ origin?: HaloOrigin }>).detail;
      setInitialOrigin(detail?.origin ?? { kind: "bottom" });
      setShouldLoad(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        setInitialOrigin({ kind: "bottom" });
        setShouldLoad(true);
      }
    };
    window.addEventListener("open-ai-chat", open);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("open-ai-chat", open);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [hideLauncher]);

  if (hideLauncher) return null;

  const launcher = hideLauncher ? null : (
    <div data-ai-overlay-root="" className="ai-pill-dock" data-open="false">
      <div className="ai-pill-shell" data-open="false">
        <button
          type="button"
          onClick={(event) => {
            recordOriginElement(event.currentTarget, event.detail === 0 ? "keyboard" : "pointer");
            setInitialOrigin({ kind: "bottom" });
            setShouldLoad(true);
          }}
          aria-label="打开 AI 助手 / Open AI Assistant"
          className="ai-pill-rest"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-foreground" />
          <span className="truncate">问 AI 或快速记录…</span>
          <kbd className="ml-auto font-mono text-[11px] opacity-60">⌘J</kbd>
        </button>
      </div>
    </div>
  );

  if (shouldLoad) {
    return (
      <Suspense fallback={launcher}>
        <AIChatPanel
          requestedSession={requestedSession}
          requestKey={key}
          initialOpen
          initialOrigin={initialOrigin}
          showLauncher={!hideLauncher}
        />
      </Suspense>
    );
  }

  return launcher;
}

function SessionLoading() {
  const { pathname } = useLocation();
  if (
    pathname === "/auth" ||
    pathname === "/welcome" ||
    pathname === "/reset-password" ||
    pathname === "/oauth/consent"
  ) {
    return <div className="min-h-dvh bg-background" />;
  }
  return <AppLoadingSkeleton pathname={pathname} />;
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
    <ArcThemeSync />
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <LangProvider>
            <DemoModeProvider>
              <AuthProvider fallback={<SessionLoading />}>
                <AppRoutes />
                <ImportNotification />
                <DeferredAIChatPanel />
              </AuthProvider>
            </DemoModeProvider>
          </LangProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
import "./components/AIChatPanel.css";
