import { Paragraph } from "@/components/ui/typography";
import type { ReactNode } from "react";
import { useLang } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";

/** Empty artwork is only shown after the owning query has resolved successfully. */
export function CollectionFeedback({ loading, error, errorTitle, retry, skeleton, children }: {
  loading?: boolean;
  error?: unknown;
  errorTitle?: string;
  retry?: () => unknown;
  skeleton?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useLang();
  if (loading) return <div role="status" aria-busy="true" aria-label={t("正在加载内容", "Loading content")} className="w-full py-2">
    {skeleton ?? (
      <div className="space-y-2.5 animate-pulse" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex items-center justify-between gap-4 rounded-lg border border-border/50 bg-card px-4 py-3.5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="h-4 w-4 shrink-0 rounded bg-muted" />
              <div className="h-3.5 rounded bg-muted" style={{ width: `${55 - (index % 3) * 12}%` }} />
            </div>
            <div className="h-3 w-14 shrink-0 rounded bg-muted/70" />
          </div>
        ))}
      </div>
    )}
  </div>;
  if (error) return <div role="alert" className="concept-feedback">
    <Paragraph>{errorTitle ?? t("暂时无法读取记录", "Records could not be loaded")}</Paragraph>
    <Paragraph className="text-sm text-muted-foreground">{t("请重试，已有记录仍会保留。", "Please retry. Your saved records are kept.")}</Paragraph>
    {retry && <Button variant="outline" onClick={() => { void retry(); }}>{t("重新加载", "Try again")}</Button>}
  </div>;
  return <>{children}</>;
}
