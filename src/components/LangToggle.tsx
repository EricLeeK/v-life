import { Languages } from "@/components/icons/ModuleIcons";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import { useLang } from "@/contexts/LanguageContext";

export function LangToggle({ collapsed = false }: { collapsed?: boolean }) {
  const { lang, toggleLang } = useLang();
  const label = lang === "zh" ? "English" : "中文";
  return (
    <SidebarMenuButton
      tooltip={label}
      aria-label={label}
      onClick={toggleLang}
      className="text-muted-foreground hover:bg-muted hover:text-foreground transition-colors rounded-md"
    >
      <Languages className="h-4 w-4 shrink-0" />
      {!collapsed && <span>{label}</span>}
    </SidebarMenuButton>
  );
}
