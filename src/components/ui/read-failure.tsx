import { forwardRef } from "react";
import { motion, useIsPresent } from "motion/react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, type EmptyStateSize } from "@/components/ui/empty-state";
import { useLang } from "@/contexts/LanguageContext";

type ReadFailureProps = {
  size: Exclude<EmptyStateSize, "menu">;
  title: string;
  hint?: string;
  retry: () => unknown;
  retrying?: boolean;
  offline?: boolean;
  className?: string;
};

export const ReadFailure = forwardRef<HTMLDivElement, ReadFailureProps>(function ReadFailure(
  { size, title, hint, retry, retrying, offline, className }, ref,
) {
  const { t } = useLang();
  const present = useIsPresent();
  return (
    <motion.div
      ref={ref}
      role="alert"
      className={className}
      aria-hidden={present ? undefined : true}
      inert={!present}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
    >
      <EmptyState
        size={size}
        icon={AlertTriangle}
        title={offline ? t(`当前离线 · ${title}`, `Offline · ${title}`) : title}
        hint={offline ? t("联网后可以重新读取。", "Reconnect to load this content.") : hint}
        action={
          <Button
            type="button"
            size={size === "page" ? "default" : "sm"}
            variant={size === "page" ? "secondary" : "ghost"}
            aria-busy={Boolean(retrying)}
            aria-disabled={Boolean(retrying)}
            onClick={() => { if (!retrying) void retry(); }}
          >
            <RefreshCw aria-hidden="true" className={retrying ? "animate-spin motion-reduce:animate-none" : undefined} />
            {t("重试", "Retry")}
          </Button>
        }
      />
    </motion.div>
  );
});
