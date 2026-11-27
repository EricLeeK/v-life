import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { exportBackup, type ExportJob, exportKey } from "./backupExport";

it("pages within a table and only offers a complete backup", async () => {
  const client = new QueryClient();
  const read = vi.fn(async (table: string, offset: number) =>
    table === "todos" ? Array.from({ length: offset === 0 ? 500 : 1 }, (_, i) => ({ id: offset + i })) : []
  );
  await exportBackup(client, read);
  const result = client.getQueryData<ExportJob>(exportKey)!;
  expect(result).toMatchObject({ phase: "done", tables: 9 });
  expect(read).toHaveBeenCalledWith("todos", 500, 500);
  expect(result.blob?.size).toBeGreaterThan(500);
  client.clear();
});

it("preserves cancellation while a table read is in flight and skips later tables", async () => {
  const client = new QueryClient();
  let finish!: (rows: unknown[]) => void;
  const read = vi.fn(() =>
    new Promise<unknown[]>((resolve) => {
      finish = resolve;
    })
  );
  const done = exportBackup(client, read);
  client.setQueryData<ExportJob>(exportKey, (job) => job && ({ ...job, phase: "cancelled" }));
  finish([]);
  await done;
  expect(read).toHaveBeenCalledTimes(1);
  expect(client.getQueryData(exportKey)).toMatchObject({ phase: "cancelled", tables: 0 });
  expect(client.getQueryData<ExportJob>(exportKey)?.blob).toBeUndefined();
  client.clear();
});
