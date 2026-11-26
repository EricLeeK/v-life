import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useSettings } from "@/hooks/useData";
import { useLang } from "@/contexts/LanguageContext";
import { Button } from "@/vendor/uiarc/registry/components/button/button";
import { CommandPalette } from "@/vendor/uiarc/registry/components/command-palette/command-palette";
import {
  borderRadiusOf,
  captureSharedElement,
  morphSurfaceClose,
  morphSurfaceOpen,
  recordOriginElement,
  rectOf,
  type InputModality,
  type OriginSnapshot,
} from "@/lib/continuity";
import { ArcScope } from "./ArcScope";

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

export function AppCommandPalette() {
  const [open, setOpen] = useState(false);
  const [contentEl, setContentEl] = useState<HTMLDivElement | null>(null);
  const triggerScopeRef = useRef<HTMLDivElement>(null);
  const lastOriginRef = useRef<OriginSnapshot | null>(null);
  const openModalityRef = useRef<InputModality>("pointer");
  const navigate = useNavigate();
  const { t } = useLang();
  const { data: settings } = useSettings();
  const hidden = settings?.hidden_features ?? [];
  const items = routes.filter(([path]) => {
    if (path === "/settings") return true;
    return !hidden.includes(path.slice(1));
  }).map(([path, zh, en, groupZh, groupEn]) => ({ id: path, label: t(zh, en), group: t(groupZh, groupEn), keywords: path === "/todos" ? [zh, en, path, "待办", "待办事项", "To-Dos"] : [zh, en, path] }));

  const openWithModality = useCallback((modality: InputModality) => {
    openModalityRef.current = modality;
    const triggerEl = triggerScopeRef.current?.querySelector<HTMLElement>("button") ?? triggerScopeRef.current;
    const snap = recordOriginElement(triggerEl, modality);
    if (snap) lastOriginRef.current = snap;
    setOpen(true);
  }, []);

  const closePalette = useCallback((shrinkBack = true) => {
    if (shrinkBack && contentEl) {
      const triggerEl = triggerScopeRef.current?.querySelector<HTMLElement>("button") ?? triggerScopeRef.current;
      const targetRect = rectOf(triggerEl) ?? lastOriginRef.current?.resolveLiveRect() ?? null;
      const targetRadius = triggerEl ? borderRadiusOf(triggerEl, targetRect) : 8;
      morphSurfaceClose(contentEl, targetRect, {
        surfaceKey: "app-command-palette",
        kind: "panel",
        modality: openModalityRef.current,
        targetBorderRadius: targetRadius,
        zIndex: 61,
      });
    }
    setOpen(false);
  }, [contentEl]);

  useLayoutEffect(() => {
    if (!open || !contentEl) return;
    const triggerEl = triggerScopeRef.current?.querySelector<HTMLElement>("button") ?? triggerScopeRef.current;
    const origin = lastOriginRef.current ?? recordOriginElement(triggerEl, openModalityRef.current);
    morphSurfaceOpen(contentEl, origin, {
      surfaceKey: "app-command-palette",
      kind: "panel",
      modality: openModalityRef.current,
      targetBorderRadius: 16,
      // The trigger is the palette's search field: the frame grows and uncovers the rest at its real size.
      fadeDirectChildren: true,
      content: "reveal",
    });
  }, [open, contentEl]);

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

  return <Dialog.Root open={open} onOpenChange={next => { if (next) openWithModality("pointer"); else closePalette(true); }}>
    <div ref={triggerScopeRef} className={`ml-auto transition-opacity duration-150 ${open ? "opacity-0 pointer-events-none" : "opacity-100"}`}>
      <ArcScope>
        <Dialog.Trigger asChild>
          <Button variant="secondary" size="sm" aria-label={t("搜索功能", "Search functions")}>
            <Search size={16} aria-hidden="true" />
            <span>{t("搜索功能", "Search")}</span>
            <kbd className="text-xs opacity-60">⌘ K</kbd>
          </Button>
        </Dialog.Trigger>
      </ArcScope>
    </div>
    <Dialog.Portal>
      <Dialog.Overlay className="continuity-scrim fixed inset-0 z-[60] bg-black/30 animate-fade-in" />
      <Dialog.Content
        ref={setContentEl}
        className="arc-runtime fixed inset-x-0 top-[12vh] z-[61] mx-auto w-[min(560px,calc(100vw-24px))] outline-none"
        onEscapeKeyDown={event => {
          // The palette clears its query on the first Esc while the input has
          // focus; only swallow Radix's close for that case so keyboard users
          // are never trapped when focus sits on a result or the close button.
          if (event.target instanceof HTMLInputElement) event.preventDefault();
        }}
      >
        <Dialog.Title className="sr-only">{t("搜索功能", "Search functions")}</Dialog.Title>
        <Dialog.Description className="sr-only">{t("输入名称查找功能，方向键选择，回车打开。", "Find a function, use arrow keys to select, and Enter to open.")}</Dialog.Description>
        <CommandPalette
          items={items}
          label={t("搜索功能", "Search functions")}
          placeholder={t("搜索待办、记账、日程…", "Search tasks, finance, schedule…")}
          onClose={() => closePalette(true)}
          onSelect={item => {
            const activeRow = contentEl?.querySelector<HTMLElement>('[aria-selected="true"]');
            if (activeRow) captureSharedElement("route-page-title", activeRow, openModalityRef.current);
            closePalette(false);
            navigate(item.id);
          }}
        />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
