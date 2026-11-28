import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "next-themes";
import { Languages, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLang } from "@/contexts/LanguageContext";
import { switchThemeWithTransition } from "@/lib/themeTransition";
import { cn } from "@/lib/utils";
import "@/styles/auth-stage.css";

interface AuthShellProps {
  children: ReactNode;
  className?: string;
  mainClassName?: string;
}

export function AuthShell({ children, className, mainClassName }: AuthShellProps) {
  const { lang, toggleLang, t } = useLang();
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const handleToggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    switchThemeWithTransition(setTheme, isDark ? "light" : "dark", e.currentTarget);
  };

  return (
    <div className={cn("auth-stage flex flex-col", className)}>
      <header className="w-full max-w-[1140px] mx-auto px-5 sm:px-8 pt-2.5 sm:pt-4 pb-1 flex items-center justify-between gap-3">
        <Link
          to="/welcome"
          aria-label={t("返回 V-Life 首页", "Back to V-Life home")}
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
          <span className="text-[19px] font-bold leading-none tracking-tight text-foreground">
            V-Life
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleLang}
            aria-label={t("切换为英文", "Switch to Chinese")}
            className="gap-1.5"
          >
            <Languages className="h-4 w-4 text-muted-foreground shrink-0" />
            <span>{lang === "zh" ? "中文" : "EN"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleToggleTheme}
            aria-label={
              isDark
                ? t("切换为浅色模式", "Switch to light mode")
                : t("切换为深色模式", "Switch to dark mode")
            }
            className="gap-1.5"
          >
            {isDark ? (
              <Moon data-theme-icon="" className="h-4 w-4 text-muted-foreground shrink-0" />
            ) : (
              <Sun data-theme-icon="" className="h-4 w-4 text-muted-foreground shrink-0" />
            )}
            <span>{isDark ? t("深色", "Dark") : t("浅色", "Light")}</span>
          </Button>
        </div>
      </header>

      <main
        className={cn(
          "flex-1 w-full max-w-[1140px] mx-auto px-5 sm:px-8 py-2 sm:py-3 flex items-center justify-center",
          mainClassName,
        )}
      >
        {children}
      </main>
    </div>
  );
}
