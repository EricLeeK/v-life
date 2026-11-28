import { flushSync } from "react-dom";

/**
 * Triggers a radial feathered View Transition with old-state defocus blur
 * (inspired by denotes.dev):
 * - Old root defocuses (blur 0 -> 8px) over 420ms
 * - New root reveals radially from the clicked control with a 160px soft feather
 * - Falls back cleanly when View Transitions API is unavailable or reduced motion is enabled
 */
export function switchThemeWithTransition(
  setTheme: (theme: string) => void,
  nextTheme: string,
  originEl?: HTMLElement | null,
) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    setTheme(nextTheme);
    return;
  }

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const startViewTransition = (
    document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    }
  ).startViewTransition;

  if (reduced || typeof startViewTransition !== "function") {
    setTheme(nextTheme);
    return;
  }

  const root = document.documentElement;
  const rect = originEl?.getBoundingClientRect();
  const x = rect && (rect.width > 0 || rect.height > 0)
    ? rect.left + rect.width * 0.5
    : window.innerWidth * 0.5;
  const y = rect && (rect.width > 0 || rect.height > 0)
    ? rect.top + rect.height * 0.5
    : window.innerHeight * 0.5;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 160;
  const oldBg = getComputedStyle(document.body).backgroundColor || "";

  root.setAttribute("data-theme-transitioning", "");
  root.style.setProperty("--theme-reveal-x", `${x.toFixed(1)}px`);
  root.style.setProperty("--theme-reveal-y", `${y.toFixed(1)}px`);
  root.style.setProperty("--theme-reveal-r", `${r.toFixed(1)}px`);
  if (oldBg) root.style.setProperty("--theme-reveal-old-bg", oldBg);

  const iconEl = originEl?.querySelector<HTMLElement>("[data-theme-icon]") ?? null;
  if (iconEl) {
    iconEl.style.setProperty("view-transition-name", "theme-toggle-icon");
  }

  const applyThemeSync = () => {
    const wantsDark =
      nextTheme === "dark" ||
      (nextTheme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
    root.classList.toggle("dark", wantsDark);
    root.style.colorScheme = wantsDark ? "dark" : "light";
    flushSync(() => {
      setTheme(nextTheme);
    });
  };

  try {
    const transition = startViewTransition.call(document, applyThemeSync);
    transition.finished.finally(() => {
      root.removeAttribute("data-theme-transitioning");
      root.style.removeProperty("--theme-reveal-x");
      root.style.removeProperty("--theme-reveal-y");
      root.style.removeProperty("--theme-reveal-r");
      root.style.removeProperty("--theme-reveal-old-bg");
      if (iconEl) {
        iconEl.style.removeProperty("view-transition-name");
      }
    });
  } catch {
    root.removeAttribute("data-theme-transitioning");
    if (iconEl) iconEl.style.removeProperty("view-transition-name");
    setTheme(nextTheme);
  }
}
