import { useToast } from "@/hooks/use-toast";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLang } from "@/contexts/LanguageContext";
import { getErrorMessage } from "@/lib/errorMessage";

export function RecordDeleteButton({ label, className, children, onDelete }: {
  label: string;
  className: string;
  children: ReactNode;
  onDelete: () => Promise<unknown>;
}) {
  const { t } = useLang();
  const { toast } = useToast();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const showSpinner = useDelayedBusy(busy);
  const [failure, setFailure] = useState("");
  const remove = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setFailure("");
    try {
      await onDelete();
      toast({ title: t("已删除", "Deleted"), duration: 3000 });
    } catch (error) {
      setFailure(getErrorMessage(error));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  return <>
    {failure && <span role="alert" className="text-xs text-destructive">{t("删除失败", "Delete failed")} · {failure}</span>}
    <Button type="button" variant="ghost" size={failure ? "sm" : "icon"}
      className={failure ? "h-8 text-destructive" : className}
      aria-label={failure ? t("重试", "Retry") : label} aria-busy={busy} aria-disabled={busy}
      onClick={remove}>
      {showSpinner && !failure ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : failure ? t("重试", "Retry") : children}
    </Button>
  </>;
}
