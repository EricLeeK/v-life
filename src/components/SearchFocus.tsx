import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

const Params = createContext(new URLSearchParams());
export const useSearchTarget = () => useContext(Params);

export function SearchFocus({ children }: { children: ReactNode }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const id = params.get("focus");
  useEffect(() => {
    if (!id) return;
    const selector = '[data-search-id="' + CSS.escape(id) + '"]';
    function reveal() {
      const node = Array.from(
        document.querySelectorAll<HTMLElement>(selector),
      ).find((el) => el.getClientRects().length && !el.closest("[inert]"));
      if (!node) return false;
      // Continue keyboard navigation at the revealed row. Focusing it without
      // scrolling leaves the single explicit scroll below in control.
      if (node.tabIndex < 0 && !node.hasAttribute("tabindex")) node.tabIndex = -1;
      node.focus({ preventScroll: true });
      node.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "instant",
      });
      node.classList.add("search-arrival");
      return true;
    }
    if (reveal()) return;
    const observer = new MutationObserver(() => {
      if (reveal()) observer.disconnect();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "inert", "class"],
    });
    return () => observer.disconnect();
  }, [id, location.key]);
  return <Params.Provider value={params}>{children}</Params.Provider>;
}
