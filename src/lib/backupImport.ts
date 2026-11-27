import type { QueryClient } from "@tanstack/react-query";
import { getErrorMessage } from "./errorMessage";

export const backupTables = ["pantry_items", "belongings_daily", "belongings_durable", "schedule_events", "calorie_records", "finance_records", "todos", "thoughts", "settings"] as const;
type Table = Exclude<typeof backupTables[number], "settings">;
export type ImportRow = { table: Table; number: number; values: Record<string, unknown> & { id: string }; verify?: boolean; reason?: string };
export const importKey = ["backup_import"] as const;

export type ImportState = {
  id: string;
  name: string;
  phase: "reading" | "writing" | "stopping" | "done" | "cancelled" | "error";
  total: number;
  saved: number;
  skipped: number;
  failed: number;
  remainingSeconds: number | null;
  retryRows: ImportRow[];
  reason: string;
};

export function importBusy(state?: ImportState | null) {
  return state?.phase === "reading" || state?.phase === "writing" || state?.phase === "stopping";
}

function readRows(text: string) {
  const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid JSON backup");
  const rows: ImportRow[] = [];
  let skipped = 0;
  let recognized = false;
  for (const table of backupTables) {
    if (!Object.prototype.hasOwnProperty.call(data, table)) continue;
    recognized = true;
    const entries = (data as Record<string, unknown>)[table];
    if (!Array.isArray(entries)) throw new Error(table + " · Expected an array");
    if (table === "settings") { skipped += entries.length; continue; }
    entries.forEach((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry) || !Object.keys(entry).length ||
          (entry.id != null && (typeof entry.id !== "string" || !entry.id.trim()))) {
        skipped++;
        return;
      }
      rows.push({ table, number: index + 1, values: { ...entry, id: entry.id ?? crypto.randomUUID() } });
    });
  }
  if (!recognized) throw new Error("No supported tables");
  for (const [table, entries] of Object.entries(data)) {
    if (!backupTables.some(name => name === table) && Array.isArray(entries)) skipped += entries.length;
  }
  return { rows, skipped };
}

export function cancelImport(client: QueryClient) {
  client.setQueryData<ImportState>(importKey, state => state && importBusy(state) ? { ...state, phase: "stopping" } : state);
}

// The account-scoped query cache keeps the result available when returning to Settings.
// Clearing that cache at sign-out also stops the loop before its next write.
export async function runImport(client: QueryClient, file: File | null, write: (row: ImportRow) => Promise<void>) {
  const previous = client.getQueryData<ImportState>(importKey);
  if (importBusy(previous) || (!file && !previous?.retryRows.length)) return;
  const id = crypto.randomUUID();
  let state: ImportState = file ? {
    id, name: file.name, phase: "reading", total: 0, saved: 0, skipped: 0, failed: 0,
    retryRows: [], reason: "", remainingSeconds: null,
  } : { ...previous!, id, phase: "writing", failed: 0, retryRows: [], reason: "", remainingSeconds: null };
  client.setQueryData(importKey, state);
  const current = () => client.getQueryData<ImportState>(importKey);
  const publish = (patch: Partial<ImportState>) => {
    const live = current();
    if (live?.id !== id) return;
    state = { ...state, ...patch };
    if (live.phase === "stopping" && state.phase === "writing") state.phase = "stopping";
    client.setQueryData(importKey, state);
  };
  const changed = new Set<Table>();
  try {
    const batch = file ? readRows(await file.text()) : { rows: previous!.retryRows, skipped: previous!.skipped };
    publish({ phase: "writing", total: file ? batch.rows.length + batch.skipped : previous!.total, skipped: batch.skipped });
    const failures: ImportRow[] = [];
    const start = Date.now();
    for (const [index, row] of batch.rows.entries()) {
      const live = current();
      if (live?.id !== id) return;
      if (live.phase === "stopping") {
        const retryRows = file ? failures : [...failures, ...batch.rows.slice(index)];
        publish({ phase: "cancelled", failed: retryRows.length, retryRows, remainingSeconds: null });
        return;
      }
      try {
        await write(row);
        changed.add(row.table);
        state = { ...state, saved: state.saved + 1 };
      } catch (error) {
        failures.push({ ...row, verify: true, reason: getErrorMessage(error) });
        state = { ...state, failed: failures.length, reason: row.table + " #" + row.number + " · " + getErrorMessage(error) };
      }
      const elapsed = Date.now() - start;
      publish({ remainingSeconds: elapsed < 1000 ? null : Math.ceil(elapsed / (index + 1) * (batch.rows.length - index - 1) / 1000) });
    }
    const unfinished = state.saved + state.skipped + state.failed < state.total;
    publish({ phase: unfinished ? "cancelled" : "done", retryRows: failures, remainingSeconds: null });
  } catch (error) {
    publish({ phase: "error", reason: getErrorMessage(error) });
  } finally {
    if (current()?.id === id) {
      const keys = { pantry_items: "pantry", belongings_daily: "belongings_daily", belongings_durable: "belongings_durable",
        schedule_events: "schedule", calorie_records: "calories", finance_records: "finance", todos: "todos", thoughts: "thoughts" };
      for (const table of changed) void client.invalidateQueries({ queryKey: [keys[table]] });
      if (changed.has("todos")) void client.invalidateQueries({ queryKey: ["daily_tasks"] });
    }
  }
}
