import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { TravelIndicator } from "@/components/ui/travel-indicator";
import { useLang } from "@/contexts/LanguageContext";

export type SettingsSection = {
  id: string;
  zh: string;
  en: string;
};

type SettingsNavProps = {
  sections: SettingsSection[];
};

/**
 * Sticky category rail for continuous-scroll Settings: vertical rail on
 * desktop (sticks while scrolling the page), horizontal pill strip on mobile.
 * Highlights the section currently in view and scrolls smoothly on click.
 */
export function SettingsNav({ sections }: SettingsNavProps) {
  const { t } = useLang();
  const [active, setActive] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    const els = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => !!el);
    if (els.length === 0) return;

    const update = () => {
      const threshold = 120;
      let current = els[0].id;
      for (const el of els) {
        if (el.getBoundingClientRect().top <= threshold) current = el.id;
      }
      const last = els[els.length - 1];
      if (last.getBoundingClientRect().bottom <= window.innerHeight + 8) {
        current = last.id;
      }
      setActive(current);
    };

    update();
    window.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [sections]);

  const jump = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
  };

  return (
    <nav
      aria-label={t("设置分区", "Settings sections")}
      className="relative isolate flex gap-1.5 overflow-x-auto pb-1 md:sticky md:top-6 md:flex-col md:gap-1 md:overflow-visible md:pb-0"
    >
      {sections.map((s) => {
        const isActive = active === s.id;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => jump(s.id)}
            aria-current={isActive ? "true" : undefined}
            className={cn(
              "relative shrink-0 rounded-xl px-3.5 py-2 text-left text-sm transition-colors",
              isActive
                ? "font-medium text-foreground"
                : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
            )}
          >
            {isActive && (
              <TravelIndicator group="settings-nav-pill" className="absolute inset-0 z-0 rounded-xl border border-border/60 bg-card shadow-sm" />
            )}
            <span className="relative z-10">{t(s.zh, s.en)}</span>
          </button>
        );
      })}
    </nav>
  );
}
