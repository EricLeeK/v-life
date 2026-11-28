import { LayoutDashboard, Carrot, Package, CalendarDays, Flame, Wallet, CheckSquare, CalendarCheck, Target, Lightbulb, Settings, Scale, LogOut, Kanban, BookOpen, ShoppingBag, Sparkles } from "@/components/icons/ModuleIcons";
import { UserPlus } from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { TravelIndicator } from "@/components/ui/travel-indicator";
import { LangToggle } from "@/components/LangToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import { POINTS_FEATURE_ENABLED } from "@/lib/featureFlags";
import { useLang } from "@/contexts/LanguageContext";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useSettings } from "@/hooks/useData";
import { useDemoMode } from "@/contexts/DemoModeContext";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";

const navLinkClassName =
  "relative !overflow-visible rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground aria-[current=page]:hover:bg-transparent aria-[current=page]:active:bg-transparent";
const activeLinkClassName = "font-semibold text-foreground";
const activeIndicatorClassName =
  "pointer-events-none absolute inset-0 z-0 rounded-md bg-foreground/[0.16] before:absolute before:inset-y-2 before:left-0.5 before:rounded-full before:border-l-2 before:border-foreground";

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { isDemo, exitDemo } = useDemoMode();
  const { t } = useLang();
  const { data: settings } = useSettings();
  const hiddenFeatures = settings?.hidden_features || [];

  /* Groups mirror the ⌘K palette's taxonomy (今天/生活/成长) so both
     navigations teach the same mental model. */
  const navGroups: Array<{ label: string; items: Array<{ title: string; url: string; icon: React.ElementType }> }> = [
    {
      label: t("今天", "Today"),
      items: [
        { title: t("首页概览", "Dashboard"), url: "/", icon: LayoutDashboard },
        { title: t("日程计划", "Schedule"), url: "/schedule", icon: CalendarDays },
        { title: t("代办仓库", "Task Library"), url: "/todos", icon: CheckSquare },
        { title: t("今日待办", "Today's Todo"), url: "/today", icon: CalendarCheck },
      ],
    },
    {
      label: t("生活", "Life"),
      items: [
        { title: t("记账", "Finance"), url: "/finance", icon: Wallet },
        { title: t("热量记录", "Calories"), url: "/calories", icon: Flame },
        { title: t("食材管理", "Pantry"), url: "/pantry", icon: Carrot },
        { title: t("用品管理", "Belongings"), url: "/belongings", icon: Package },
      ],
    },
    {
      label: t("成长", "Growth"),
      items: [
        { title: t("项目管理", "Projects"), url: "/projects", icon: Kanban },
        { title: t("目标", "Goals"), url: "/goals", icon: Target },
        { title: t("随想", "Thoughts"), url: "/thoughts", icon: Lightbulb },
        { title: t("学习笔记", "Learning Notes"), url: "/learning-notes", icon: BookOpen },
        { title: t("减肥专项", "Weight Loss"), url: "/weight-loss", icon: Scale },
        { title: t("运势", "Fortune"), url: "/fortune", icon: Sparkles },
      ],
    },
  ];

  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const key = item.url.replace("/", "");
        return !hiddenFeatures.includes(key);
      }),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <Sidebar
      collapsible="icon"
      data-shell-fixed="top"
      role="navigation"
      aria-label={t("主导航", "Main navigation")}
      className="isolate border-r border-border bg-background"
    >
      <SidebarHeader className="p-0">
        <div className="sidebar-brand" data-collapsed={collapsed ? "true" : "false"}>
          <div className="sidebar-brand-mark">
            <img
              src="/v-life-logo.webp"
              alt=""
              aria-hidden={collapsed}
              width={56}
              height={56}
              className="sidebar-brand-img sidebar-brand-img-full"
            />
            <img
              src="/v-life-icon.png"
              alt=""
              aria-hidden={!collapsed}
              width={56}
              height={56}
              className="sidebar-brand-img sidebar-brand-img-mini"
            />
          </div>
          <span className="sidebar-brand-wordmark font-bold text-[22px] leading-none text-foreground">
            V-Life
          </span>
        </div>
      </SidebarHeader>

      <SidebarContent className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {visibleGroups.map((group) => (
          <SidebarGroup key={group.label} className="py-1">
            <SidebarGroupLabel className="text-[11px] font-medium tracking-wide">{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton asChild tooltip={item.title}>
                      <NavLink
                        to={item.url}
                        end={item.url === "/"}
                        className={navLinkClassName}
                        activeClassName={activeLinkClassName}
                      >
                        {({ isActive }) => <>
                        {isActive && <TravelIndicator group="sidebar-active" className={activeIndicatorClassName} />}
                        <item.icon className="relative z-10 h-4 w-4 shrink-0" />
                        {!collapsed && <span className="relative z-10">{item.title}</span>}
                        </>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-border">
        <SidebarMenu>
          <SidebarMenuItem>
            {POINTS_FEATURE_ENABLED && (
              <SidebarMenuButton asChild tooltip={t("商店", "Shop")}>
                <NavLink
                  to="/shop"
                  className={navLinkClassName}
                  activeClassName={activeLinkClassName}
                >
                  {({ isActive }) => <>
                  {isActive && <TravelIndicator group="sidebar-active" className={activeIndicatorClassName} />}
                  <ShoppingBag className="relative z-10 h-4 w-4 shrink-0" />
                  {!collapsed && <span className="relative z-10">{t("商店", "Shop")}</span>}
                  </>}
                </NavLink>
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
          <SidebarMenuItem>
            <ThemeToggle collapsed={collapsed} />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <LangToggle collapsed={collapsed} />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip={t("设置", "Settings")}>
              <NavLink
                to="/settings"
                className={navLinkClassName}
                activeClassName={activeLinkClassName}
              >
                {({ isActive }) => <>
                {isActive && <TravelIndicator group="sidebar-active" className={activeIndicatorClassName} />}
                <Settings className="relative z-10 h-4 w-4 shrink-0" />
                {!collapsed && <span className="relative z-10">{t("设置", "Settings")}</span>}
                </>}
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            {isDemo ? (
              <SidebarMenuButton
                tooltip={t("去注册", "Sign up")}
                onClick={() => {
                  exitDemo();
                  navigate("/auth", { replace: true });
                }}
                className="text-cat-blue hover:bg-muted hover:text-cat-blue transition-colors rounded-md font-medium"
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{t("去注册", "Sign up")}</span>}
              </SidebarMenuButton>
            ) : (
              <SidebarMenuButton
                tooltip={t("退出登录", "Log out")}
                onClick={signOut}
                className="text-muted-foreground hover:bg-muted hover:text-foreground transition-colors rounded-md"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{t("退出登录", "Log out")}</span>}
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
