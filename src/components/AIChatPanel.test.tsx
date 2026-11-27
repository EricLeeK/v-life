import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AIChatPanel } from "./AIChatPanel";

const api = vi.hoisted(() => ({
  invoke: vi.fn(),
  from: vi.fn(),
  loadMessages: vi.fn(),
  insertPantry: vi.fn(),
  deletePantry: vi.fn(),
  mode: "confirm",
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: api.from, functions: { invoke: api.invoke } } }));
vi.mock("@/hooks/useData", () => ({ useAddToToday: () => ({ mutateAsync: vi.fn() }), useSettings: () => ({ data: { ai_mode: api.mode } }) }));
vi.mock("@/contexts/DemoModeContext", () => ({ useDemoMode: () => ({ isDemo: false }) }));
vi.mock("@/contexts/LanguageContext", () => ({ useLang: () => ({ lang: "en", t: (_zh: string, en: string) => en }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const sessions = [
  { id: "older", title: "Older conversation", updated_at: "2026-09-07T10:00:00Z" },
  { id: "other", title: "Another conversation", updated_at: "2026-09-06T10:00:00Z" },
];
const previewResponse = {
  data: { result: { summary: "Record milk", operations: [{ module: "pantry", action: "create", data: { name: "Milk" } }] } },
  error: null,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function renderChat() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["ai_sessions"], sessions);
  return render(<QueryClientProvider client={client}><AIChatPanel initialOpen /></QueryClientProvider>);
}

function enterMessage(text = "Please record milk") {
  const input = screen.getByRole("textbox", { name: "Message input" });
  fireEvent.change(input, { target: { value: text } });
  return input;
}

describe("AI chat interaction safety", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.mode = "confirm";
    api.invoke.mockResolvedValue(previewResponse);
    api.loadMessages.mockResolvedValue({ data: [{ role: "assistant", content: "Older reply", images: null, actions: null }], error: null });
    api.insertPantry.mockResolvedValue({ data: { id: "milk" }, error: null });
    api.from.mockImplementation((table: string) => {
      if (table === "ai_sessions") return {
        select: () => ({ order: () => ({ limit: async () => ({ data: sessions, error: null }) }) }),
        insert: () => ({ select: () => ({ single: async () => ({ data: { id: "current" }, error: null }) }) }),
        update: () => ({ eq: async () => ({ error: null }) }),
      };
      if (table === "ai_messages") return {
        insert: async () => ({ error: null }),
        select: () => ({ eq: (_column: string, id: string) => ({ order: () => api.loadMessages(id) }) }),
      };
      if (table === "weight_records") return {
        upsert: () => ({ select: () => ({ single: async () => ({ data: { id: "existing-weight" }, error: null }) }) }),
      };
      if (table === "pantry_items") return {
        delete: () => ({ eq: (_key: string, id: string) => api.deletePantry(id) }),
        insert: (row: unknown) => ({ select: () => ({ single: () => api.insertPantry(row) }) }),
      };
      throw new Error(`Unexpected test table: ${table}`);
    });
  });
  afterEach(cleanup);

  it.each([
    { isComposing: true, keyCode: 13 },
    { isComposing: false, keyCode: 229 },
  ])("leaves IME candidate Enter to the browser (%j)", async (composition) => {
    renderChat();
    const input = enterMessage("牛奶");
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...composition });
    act(() => { input.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(false);
    expect(input).toHaveValue("牛奶");
    await act(async () => {});
    expect(api.invoke).not.toHaveBeenCalled();
  });

  it("allows Shift+Enter newline and sends on ordinary Enter", async () => {
    renderChat();
    const input = enterMessage();
    const event = new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true });
    act(() => { input.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(false);
    expect(api.invoke).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(api.invoke).toHaveBeenCalledTimes(1));
    await screen.findByRole("button", { name: "Confirm" });
  });

  it("executes an operation only once for two clicks before React renders", async () => {
    renderChat();
    fireEvent.keyDown(enterMessage(), { key: "Enter" });
    const confirm = await screen.findByRole("button", { name: "Confirm" });
    await waitFor(() => expect(confirm).toBeEnabled());
    const insert = deferred<{ data: { id: string }; error: null }>();
    api.insertPantry.mockReturnValue(insert.promise);
    act(() => {
      confirm.click();
      confirm.click();
    });
    expect(api.insertPantry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "New chat" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "History" })).toBeDisabled();
    await act(async () => { insert.resolve({ data: { id: "milk" }, error: null }); });
    expect(await screen.findByText("Executed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    act(() => { confirm.click(); });
    expect(api.insertPantry).toHaveBeenCalledTimes(1);
  });

  it("does not offer destructive undo for an upsert that may have updated a prior entry", async () => {
    api.mode = "direct";
    api.invoke.mockResolvedValueOnce({ data: { result: { summary: "Recorded weight", operations: [
      { module: "weight", action: "create", data: { weight: 70, date: "2026-09-07" } },
    ] } }, error: null });
    renderChat();
    fireEvent.keyDown(enterMessage("Record weight"), { key: "Enter" });
    await screen.findByText("Executed");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("keeps slow undo available and retries only unsuccessful deletions", async () => {
    api.mode = "direct";
    const op = previewResponse.data.result.operations[0];
    api.invoke.mockResolvedValueOnce({ data: { result: { summary: "Added", operations: [op, { ...op, data: { name: "Eggs" } }] } }, error: null });
    api.insertPantry.mockResolvedValueOnce({ data: { id: "milk" }, error: null })
      .mockResolvedValueOnce({ data: { id: "eggs" }, error: null });
    const first = deferred<{ error: null }>();
    api.deletePantry.mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ error: { message: "Offline" } }).mockResolvedValueOnce({ error: null });
    vi.useFakeTimers();
    try {
      renderChat();
      fireEvent.keyDown(enterMessage(), { key: "Enter" });
      await act(async () => {});
      const undo = screen.getByRole("button", { name: "Undo" });
      act(() => { undo.click(); undo.click(); });
      expect(api.deletePantry).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("progressbar")).toBeNull();
      act(() => { vi.advanceTimersByTime(8100); });
      expect(screen.getByText("Processed 0/2")).toBeInTheDocument();
      await act(async () => { first.resolve({ error: null }); });
      act(() => { vi.advanceTimersByTime(500); });
      expect(screen.getByText("1 undone, 1 failed")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await act(async () => {});
      expect(api.deletePantry.mock.calls.map(([id]) => id)).toEqual(["eggs", "milk", "milk"]);
      expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the active conversation fixed while a reply is in flight", async () => {
    const reply = deferred<typeof previewResponse>();
    api.invoke.mockReturnValue(reply.promise);
    renderChat();
    fireEvent.keyDown(enterMessage(), { key: "Enter" });
    await waitFor(() => expect(api.invoke).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "New chat" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "History" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "New chat" }));
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    expect(screen.getByText("Please record milk")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Older conversation" })).not.toBeInTheDocument();
    await act(async () => { reply.resolve(previewResponse); });
    expect(screen.getByText("Please record milk")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "New chat" })).toBeEnabled());
  });

  it("keeps the current transcript after a failed history read and retries the selected session", async () => {
    renderChat();
    const history = () => fireEvent.click(screen.getByRole("button", { name: "History" }));
    history();
    fireEvent.click(screen.getByRole("button", { name: "Older conversation" }));
    await screen.findByText("Older reply");
    api.loadMessages.mockResolvedValueOnce({ data: null, error: { message: "Offline" } });
    history();
    fireEvent.click(screen.getByRole("button", { name: "Another conversation" }));
    const error = await screen.findByRole("alert");
    expect(error).toHaveTextContent("Couldn't open this conversation");
    expect(error).not.toHaveTextContent("Offline");
    history();
    expect(screen.getByText("Older reply")).toBeVisible();
    history();
    api.loadMessages.mockResolvedValueOnce({ data: [{ role: "assistant", content: "Other reply" }] });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Other reply")).toBeVisible();
    expect(api.loadMessages).toHaveBeenLastCalledWith("other");
  });

  it("prevents overlapping history loads and a new conversation during history loading", async () => {
    const history = deferred<{ data: Array<{ role: string; content: string; images: null; actions: null }>; error: null }>();
    api.loadMessages.mockReturnValue(history.promise);
    renderChat();
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    const older = screen.getByRole("button", { name: "Older conversation" });
    const another = screen.getByRole("button", { name: "Another conversation" });
    const newChat = screen.getByRole("button", { name: "New chat" });
    act(() => {
      older.click();
      another.click();
      newChat.click();
    });
    expect(api.loadMessages).toHaveBeenCalledTimes(1);
    expect(newChat).toBeDisabled();
    await act(async () => {
      history.resolve({ data: [{ role: "assistant", content: "Older reply", images: null, actions: null }], error: null });
    });
    expect(await screen.findByText("Older reply")).toBeInTheDocument();
  });

  it("joins neighboring bubbles after a local deletion and restores the saved transcript on reload", async () => {
    api.loadMessages.mockResolvedValue({ data: [
      { role: "user", content: "First question" },
      { role: "assistant", content: "Middle reply" },
      { role: "user", content: "Another question" },
    ] });
    renderChat();
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    fireEvent.click(screen.getByRole("button", { name: "Older conversation" }));
    const middle = await screen.findByText("Middle reply");
    const first = screen.getByText("First question").closest("[data-chat-group]");
    expect(first).toHaveAttribute("data-chat-group", "single");
    fireEvent.contextMenu(middle);
    fireEvent.click(within(screen.getByRole("group", { name: "Message actions" })).getByRole("button", { name: "Delete" }));
    expect(screen.queryByText("Middle reply")).not.toBeInTheDocument();
    expect(screen.getByText("First question").closest("[data-chat-group]")).toBe(first);
    expect(first).toHaveAttribute("data-chat-group", "first");
    expect(screen.getByText("Another question").closest("[data-chat-group]")).toHaveAttribute("data-chat-group", "last");
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    fireEvent.click(screen.getByRole("button", { name: "Older conversation" }));
    expect(await screen.findByText("Middle reply")).toBeInTheDocument();
  });

  it("regenerates using the selected reply's preceding context", async () => {
    api.loadMessages.mockResolvedValue({ data: [
      { role: "user", content: "First question" },
      { role: "assistant", content: "First reply" },
      { role: "user", content: "Later question" },
    ] });
    const reply = deferred<{ data: { result: { summary: string } }; error: null }>();
    api.invoke.mockReturnValue(reply.promise);
    renderChat();
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    fireEvent.click(screen.getByRole("button", { name: "Older conversation" }));
    fireEvent.contextMenu(await screen.findByText("First reply"));
    fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(await screen.findByText("Thinking")).toBeInTheDocument();
    expect(api.invoke).toHaveBeenCalledWith("ai-chat", { signal: expect.any(AbortSignal), body: {
      stream:true,
      session_id: "older",
      messages: [{ role: "user", content: "First question" }],
    } });
    await act(async () => { reply.resolve({ data: { result: { summary: "New reply" } }, error: null }); });
    expect(await screen.findByText("New reply")).toBeInTheDocument();
    expect(screen.getByText("Later question")).toBeInTheDocument();
    expect(screen.queryByText("Thinking")).not.toBeInTheDocument();
  });
  it("renders the first delta before completion and withholds operations until the final event", async () => {
    let writer!: ReadableStreamDefaultController<Uint8Array>;
    const response = new Response(new ReadableStream<Uint8Array>({start(controller) { writer=controller; }}),{headers:{"Content-Type":"text/event-stream"}});
    const send = (event: unknown) => writer.enqueue(new TextEncoder().encode("data: "+JSON.stringify(event)+"\n\n"));
    api.invoke.mockResolvedValue({data:response,error:null});
    renderChat();
    fireEvent.keyDown(enterMessage(),{key:"Enter"});
    await waitFor(()=>expect(api.invoke).toHaveBeenCalledOnce());
    await act(async () => {send({type:"stage",stage:"writing"});send({type:"delta",text:"Checking milk"});});
    expect(await screen.findByText("Checking milk")).toBeVisible();
    expect(screen.queryByRole("button",{name:"Confirm"})).toBeNull();
    await act(async () => {send({type:"done",result:previewResponse.data.result});writer.close();});
    expect(await screen.findByRole("button",{name:"Confirm"})).toBeVisible();
    expect(api.insertPantry).not.toHaveBeenCalled();
  });

  it("stops a long answer and keeps its partial text without applying operations", async () => {
    let writer!: ReadableStreamDefaultController<Uint8Array>;
    let signal!: AbortSignal;
    api.invoke.mockImplementation(async (_name, options) => {
      signal = options.signal;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          writer = controller;
          signal.addEventListener("abort", () => controller.error(new Error("aborted")), {once:true});
        },
      });
      return {data:new Response(body),error:null};
    });
    renderChat();
    const input = enterMessage();
    vi.useFakeTimers();
    try {
      await act(async () => { fireEvent.keyDown(input,{key:"Enter"}); });
      await act(async () => {
        writer.enqueue(new TextEncoder().encode('data: {"type":"delta","text":"First words"}\n\n'));
        await vi.advanceTimersByTimeAsync(10000);
      });
      fireEvent.click(screen.getByRole("button",{name:"Stop reply"}));
      await act(async () => {});
      expect(signal.aborted).toBe(true);
      expect(screen.getByText(/First words.*Reply stopped/s)).toBeVisible();
      expect(api.insertPantry).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it("steps back the app shell while open and clears step-back when closed", () => {
    renderChat();
    expect(document.documentElement).toHaveAttribute("data-shell-stepback", "true");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(document.documentElement).not.toHaveAttribute("data-shell-stepback");
  });

});
