import type { QueryClient } from "@tanstack/react-query";
import { backupTables } from "./backupImport";
import { getErrorMessage } from "./errorMessage";

export const exportKey = ["backup_export"] as const;
export type ExportJob = {
  id: string;
  name: string;
  phase: "reading" | "packing" | "done" | "cancelled" | "error";
  tables: number;
  seconds: number | null;
  blob?: Blob;
  reason?: string;
};

export async function exportBackup(
  client: QueryClient,
  read: (table: typeof backupTables[number], offset: number, size: number) => Promise<unknown[]>,
) {
  const previous = client.getQueryData<ExportJob>(exportKey);
  if (previous?.phase === "reading" || previous?.phase === "packing") return;
  const job: ExportJob = {
    id: crypto.randomUUID(),
    name: `v-life-backup-${new Date().toISOString().slice(0, 10)}.json`,
    phase: "reading",
    tables: 0,
    seconds: null,
  };
  const started = Date.now();
  const publish = () => client.setQueryData(exportKey, { ...job });
  publish();
  const active = () => {
    const current = client.getQueryData<ExportJob>(exportKey);
    return current?.id === job.id && current.phase !== "cancelled";
  };
  try {
    const result: Record<string, unknown[]> = {};
    for (const table of backupTables) {
      const rows: unknown[] = [];
      while (active()) {
        const page = await read(table, rows.length, 500);
        if (!active()) return;
        rows.push(...page);
        if (page.length < 500) break;
      }
      if (!active()) return;
      result[table] = rows;
      job.tables++;
      const elapsed = Date.now() - started;
      job.seconds = elapsed < 1000
        ? null
        : Math.ceil(elapsed / job.tables * (backupTables.length - job.tables) / 1000);
      publish();
    }
    job.phase = "packing";
    publish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (!active()) return;
    job.blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    job.phase = "done";
    publish();
  } catch (error) {
    if (!active()) return;
    job.phase = "error";
    job.reason = getErrorMessage(error);
    publish();
  }
}
