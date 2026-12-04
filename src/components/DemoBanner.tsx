import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PopoverClose } from "@radix-ui/react-popover";
import { Compass, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useLang } from "@/contexts/LanguageContext";
import { preserveSurfaceExitFrame } from "@/lib/surface-motion";

export function DemoBanner() {
  const { isDemo, exitDemo, designPreviewState } = useDemoMode();
  return isDemo && !designPreviewState ? <GuestNotice onExit={exitDemo} /> : null;
}

function GuestNotice({ onExit }: { onExit: () => void }) {
  const navigate = useNavigate();
  const { t } = useLang();
  const title = t("游客体验模式", "Guest Tour Mode");
  const trigger = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  function handleOpenChange(next: boolean) {
    if (!next) preserveSurfaceExitFrame(content.current);
    setOpen(next);
  }

  return (
    <Popover modal open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button ref={trigger} type="button" size="sm" variant="ghost" className="min-h-11 shrink-0 gap-1 px-2 text-xs" aria-label={title}>
          <Compass className="text-cat-blue" aria-hidden="true" />
          {t("体验中", "Guest")}
        </Button>
      </PopoverTrigger>
      <PopoverContent ref={content} aria-label={title} data-restore-dialog-focus align="end" collisionPadding={12}
        onCloseAutoFocus={event => {
          if (!trigger.current?.isConnected) return;
          event.preventDefault();
          trigger.current.focus({ preventScroll: true });
        }}
        className="w-[340px] max-w-[calc(100vw-24px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto overscroll-contain">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{title}</p>
            <p className="mt-1 break-words text-sm text-muted-foreground">
              {t("可自由试用日程、待办、记账与 AI；演示数据不会永久保存。", "Try schedule, tasks, finance & AI freely — demo data is temporary.")}
            </p>
          </div>
          <PopoverClose asChild>
            <Button type="button" size="icon" variant="ghost" className="h-11 w-11 shrink-0" aria-label={t("收起体验提示", "Close guest tour notice")}>
              <X aria-hidden="true" />
            </Button>
          </PopoverClose>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-cat-blue" aria-hidden="true" />
            {t("注册后云端多端同步", "Cloud sync with an account")}
          </p>
          <Button type="button" size="sm" className="min-h-11 shrink-0" onClick={() => {
            onExit();
            navigate("/auth", { replace: true });
          }}>{t("立即注册", "Sign up")}</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
