import { type ExportJob, exportKey } from "@/lib/backupExport";
import { backupTables } from "@/lib/backupImport";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileJson, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "@/contexts/LanguageContext";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { cancelImport, importBusy, importKey, type ImportState } from "@/lib/backupImport";
import { Progress } from "./ui/progress";

export const handledImportKey = ["handled_backup_import"] as const;

function TaskNotice({ label, title, announcement, success, closeLabel, closing, onOpen, onClose, children }: {
  label: string;
  title: string;
  announcement: string;
  success: boolean;
  closeLabel: string;
  closing?: boolean;
  onOpen: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <aside
      aria-label={label}
      className="pointer-events-auto flex w-[min(344px,calc(100vw-24px))] items-start gap-3 rounded-3xl border bg-card p-3.5 text-card-foreground shadow-lg motion-safe:animate-in motion-safe:slide-in-from-top-4"
    >
      <div
        aria-hidden="true"
        className={`grid size-8 shrink-0 place-items-center rounded-xl ${
          success ? "bg-cat-green text-white" : "bg-muted text-primary"
        }`}
      >
        {success ? <Check size={18} strokeWidth={3} /> : <FileJson size={18} />}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <button
          type="button"
          className="block w-full truncate text-left text-sm font-medium"
          onClick={onOpen}
        >
          {title}
        </button>
        <span role="status" className="sr-only">{announcement}</span>
        {children}
      </div>
      <button
        type="button"
        className="self-start rounded p-1 text-muted-foreground"
        aria-label={closeLabel}
        title={closeLabel}
        disabled={closing}
        onClick={onClose}
      >
        <X size={16} />
      </button>
    </aside>
  );
}

function ImportCard() {
  const { t } = useLang();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { data: job } = useQuery<ImportState>({ queryKey: importKey, queryFn: skipToken, gcTime: Infinity });
  const { data: handled } = useQuery<string>({
    queryKey: handledImportKey,
    queryFn: skipToken,
    gcTime: Infinity,
  });
  const busy = importBusy(job);
  const visible = useDelayedBusy(busy);
  const [long, setLong] = useState(false);
  useEffect(() => {
    setLong(false);
    if (!busy) return;
    const timer = setTimeout(() => setLong(true), 10000);
    return () => clearTimeout(timer);
  }, [busy, job?.id]);
  if (!job || handled === job.id || (busy && !visible)) return null;
  const processed = job.saved + job.failed + job.skipped;
  const success = job.phase === "done" && !job.failed;
  const title = busy
    ? job.phase === "stopping" ? t("正在停止", "Stopping") : t("正在导入", "Importing")
    : job.phase === "cancelled"
    ? t("导入已取消", "Import cancelled")
    : success
    ? t("导入完成", "Import complete")
    : t("导入遇到问题", "Import needs attention");
  const closeLabel = busy ? t("停止后续导入", "Stop remaining rows") : t("关闭通知", "Dismiss notification");
  return (
    <TaskNotice
      label={t("导入通知", "Import notification")}
      title={job.name + " · " + title}
      announcement={title}
      success={success}
      closeLabel={closeLabel}
      closing={job.phase === "stopping"}
      onOpen={() => {
        if (!busy) client.setQueryData(handledImportKey, job.id);
        navigate("/settings#settings-data");
        requestAnimationFrame(() => document.getElementById("settings-data")?.scrollIntoView?.());
      }}
      onClose={() => busy ? cancelImport(client) : client.setQueryData(handledImportKey, job.id)}
    >
      <p className="text-xs text-muted-foreground">
        {busy
          ? (
            <>
              {processed}/{job.total || "—"} · {job.remainingSeconds == null
                ? t("正在估算…", "Estimating…")
                : t(`约剩 ${job.remainingSeconds} 秒`, `About ${job.remainingSeconds}s left`)}
            </>
          )
          : t(
            `成功 ${job.saved} · 失败 ${job.failed} · 跳过 ${job.skipped}`,
            `Saved ${job.saved} · Failed ${job.failed} · Skipped ${job.skipped}`,
          )}
      </p>
      {busy && job.total > 0 && (
        <Progress
          value={100 * processed / job.total}
          className="h-1"
          aria-label={t("导入进度", "Import progress")}
        />
      )}
      {busy && long && (
        <p className="text-xs text-muted-foreground">
          {t("可以继续使用其他页面", "You can keep working on other pages")}
        </p>
      )}
    </TaskNotice>
  );
}

function ExportCard() {
  const { t } = useLang();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { data: job } = useQuery<ExportJob>({ queryKey: exportKey, queryFn: skipToken, gcTime: Infinity });
  const busy = job?.phase === "reading" || job?.phase === "packing";
  const show = useDelayedBusy(busy);
  if (!job || (busy && !show)) return null;
  const title = job.phase === "done"
    ? t("备份已就绪，点击下载", "Backup ready to download")
    : job.phase === "packing"
    ? t("正在打包备份", "Packing backup")
    : job.phase === "reading"
    ? t("正在读取备份数据", "Reading backup data")
    : job.phase === "error"
    ? t("导出失败", "Export failed")
    : t("导出已取消", "Export cancelled");
  const dismiss = () => client.setQueryData(exportKey, null);
  return (
    <TaskNotice
      label={t("导出通知", "Export notification")}
      title={title}
      announcement={title}
      success={job.phase === "done"}
      closeLabel={busy ? t("取消导出", "Cancel export") : t("关闭通知", "Dismiss notification")}
      onClose={() => busy ? client.setQueryData(exportKey, { ...job, phase: "cancelled" }) : dismiss()}
      onOpen={() => {
        if (!job.blob) {
          navigate("/settings#settings-data");
          return;
        }
        const url = URL.createObjectURL(job.blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = job.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        dismiss();
      }}
    >
      <p className="text-xs text-muted-foreground">
        {job.reason ||
          t(
            `已读取 ${job.tables}/${backupTables.length} 张表`,
            `Read ${job.tables}/${backupTables.length} tables`,
          )}
        {busy && (job.seconds === null
          ? t(" · 正在估算…", " · Estimating…")
          : t(` · 约剩 ${job.seconds} 秒`, ` · About ${job.seconds}s left`))}
      </p>
      {busy && <Progress value={100 * job.tables / backupTables.length} aria-label={title} className="h-1" />}
    </TaskNotice>
  );
}

export function ImportNotification() {
  return (
    <div className="pointer-events-none fixed right-3 top-3 z-50 grid gap-2">
      <ImportCard />
      <ExportCard />
    </div>
  );
}
