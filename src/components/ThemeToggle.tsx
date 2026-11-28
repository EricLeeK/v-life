import { Moon, Sun } from "@/components/icons/ModuleIcons";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import { useLang } from "@/contexts/LanguageContext";
import { switchThemeWithTransition } from "@/lib/themeTransition";
import { useTheme } from "next-themes";

export function ThemeToggle({ collapsed = false }: { collapsed?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const { t } = useLang();
  const isDark = resolvedTheme === "dark";
  const label = isDark ? t("深色模式", "Dark Mode") : t("浅色模式", "Light Mode");
  const actionLabel = isDark
    ? t("切换为浅色模式", "Switch to light mode")
    : t("切换为深色模式", "Switch to dark mode");

  return (
    <SidebarMenuButton
      tooltip={actionLabel}
      aria-label={actionLabel}
      onClick={(e) => switchThemeWithTransition(setTheme, isDark ? "light" : "dark", e.currentTarget)}
      className="text-muted-foreground hover:bg-muted hover:text-foreground transition-colors rounded-md"
    >
      <span data-theme-icon="" className="inline-flex h-4 w-4 shrink-0 items-center justify-center">
        {isDark ? <Moon className="h-4 w-4 shrink-0" /> : <Sun className="h-4 w-4 shrink-0" />}
      </span>
      {!collapsed && <span>{label}</span>}
    </SidebarMenuButton>
  );
}
