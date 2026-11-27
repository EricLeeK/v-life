import type { ReactNode } from "react";
import { useLang } from "@/contexts/LanguageContext";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { Button } from "@/components/ui/button";

export type DashboardSource = { data?: unknown; error?: unknown; isLoading?: boolean; refetch?: () => unknown };

export function DashboardQuerySlot({ sources, label, children, className, hasPartialContent = false, hideLabel = false }: {
  sources: DashboardSource[]; label: string; children: ReactNode; className: string; hasPartialContent?: boolean; hideLabel?: boolean;
}) {
  const { t } = useLang();
  const missing = sources.some(query => query.data === undefined && query.isLoading);
  const failed = sources.filter(query => query.error);
  const showWait = useDelayedBusy(missing, 300, 0);
  const retry = failed.length > 0 && <span role="alert" className="flex items-center gap-1 text-xs text-muted-foreground">{t("读取失败", "Could not load")} <Button size="sm" variant="ghost" onClick={() => failed.forEach(query => void query.refetch?.())}>
    {t("重试", "Retry")}
  </Button></span>;
  if (!hasPartialContent && (missing || failed.some(query => query.data === undefined))) return (
    <div className={className} aria-busy={missing}>
      {!hideLabel && <span className="text-sm font-medium">{label}</span>}
      {retry || (showWait && <div aria-hidden="true" className={`${hideLabel ? "mx-auto w-28" : "mt-3 w-16"} h-4 rounded bg-muted animate-pulse`} />)}
    </div>
  );
  return retry ? <div>{children}{retry}</div> : <>{children}</>;
}
