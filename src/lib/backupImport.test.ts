import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { cancelImport, importKey, runImport, type ImportRow, type ImportState } from "./backupImport";

function backup(input: unknown) {
  return { name: "backup.json", text: async () => JSON.stringify(input) } as File;
}

describe("settings backup import", () => {
  it("retains exact failures and reuses the same ID on retry", async () => {
    const client = new QueryClient();
    const attempts: ImportRow[] = [];
    const write = async (row: ImportRow) => {
      attempts.push(row);
      if (attempts.length === 2) throw new Error("offline");
    };
    await runImport(client, backup({ todos: [{ id: "a" }, { title: "old record" }, null], settings: [{}] }), write);
    expect(client.getQueryData(importKey)).toMatchObject({ total: 4, saved: 1, failed: 1, skipped: 2, reason: expect.stringContaining("offline") });
    await runImport(client, null, write);
    expect(attempts).toHaveLength(3);
    expect(attempts[2]).toEqual({ ...attempts[1], verify: true, reason: "offline" });
    expect(client.getQueryData(importKey)).toMatchObject({ saved: 2, failed: 0, skipped: 2, retryRows: [] });
  });

  it("settles the in-flight row on cancellation and blocks duplicate imports", async () => {
    const client = new QueryClient();
    let finish!: () => void;
    const write = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const file = backup({ todos: [{ id: "a" }, { id: "b" }] });
    const done = runImport(client, file, write);
    await Promise.resolve();
    await runImport(client, file, write);
    cancelImport(client);
    finish();
    await done;
    expect(write).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(importKey)).toMatchObject({ phase: "cancelled", total: 2, saved: 1 });
  });

  it("preflights the whole file before writing and isolates late results after sign-out", async () => {
    const client = new QueryClient();
    const write = vi.fn(async () => {});
    await runImport(client, backup({ todos: [{}], thoughts: null }), write);
    expect(client.getQueryData<ImportState>(importKey)?.phase).toBe("error");
    expect(write).not.toHaveBeenCalled();
    await runImport(client, backup({ todos: [{ id: "a" }, { id: "b" }] }), async () => { write(); client.clear(); });
    expect(write).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(importKey)).toBeUndefined();
  });
});
