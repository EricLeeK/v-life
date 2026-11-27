import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { BackupImport } from "./BackupImport";

const db = vi.hoisted(() => ({ write: vi.fn(), read: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({
  upsert: db.write,
  select: () => ({ eq: () => ({ maybeSingle: db.read }) }),
}) } }));

it("restores an import result on return and reconciles a lost acknowledgement before retrying", async () => {
  const client = new QueryClient();
  db.write.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: "offline" } });
  const mount = () => render(<QueryClientProvider client={client}><BackupImport /></QueryClientProvider>);
  const first = mount();
  const secondRow = { id: "b", title: "second" };
  const file = { name: "two.json", text: async () => JSON.stringify({ todos: [{ id: "a", title: "first" }, secondRow] }) };
  fireEvent.change(first.container.querySelector("input")!, { target: { files: [file] } });
  expect(await screen.findByRole("alert")).toHaveTextContent("todos #2");
  first.unmount();
  const next = mount();
  db.read.mockResolvedValue({ data: secondRow, error: null });
  fireEvent.click(screen.getByRole("button", { name: "重试失败记录" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("导入完成"));
  expect(screen.getByText(/成功 2/)).toBeVisible();
  expect(db.write).toHaveBeenCalledTimes(2);
  expect(db.read).toHaveBeenCalledOnce();
  next.unmount();
  client.clear();
});
