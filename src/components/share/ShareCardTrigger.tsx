import { lazy, Suspense, useRef, useState } from "react";
import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLang } from "@/contexts/LanguageContext";
import { recordOriginElement } from "@/lib/continuity";
import { cn } from "@/lib/utils";
import { captureLivePageSources, type LiveSourceCandidate } from "./shareGather";
import { ensureShareFontsLoaded } from "./shareExport";
import type { ShareModuleId } from "./shareModels";

const loadShareModal = () => import("./ShareCardModal");
const LazyShareCardModal = lazy(() => loadShareModal().then((m) => ({ default: m.ShareCardModal })));

interface ShareCardTriggerProps {
  module: ShareModuleId;
  className?: string;
}

/**
 * Icon-only share trigger placed directly beside a module's page title.
 * Captures live DOM elements from <main> on click so they physically detach and
 * cross-morph into their corresponding slots inside the Share Card modal.
 */
export function ShareCardTrigger({ module, className }: ShareCardTriggerProps) {
  const { t } = useLang();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [hasOpened, setHasOpened] = useState(false);
  const [open, setOpen] = useState(false);
  const [gatherKey, setGatherKey] = useState(0);
  const [liveSources, setLiveSources] = useState<LiveSourceCandidate[]>([]);

  const preload = () => {
    void loadShareModal();
    void ensureShareFontsLoaded();
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    recordOriginElement(event.currentTarget, event.detail === 0 ? "keyboard" : "pointer");
    const sampled = captureLivePageSources(event.currentTarget);
    setLiveSources(sampled);
    setGatherKey((k) => k + 1);
    setHasOpened(true);
    setOpen(true);
  };

  const label = t("生成分享卡片", "Share card");

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon"
        onMouseEnter={preload}
        onFocus={preload}
        onClick={handleClick}
        className={cn(
          "h-8 w-8 shrink-0 rounded-full text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground",
          className,
        )}
        aria-label={label}
        title={label}
      >
        <Share2 className="h-4 w-4" aria-hidden="true" />
      </Button>
      {hasOpened && (
        <Suspense fallback={null}>
          <LazyShareCardModal
            open={open}
            onOpenChange={setOpen}
            moduleId={module}
            liveSources={liveSources}
            gatherKey={gatherKey}
            triggerRef={triggerRef}
          />
        </Suspense>
      )}
    </>
  );
}
