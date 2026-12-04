import { handledImportKey } from "./ImportNotification";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { useRef } from "react";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useLang } from "@/contexts/LanguageContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import type { TablesInsert } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { cancelImport, importBusy, importKey, runImport, type ImportRow, type ImportState } from "@/lib/backupImport";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";

export function BackupImport({ globalNotification = false }: { globalNotification?: boolean }) {
  const { t } = useLang();
  const { isDemo, demoData, addRecord, updateRecord } = useDemoMode();
  const client = useQueryClient();
  const { data: job } = useQuery<ImportState>({ queryKey: importKey, queryFn: skipToken, gcTime: Infinity });
  const { data: handled } = useQuery<string>({ queryKey: handledImportKey, queryFn: skipToken, gcTime: Infinity });
  const input = useRef<HTMLInputElement>(null);
  const busy = importBusy(job);
  const showProgress = useDelayedBusy(busy);

  // Include earlier rows from this file even before React renders the updated demo store.
  const added = new Set<string>();
  const write = async ({ table, values, verify }: ImportRow) => {
    if (isDemo) {
      const key = table + "/" + values.id;
      if (added.has(key) || demoData[table].some(row => row.id === values.id)) updateRecord(table, values.id, values);
      else { addRecord(table, values); added.add(key); }
      return;
    }
    if (verify) {
      const { data, error } = await supabase.from(table).select("*").eq("id", values.id).maybeSingle();
      if (error) throw error;
      if (data && Object.entries(values).every(([key, value]) =>
        JSON.stringify((data as Record<string, unknown>)[key]) === JSON.stringify(value))) return;
      if (client.getQueryData<ImportState>(importKey)?.phase !== "writing") throw new Error("Import stopped");
    }
    // The table is allow-listed and each row has a stable ID, including rows from older backups.
    const { error } = await supabase.from(table).upsert(values as TablesInsert<typeof table>, { onConflict: "id" });
    if (error) throw error;
  };
  const processed = job ? job.saved + job.skipped + job.failed : 0;
  return <>
    <input ref={input} type="file" accept=".json,application/json" className="hidden" onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void runImport(client, file, write);
    }} />
    <Button variant="secondary" aria-disabled={busy} aria-busy={busy} busy={busy && showProgress} busyLabel={t("正在导入", "Importing")} className="w-full"
      onClick={() => { if (!busy) input.current?.click(); }}>
      <Upload className="mr-2 h-4 w-4" />{t("导入数据", "Import Data")} (JSON)
    </Button>
    {job && (!globalNotification || handled === job.id) && (!busy || showProgress) && <div className="space-y-2 rounded-md border p-3 text-sm">
      <p role="status" className="font-medium break-all">{job.name} · {
        job.phase === "reading" ? t("正在读取文件", "Reading file")
        : job.phase === "stopping" ? t("正在停止", "Stopping")
        : busy ? t("正在导入", "Importing")
        : job.phase === "error" ? t("文件读取失败", "Could not read backup")
        : job.phase === "cancelled" ? t("导入已取消", "Import cancelled")
        : job.failed ? (job.saved ? t("部分记录导入失败", "Import finished with errors") : t("导入失败", "Import failed"))
        : job.saved ? t("导入完成", "Import finished") : t("没有导入记录", "No records imported")}</p>
      {job.phase !== "reading" && job.phase !== "error" && <>
        <p>{t("已处理", "Processed")} {processed}/{job.total} · {t("成功", "Saved")} {job.saved} · {t("失败", "Failed")} {job.failed} · {t("跳过", "Skipped")} {job.skipped}</p>
        {showProgress && job.total > 0 && <>
          <Progress value={100 * processed / job.total} aria-label={t("导入进度", "Import progress")} className="h-1" />
          {busy && <p className="text-xs text-muted-foreground">{job.remainingSeconds == null ? t("正在估算剩余时间…", "Estimating…") : t(`约剩 ${job.remainingSeconds} 秒`, `About ${job.remainingSeconds}s left`)}</p>}
        </>}
      </>}
      {job.reason && <p role="alert" className="break-words text-xs text-destructive">{job.reason}</p>}
      {!busy && job.retryRows.length > 1 && <details className="text-xs">
        <summary>{t("查看失败记录", "View failed rows")} ({job.retryRows.length})</summary>
        <ul className="mt-1 space-y-1">{job.retryRows.map(row =>
          <li key={row.table + "/" + row.number}>{row.table} #{row.number} · {row.reason}</li>
        )}</ul>
      </details>}
      {busy && <Button size="sm" variant="outline" disabled={job.phase === "stopping"} onClick={() => cancelImport(client)}>{t("停止后续导入", "Stop remaining rows")}</Button>}
      {!busy && job.retryRows.length > 0 && <Button size="sm" variant="outline" onClick={() => void runImport(client, null, write)}>{t("重试失败记录", "Retry failed rows")}</Button>}
    </div>}
    <p className="text-xs text-muted-foreground">{isDemo ? t("导入到本次游客数据，按 ID 合并记录。", "Import into this guest session and merge records by ID.") : t("按 ID 合并记录，跳过设置。可离开此页，返回后查看结果。", "Records are merged by ID. Settings are skipped. Return here to see the result.")}</p>
  </>;
}
