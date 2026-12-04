import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { suppressOthers } from "aria-hidden";
import { trapTabFocus } from "@/components/zenFocus";
import { rankGlobalSearch } from "@/lib/rankGlobalSearch";
import { useContentSearch } from "@/hooks/useContentSearch";
import { Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useSettings } from "@/hooks/useData";
import { useLang } from "@/contexts/LanguageContext";
import { Button } from "@/vendor/uiarc/registry/components/button/button";
import { CommandPalette } from "@/vendor/uiarc/registry/components/command-palette/command-palette";
import {
  acquireShellStepBack,
  borderRadiusOf,
  captureSharedElement,
  morphSurfaceClose,
  morphSurfaceOpen,
  prepareSurfaceOpen,
  recordOriginElement,
  rectOf,
  type InputModality,
} from "@/lib/continuity";
import { ArcScope } from "./ArcScope";
import { EmptyState } from "@/components/ui/empty-state";

const routes = [
  ["/", "首页概览", "Dashboard", "今天", "Today"],
  ["/todos", "代办仓库", "Task Library", "今天", "Today"],
  ["/today", "今日待办", "Today's Todo", "今天", "Today"],
  ["/schedule", "日程计划", "Schedule", "今天", "Today"],
  ["/finance", "记账", "Finance", "生活", "Life"],
  ["/pantry", "食材管理", "Pantry", "生活", "Life"],
  ["/belongings", "用品管理", "Belongings", "生活", "Life"],
  ["/calories", "热量记录", "Calories", "生活", "Life"],
  ["/projects", "项目管理", "Projects", "成长", "Growth"],
  ["/goals", "目标", "Goals", "成长", "Growth"],
  ["/thoughts", "随想", "Thoughts", "成长", "Growth"],
  ["/learning-notes", "学习笔记", "Learning Notes", "成长", "Growth"],
  ["/weight-loss", "减肥专项", "Weight Loss", "成长", "Growth"],
  ["/fortune", "运势", "Fortune", "成长", "Growth"],
  ["/settings", "设置", "Settings", "设置", "Settings"],
] as const;

const openMotion = {
  surfaceKey: "app-command-palette", kind: "panel",
  targetBorderRadius: 16, contentSelector: ":scope > div", content: "reveal",
} as const;

export function AppCommandPalette() {
  const [prepared, setPrepared] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const primed = useRef<ReturnType<typeof prepareSurfaceOpen>>(undefined);
  const unlock = useRef<(() => void) | null>(null);
  useEffect(() => () => unlock.current?.(), []);
  const modality = useRef<InputModality>("pointer");
  const id = useId();
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [searching,setSearching] = useState(false);
  const { data: settings } = useSettings();
  const hidden = settings?.hidden_features;
  const content = useContentSearch(searching, hidden, lang === "en");
  const items = useMemo(() => routes.filter(([path]) => path === "/settings" || !hidden?.includes(path.slice(1)))
    .map(([path, zh, en, groupZh, groupEn]) => ({
      id: path, label: t(zh, en), group: t(groupZh, groupEn),
      keywords: path === "/todos" ? [zh, en, path, "待办", "待办事项", "To-Dos"] : [zh, en, path],
    })), [hidden, t]);

  const searchItems = useCallback((query: string) => rankGlobalSearch(query, items, content.items, t), [items, content.items, t]);

  // Prepare the result rows outside the opening gesture. An early shortcut still works immediately.
  useEffect(() => {
    if (prepared) return;
    const prepare = () => setPrepared(true);
    if (typeof window.requestIdleCallback === "function") {
      const idle = window.requestIdleCallback(prepare, { timeout: 1000 });
      return () => window.cancelIdleCallback(idle);
    }
    const timer = window.setTimeout(prepare, 50);
    return () => window.clearTimeout(timer);
  }, [prepared]);

  // Keep the prepared list laid out, but inaccessible while the panel is parked.
  useLayoutEffect(() => {
    const panel = dialog.current;
    const list = panel?.querySelector<HTMLElement>('[role="listbox"]');
    if (list) list.inert = panel.hidden;
  }, [prepared]);

  useEffect(() => {
    if (!prepared || !window.requestIdleCallback) return;
    const idle = window.requestIdleCallback(() => {
      if (dialog.current?.hidden && trigger.current) {
        primed.current = prepareSurfaceOpen(dialog.current, trigger.current, openMotion);
      }
    });
    return () => {
      window.cancelIdleCallback(idle);
      primed.current?.discard();
      primed.current = undefined;
    };
  }, [prepared, items]);

  const openWithModality = useCallback((input: InputModality) => {
    const panel = dialog.current;
    if (!panel || !panel.hidden) return;
    if (!panel.querySelector('[role="combobox"]')) flushSync(() => setPrepared(true));
    modality.current = input;
    if (!primed.current?.play(input)) {
      morphSurfaceOpen(panel, recordOriginElement(trigger.current, input), { ...openMotion, modality: input });
    }
    panel.hidden = false;
    panel.removeAttribute("aria-hidden");
    panel.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    const list = panel.querySelector<HTMLElement>('[role="listbox"]');
    if (list) list.inert = false;
    trigger.current?.setAttribute("aria-expanded", "true");
    const releaseStepBack = acquireShellStepBack();
    const restore = suppressOthers([panel, panel.nextElementSibling!]);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    unlock.current = () => {
      releaseStepBack();
      restore();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const closePalette = useCallback((shrinkBack = true) => {
    const panel = dialog.current;
    if (!panel || panel.hidden) return;
    if (shrinkBack) {
      const rect = rectOf(trigger.current);
      morphSurfaceClose(panel, rect, {
        surfaceKey: "app-command-palette", kind: "panel", modality: modality.current,
        targetBorderRadius: trigger.current ? borderRadiusOf(trigger.current, rect) : 8, zIndex: 61,
      });
    }
    const list = panel.querySelector<HTMLElement>('[role="listbox"]');
    if (list) list.inert = true;
    panel.hidden = true;
    unlock.current?.();
    unlock.current = null;
    trigger.current?.setAttribute("aria-expanded", "false");
    trigger.current?.focus({ preventScroll: true });
    panel.setAttribute("aria-hidden", "true");
    setSearching(false);
    setPrepared(false);
  }, []);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openWithModality("keyboard");
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [openWithModality]);

  return <>
    <div className="command-palette-trigger ml-auto transition-opacity duration-150">
      <ArcScope>
        <Button ref={trigger} variant="secondary" size="sm" aria-label={t("全局搜索", "Global search")}
          aria-haspopup="dialog" aria-controls={id} aria-expanded="false" onClick={() => openWithModality("pointer")}>
          <Search size={16} aria-hidden="true" />
          <span>{t("全局搜索", "Search")}</span>
          <kbd className="text-xs opacity-60">⌘ K</kbd>
        </Button>
      </ArcScope>
    </div>
    {createPortal(<>
      <div ref={dialog} id={id} hidden aria-hidden="true" role="dialog" aria-modal="true" data-restore-dialog-focus="" data-glass="" aria-labelledby={id + "-title"} aria-describedby={id + "-description"}
        className="arc-runtime command-palette-glass fixed inset-x-0 top-[12vh] z-[61] mx-auto w-[min(560px,calc(100vw-24px))] outline-none"
        onKeyDown={event => {
          trapTabFocus(event);
          if (event.key === "Escape") {
            event.stopPropagation();
            if (!event.defaultPrevented) closePalette();
          }
        }}>
        <h2 id={id + "-title"} className="sr-only">{t("全局搜索", "Global search")}</h2>
        <p id={id + "-description"} className="sr-only">{t("输入关键词查找内容或功能，方向键选择，回车打开。", "Find content or a feature, use arrow keys to select, and Enter to open.")}</p>
        {prepared && <CommandPalette
          items={items}
          searchItems={searchItems}
          moreLabel={remaining=>t(`显示更多（还有 ${remaining} 条）`, `Show more (${remaining} remaining)`)}
          onQueryChange={value=>setSearching(Boolean(value.trim()))}
          label={t("全局搜索", "Global search")}
          placeholder={t("搜索待办、记账、日程…", "Search tasks, finance, schedule…")}
          emptyMessage={query => content.loading && searching ? t("正在搜索内容…","Searching content…") : t(`没有找到「${query}」`, `No results for “${query}”`)}
          renderEmpty={message => <EmptyState size="menu" title={message} />}
          resultsSupplement={searching && content.failed ? <p role="status" className="px-4 py-2 text-sm">{t("部分内容读取失败，请重新打开搜索重试。","Some content could not be loaded. Reopen search to retry.")}</p> : null}
          onClose={() => closePalette(true)}
          onSelect={item => {
            const activeRow = dialog.current?.querySelector<HTMLElement>('[aria-selected="true"]');
            if (activeRow && !item.href) captureSharedElement("route-page-title", activeRow, modality.current);
            closePalette(false);
            navigate(item.href ?? item.id);
          }}
        />}
      </div>
      <div aria-hidden="true" onClick={() => closePalette()} className="command-palette-scrim fixed inset-0 z-[60] bg-black/10 dark:bg-black/30" />
    </>, document.body)}
  </>;
}
