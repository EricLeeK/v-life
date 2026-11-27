import type { CommandItem } from "@/vendor/uiarc/registry/components/command-palette/command-palette";
import type { contentItem } from "./contentSearch";

type Content = ReturnType<typeof contentItem>;
type Translate = (zh: string, en: string) => string;

function matchesFields(item: CommandItem, term: string) {
  return [item.label, item.description, item.group, ...(item.keywords ?? [])]
    .filter(Boolean).join(" ").toLowerCase().includes(term);
}

function titleRank(title: string, query: string) {
  const text = title.toLowerCase();
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  if (text.includes(query)) return 2;
  return 3;
}

function excerpt(body: string, index: number, query: string) {
  const start = Math.max(0, index - 20);
  const end = Math.min(body.length, index + query.length + 65);
  return (start ? "…" : "") + body.slice(start, end).replace(/\s+/g, " ") + (end < body.length ? "…" : "");
}

export function rankGlobalSearch(query: string, routes: CommandItem[], content: Content[], t: Translate): CommandItem[] {
  const term = query.trim().toLowerCase();
  if (!term) return routes;
  const records: { item: CommandItem; rank: number }[] = [];
  const thoughts: CommandItem[] = [];
  const notes: CommandItem[] = [];
  const chats: CommandItem[] = [];

  for (const item of content) {
    const rank = titleRank(item.searchTitle, term);
    if (rank === 3 && !matchesFields(item, term)) continue;

    const index = item.body.toLowerCase().indexOf(term);
    const snippet = index >= 0 ? excerpt(item.body, index, term) : item.description;
    const description = [item.group, snippet].filter(Boolean).join(" · ");
    if (item.table === "ai_sessions" || item.table === "ai_messages") {
      chats.push({ ...item, description, group: t("AI 会话", "AI conversations") });
    } else if (rank === 3 && index >= 0 && !item.tags.some(tag => tag.toLowerCase().includes(term)) &&
      (item.table === "thoughts" || item.table === "learning_notes")) {
      if (item.table === "thoughts") {
        thoughts.push({ ...item, description: snippet, group: t("随想正文", "Thought text") });
      } else {
        notes.push({ ...item, description: snippet, group: t("学习笔记正文", "Learning note text") });
      }
    } else {
      records.push({ item: { ...item, description, group: t("内容条目", "Records") }, rank });
    }
  }

  const features = routes.filter(route => matchesFields(route, term))
    .map(route => ({ ...route, group: t("功能", "Features") }));
  records.sort((a, b) => a.rank - b.rank);
  return [...records.map(record => record.item), ...features, ...thoughts, ...notes, ...chats];
}
