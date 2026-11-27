import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { contentItem, sources, type Source, type SearchRow } from "@/lib/contentSearch";
import { AppCommandPalette } from "./AppCommandPalette";

const settings = vi.hoisted(() => ({ hidden_features: [] as string[], app_focus_mode: "full" }));
vi.mock("@/hooks/useData", () => ({ useSettings: () => ({ data: settings }) }));
vi.mock("@/contexts/LanguageContext", () => ({ useLang: () => ({ t: (zh: string) => zh }) }));

let records: ReturnType<typeof contentItem>[] = [];
vi.mock("@/hooks/useContentSearch", () => ({
  useContentSearch: (enabled: boolean) => ({ items: enabled ? records : [], loading: false, failed: false }),
}));

function record(table: Source[0], row: SearchRow) {
  return contentItem(sources.find(source => source[0] === table)!, row, false);
}

function Location() { const location = useLocation(); return <output aria-label="当前路由">{location.pathname + location.search}</output>; }
function show() { return render(<MemoryRouter><AppCommandPalette /><Location /></MemoryRouter>); }

beforeEach(() => { records = []; settings.hidden_features = []; settings.app_focus_mode = "full"; });
describe("Arc app command navigation", () => {
  it("ranks by the matched field before pagination and opens the first visible record with Enter", async () => {
    const body = "前言".repeat(100) + "Alpha 出现在正文深处";
    records = [
      ...Array.from({ length: 45 }, (_, i) => record("ai_messages", { id: String(i), session_id: "chat", content: "Alpha" })),
      record("ai_sessions", { id: "chat", title: "Alpha" }),
      record("learning_notes", { id: "n1", title: "课堂记录", content: body }),
      record("thoughts", { id: "t1", title: "", content: "Alpha 是一个想法" }),
      record("learning_notes", { id: "n2", title: "回顾 Alpha", content: body }),
      record("thoughts", { id: "t2", title: "Alpha 随想", content: body }),
      record("todos", { id: "todo", title: "Alpha" }),
    ];
    show();
    fireEvent.click(screen.getByRole("button", { name: "全局搜索" }));
    const input = await screen.findByRole("combobox");
    fireEvent.change(input, { target: { value: "alpha" } });
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(40));
    const options = screen.getAllByRole("option");
    expect(options.slice(0, 5).map(option => option.querySelector("strong")?.textContent))
      .toEqual(["Alpha", "Alpha 随想", "回顾 Alpha", "Alpha 是一个想法", "课堂记录"]);
    expect(options[4]).toHaveTextContent("Alpha 出现在正文深处");
    expect(screen.getAllByRole("group").map(group => group.getAttribute("aria-label")))
      .toEqual(["内容条目", "随想正文", "学习笔记正文", "AI 会话"]);
    fireEvent.click(screen.getByRole("button", { name: /显示更多/ }));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(51));
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByLabelText("当前路由")).toHaveTextContent("/todos?focus=todo");
  });

  it("does not expose the retired life newspaper", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /全局搜索/ }));
    const input = await screen.findByRole("combobox", { name: "全局搜索" });
    fireEvent.change(input, { target: { value: "生活日报" } });
    expect(screen.queryByRole("option", { name: /生活日报/ })).not.toBeInTheDocument();
  });
  it("keeps normal navigation for retired exam-only settings and removes exam commands", async () => {
    settings.app_focus_mode = "civil_service";
    show();
    fireEvent.click(screen.getByRole("button", { name: /全局搜索/ }));
    await screen.findByRole("combobox", { name: "全局搜索" });
    expect(screen.getByRole("option", { name: /学习笔记/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /随想/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /考公|备考/ })).not.toBeInTheDocument();
  });

  it("filters the original command list and executes the selected route with Enter", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /全局搜索/ }));
    const input = await screen.findByRole("combobox", { name: "全局搜索" });
    fireEvent.change(input, { target: { value: "记账" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(screen.getByLabelText("当前路由")).toHaveTextContent("/finance"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.body.style.pointerEvents).not.toBe("none");
    expect(document.body).not.toHaveAttribute("data-scroll-locked");
  });

  it("honors feature visibility rather than revealing hidden routes", async () => {
    settings.hidden_features = ["finance"];
    show();
    fireEvent.click(screen.getByRole("button", { name: /全局搜索/ }));
    const input = await screen.findByRole("combobox", { name: "全局搜索" });
    fireEvent.change(input, { target: { value: "记账" } });
    expect(screen.queryByRole("option", { name: /记账/ })).not.toBeInTheDocument();
  });

  it("opens by keyboard, clears the query before closing, and restores focus", async () => {
    show();
    const trigger = screen.getByRole("button", { name: /全局搜索/ });
    trigger.focus();
    fireEvent.keyDown(document, { key: "k", metaKey: true });
    const input = await screen.findByRole("combobox", { name: "全局搜索" });
    fireEvent.change(input, { target: { value: "日程" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("");
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
