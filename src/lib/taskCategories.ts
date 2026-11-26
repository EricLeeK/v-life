import { useCallback, useEffect, useState } from "react";

/** The same open vocabulary is used by personal tasks and projects. */
export function taskCategory(value?: string | null): string {
  const category = value?.trim();
  return !category || category === "Uncategorized" ? "未分类" : category;
}

export function taskCategories(...sources: Array<ReadonlyArray<{ category?: string | null }>>): string[] {
  return [...new Set(sources.flat().map(row => taskCategory(row.category)))]
    .filter(category => category !== "未分类");
}

export const TASK_CATEGORY_COLOR_PRESETS = [
  { hex: "#5A76F2", zh: "靛蓝", en: "Indigo" },
  { hex: "#0EA5E9", zh: "天蓝", en: "Sky" },
  { hex: "#14B8A6", zh: "青绿", en: "Teal" },
  { hex: "#16A34A", zh: "翠绿", en: "Green" },
  { hex: "#F59E0B", zh: "琥珀", en: "Amber" },
  { hex: "#F97316", zh: "橙色", en: "Orange" },
  { hex: "#EF4444", zh: "珊瑚红", en: "Coral" },
  { hex: "#EC4899", zh: "玫粉", en: "Pink" },
  { hex: "#7C3AED", zh: "紫罗兰", en: "Violet" },
  { hex: "#64748B", zh: "石板灰", en: "Slate" },
] as const;

export const DEFAULT_CATEGORY_COLOR = "#5A76F2";
export const UNCATEGORIZED_FOLDER_COLOR = "#64748B";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function getCategoryFolderColor(category: string, customColors: Record<string, string>): string {
  const saved = customColors[category];
  if (saved && HEX_COLOR.test(saved)) return saved;
  return category === "未分类" ? UNCATEGORIZED_FOLDER_COLOR : DEFAULT_CATEGORY_COLOR;
}

function readColors(storageKey: string): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string" && HEX_COLOR.test(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function useTaskCategoryColors(scope: string) {
  const storageKey = `vlife-todo-category-colors:${scope}`;
  const [colors, setColors] = useState<Record<string, string>>(() => readColors(storageKey));

  useEffect(() => {
    setColors(readColors(storageKey));
  }, [storageKey]);

  const setCategoryColor = useCallback((category: string, hex: string | null) => {
    setColors((prev) => {
      const next = { ...prev };
      if (!hex || !HEX_COLOR.test(hex)) delete next[category];
      else next[category] = hex;
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Ignore storage quota errors. */ }
      return next;
    });
  }, [storageKey]);

  const resetCategoryColors = useCallback(() => {
    setColors({});
    try { localStorage.removeItem(storageKey); } catch { /* Ignore storage errors. */ }
  }, [storageKey]);

  const randomizeCategoryColors = useCallback((categories: string[]) => {
    const vibrant = TASK_CATEGORY_COLOR_PRESETS.map(p => p.hex).filter(hex => hex !== UNCATEGORIZED_FOLDER_COLOR);
    const pool = [...vibrant];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const next: Record<string, string> = {};
    let idx = 0;
    for (const cat of categories) {
      if (cat === "未分类") {
        next[cat] = UNCATEGORIZED_FOLDER_COLOR;
      } else {
        next[cat] = pool[idx % pool.length];
        idx++;
      }
    }
    setColors(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Ignore storage errors. */ }
  }, [storageKey]);

  return { colors, setCategoryColor, resetCategoryColors, randomizeCategoryColors };
}
