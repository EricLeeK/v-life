import { deleteRecordById } from "@/lib/confirmedDelete";
import type { ReactNode } from "react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { pantryHooks, useDeleteLearningNote, useDeleteProjectTask } from "./useData";

const api = vi.hoisted(() => ({ remove: vi.fn(), read: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({
    delete: () => ({ eq: () => ({ select: () => ({ maybeSingle: api.remove }) }) }),
    select: () => ({ eq: () => ({ maybeSingle: api.read }) }),
  }) },
}));

it.each([
  { kind: "pantry", key: ["pantry"], useRemove: () => { const mutation = pantryHooks.useDelete(); return () => mutation.mutateAsync("a"); } },
  { kind: "notes", key: ["learning_notes", "c"], useRemove: () => { const mutation = useDeleteLearningNote(); return () => mutation.mutateAsync({ id: "a", course_id: "c" }); } },
  { kind: "project items", key: ["project_tasks", "p"], useRemove: () => { const mutation = useDeleteProjectTask(); return () => mutation.mutateAsync({ id: "a", project_id: "p" }); } },
])("keeps $kind visible until acknowledgement without rolling back another edit", async ({ useRemove, key }) => {
  const client = new QueryClient();
  client.setQueryData(key, [{ id: "a" }, { id: "b" }]);
  const view = renderHook(useRemove, { wrapper: ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  let respond!: (value: unknown) => void;
  api.remove.mockImplementationOnce(() => new Promise(resolve => { respond = resolve; }));
  const pending = view.result.current().catch((error: unknown) => error);
  await waitFor(() => expect(respond).toBeDefined());
  expect(client.getQueryData(key)).toEqual([{ id: "a" }, { id: "b" }]);
  client.setQueryData(key, [{ id: "a" }, { id: "b", title: "changed" }]);
  await act(async () => { respond({ error: new Error("offline") }); await pending; });
  expect(client.getQueryData(key)).toEqual([{ id: "a" }, { id: "b", title: "changed" }]);
  api.remove.mockResolvedValueOnce({ data: { id: "a" }, error: null });
  await act(async () => { await view.result.current(); });
  expect(client.getQueryData(key)).toEqual([{ id: "b", title: "changed" }]);
  view.unmount();
  client.clear();
});

it("confirms an already deleted row and reports a rejected delete that left the row visible", async () => {
  api.remove.mockResolvedValue({ data: null, error: null });
  api.read.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: { id: "a" }, error: null });
  await expect(deleteRecordById("todos", "a")).resolves.toBeUndefined();
  await expect(deleteRecordById("todos", "a")).rejects.toThrow("Record still exists");
});

it("reports an offline delete immediately and leaves retry to the user", async () => {
  const client = new QueryClient();
  client.setQueryData(["pantry"], [{ id: "a" }]);
  const online = onlineManager.isOnline();
  const view = renderHook(() => pantryHooks.useDelete(), { wrapper: ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  try {
    onlineManager.setOnline(false);
    api.remove.mockResolvedValueOnce({ data: null, error: new Error("offline") });
    await act(async () => { await expect(view.result.current.mutateAsync("a")).rejects.toThrow("offline"); });
    expect(client.getQueryData(["pantry"])).toEqual([{ id: "a" }]);
  } finally {
    view.unmount();
    client.clear();
    onlineManager.setOnline(online);
  }
});
