import { useEffect } from "react";
import { useTheme } from "next-themes";

/** Keeps Arc's root theme selectors and the browser theme color in sync. */
export function ArcThemeSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const theme = resolvedTheme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const color = meta?.dataset[theme];
    if (meta && color) meta.content = color;
  }, [resolvedTheme]);
  return null;
}
