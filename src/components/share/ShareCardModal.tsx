import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { useLang } from "@/contexts/LanguageContext";
import { ShareCardStudio } from "./ShareCardStudio";
import { waitForShareFonts } from "./shareExport";
import {
  matchSourceToTargets,
  sanitizeMorphClone,
  type LiveSourceCandidate,
} from "./shareGather";
import { SHARE_MODULES, type ShareModuleId } from "./shareModels";

interface ShareCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moduleId: ShareModuleId;
  liveSources?: LiveSourceCandidate[];
  gatherKey?: number;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}

interface SavedVisibility {
  el: HTMLElement;
  prevVisibility: string;
}

interface ShareMorphOrchestratorProps {
  open: boolean;
  liveSources: LiveSourceCandidate[];
  gatherKey: number;
  reduced: boolean;
  hiddenSourcesRef: React.MutableRefObject<SavedVisibility[]>;
}

/**
 * Mounted as a child inside DialogPrimitive.Content so its useLayoutEffect runs
 * synchronously AFTER DialogPrimitive.Portal & .vlife-share-frame commit to the DOM
 * and strictly BEFORE the browser's first paint (0ms flash, exact 1.0x target coords).
 */
function ShareMorphOrchestrator({
  open,
  liveSources,
  gatherKey,
  reduced,
  hiddenSourcesRef,
}: ShareMorphOrchestratorProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!open || reduced || gatherKey === 0) return;
    if (typeof document === "undefined" || typeof HTMLElement.prototype.animate !== "function") return;

    const dialogEl = anchorRef.current?.closest<HTMLElement>("[data-share-picker-bounds]");
    if (!dialogEl) return;

    let cancelled = false;
    const activeAnims: Animation[] = [];
    const hiddenTargets: SavedVisibility[] = [];
    let morphHost: HTMLDivElement | null = null;

    const cleanupMorph = () => {
      activeAnims.forEach((a) => a.cancel());
      hiddenTargets.forEach(({ el, prevVisibility }) => {
        if (el.isConnected) el.style.visibility = prevVisibility;
      });
      hiddenTargets.length = 0;
      if (morphHost && morphHost.parentNode) {
        morphHost.parentNode.removeChild(morphHost);
      }
      morphHost = null;
    };

    // Step 1: Measure exact final 1.0x target rects BEFORE starting the dialog rise animation
    const cardFrame = dialogEl.querySelector<HTMLElement>(".vlife-share-frame");
    const pairs = cardFrame && liveSources.length > 0 ? matchSourceToTargets(liveSources, cardFrame, 6) : [];

    // Step 2: Animate modal base rising & pushing forward from center (strictly at z-62, under z-80 flying elements)
    const dialogAnim = dialogEl.animate(
      [
        {
          opacity: 0,
          transform: "translate3d(0, 26px, 0) scale(0.92)",
        },
        {
          offset: 0.45,
          opacity: 1,
        },
        {
          opacity: 1,
          transform: "translate3d(0, 0, 0) scale(1)",
        },
      ],
      {
        duration: 430,
        delay: 25,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "both",
      },
    );
    activeAnims.push(dialogAnim);
    dialogAnim.finished
      .then(() => {
        if (!cancelled) dialogAnim.cancel();
      })
      .catch(() => {
        // Cancelled cleanly
      });

    if (pairs.length > 0) {
      // Step 3: Mount top-most morph host (z-80 > modal z-62 > blur scrim z-60)
      morphHost = document.createElement("div");
      morphHost.setAttribute("aria-hidden", "true");
      morphHost.dataset.shareMorphHost = "true";
      Object.assign(morphHost.style, {
        position: "fixed",
        inset: "0",
        zIndex: "80",
        pointerEvents: "none",
        overflow: "hidden",
      });
      document.body.appendChild(morphHost);

      let remaining = pairs.length;
      const finishPair = () => {
        remaining -= 1;
        if (remaining <= 0 && morphHost && morphHost.parentNode) {
          morphHost.parentNode.removeChild(morphHost);
          morphHost = null;
        }
      };

      for (let i = 0; i < pairs.length; i++) {
        const pair = pairs[i];
        const { sourceEl, targetEl, sourceRect, targetRect, sourceRadius, targetRadius, sourceBg, targetBg } = pair;
        const delayMs = i * 22;
        const liftRadius = Math.max(sourceRadius, targetRadius, 14);

        hiddenSourcesRef.current.push({
          el: sourceEl,
          prevVisibility: sourceEl.style.visibility,
        });
        sourceEl.style.visibility = "hidden";

        const savedTarget: SavedVisibility = {
          el: targetEl,
          prevVisibility: targetEl.style.visibility,
        };
        hiddenTargets.push(savedTarget);
        targetEl.style.visibility = "hidden";

        const shell = document.createElement("div");
        shell.dataset.shareMorphPair = pair.id;
        Object.assign(shell.style, {
          position: "fixed",
          left: "0px",
          top: "0px",
          width: `${sourceRect.width}px`,
          height: `${sourceRect.height}px`,
          borderRadius: `${sourceRadius}px`,
          backgroundColor: sourceBg,
          overflow: "hidden",
          boxSizing: "border-box",
          pointerEvents: "none",
          willChange: "transform, width, height, border-radius",
          transform: `translate3d(${sourceRect.left}px, ${sourceRect.top}px, 0)`,
        });

        const sourceLayer = document.createElement("div");
        Object.assign(sourceLayer.style, {
          position: "absolute",
          top: "0",
          left: "0",
          width: `${sourceRect.width}px`,
          height: `${sourceRect.height}px`,
          transformOrigin: "top left",
          pointerEvents: "none",
          willChange: "opacity",
        });
        sourceLayer.appendChild(sanitizeMorphClone(sourceEl, sourceRect.width, sourceRect.height));

        const targetScope = document.createElement("div");
        targetScope.className = "vlife-share-frame";
        if (targetEl.closest("[data-share-fonts=fallback]")) targetScope.dataset.shareFonts = "fallback";
        Object.assign(targetScope.style, {
          position: "absolute",
          inset: "0",
          width: "100%",
          height: "100%",
          padding: "0",
          borderRadius: "0",
          background: "transparent",
          opacity: "0",
          pointerEvents: "none",
          willChange: "opacity",
        });
        const targetClone = sanitizeMorphClone(targetEl, targetRect.width, targetRect.height);
        Object.assign(targetClone.style, {
          width: "100%",
          height: "100%",
          minWidth: "0",
          minHeight: "0",
          maxWidth: "none",
          maxHeight: "none",
        });
        targetScope.appendChild(targetClone);

        shell.appendChild(sourceLayer);
        shell.appendChild(targetScope);
        morphHost.appendChild(shell);

        const timing: KeyframeAnimationOptions = {
          duration: 500,
          delay: delayMs,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        };

        // Two-stage motion:
        // 0% -> 18%: round corners in place + gentle lift before travelling
        // 18% -> 100%: glide smoothly onto the settled 1.0x Share Card slot
        const shellAnim = shell.animate(
          [
            {
              transform: `translate3d(${sourceRect.left}px, ${sourceRect.top}px, 0)`,
              width: `${sourceRect.width}px`,
              height: `${sourceRect.height}px`,
              borderRadius: `${sourceRadius}px`,
              backgroundColor: sourceBg,
              boxShadow: "0 2px 8px rgba(15, 23, 42, 0.06)",
            },
            {
              offset: 0.18,
              transform: `translate3d(${sourceRect.left}px, ${(sourceRect.top - 4).toFixed(1)}px, 0)`,
              width: `${sourceRect.width}px`,
              height: `${sourceRect.height}px`,
              borderRadius: `${liftRadius}px`,
              backgroundColor: sourceBg,
              boxShadow: "0 14px 28px rgba(15, 23, 42, 0.13)",
            },
            {
              offset: 0.56,
              borderRadius: `${Math.max(targetRadius, 12)}px`,
              boxShadow: "0 20px 40px rgba(15, 23, 42, 0.15)",
            },
            {
              transform: `translate3d(${targetRect.left}px, ${targetRect.top}px, 0)`,
              width: `${targetRect.width}px`,
              height: `${targetRect.height}px`,
              borderRadius: `${targetRadius}px`,
              backgroundColor: targetBg,
              boxShadow: "0 0 0 rgba(15, 23, 42, 0)",
            },
          ],
          timing,
        );

        const srcAnim = sourceLayer.animate(
          [
            { opacity: 1 },
            { offset: 0.22, opacity: 1 },
            { offset: 0.66, opacity: 0 },
            { opacity: 0 },
          ],
          timing,
        );

        const tgtAnim = targetScope.animate(
          [
            { opacity: 0 },
            { offset: 0.26, opacity: 0 },
            { offset: 0.88, opacity: 1 },
            { opacity: 1 },
          ],
          timing,
        );

        activeAnims.push(shellAnim, srcAnim, tgtAnim);

        shellAnim.finished
          .then(() => {
            if (cancelled) return;
            window.requestAnimationFrame(() => {
              if (cancelled) return;
              if (targetEl.isConnected) {
                targetEl.style.visibility = savedTarget.prevVisibility;
              }
              if (shell.parentNode) shell.parentNode.removeChild(shell);
              finishPair();
            });
          })
          .catch(() => {
            // Cancelled cleanly
          });
      }
    }

    return () => {
      cancelled = true;
      cleanupMorph();
    };
  }, [open, reduced, gatherKey, liveSources, hiddenSourcesRef]);

  return <span ref={anchorRef} aria-hidden="true" className="hidden" />;
}

/**
 * In-module Share Card dialog with synchronized 2-stage choreography:
 * 1. Measures final 1.0x target coordinates synchronously before first paint.
 * 2. Modal base (z-62) rises & pushes forward from center (y: +26px, scale: 0.92 -> 1.0)
 *    above the frosted backdrop (z-60), strictly underneath the morph host (z-80).
 * 3. Detached real page elements (z-80) first round their corners in place (0..18%),
 *    then glide into their exact settled 1.0x slots on the card and hand off atomically
 *    in a single animation frame with zero flicker.
 */
export function ShareCardModal({
  open,
  onOpenChange,
  moduleId,
  liveSources = [],
  gatherKey = 0,
  triggerRef,
}: ShareCardModalProps) {
  const { t, lang } = useLang();
  const zh = lang === "zh";
  const reduced = useReducedMotion();
  const contentRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const hiddenSourcesRef = useRef<SavedVisibility[]>([]);
  const dismissArmedRef = useRef<(() => boolean) | null>(null);
  const [preferredCardWidth, setPreferredCardWidth] = useState(516);

  const meta = SHARE_MODULES.find((m) => m.id === moduleId);
  const moduleTitle = meta ? (zh ? meta.labelZh : meta.labelEn) : t("分享卡片", "Share Card");

  const restoreHiddenSources = () => {
    const list = hiddenSourcesRef.current;
    if (list.length === 0) return;
    hiddenSourcesRef.current = [];
    for (const item of list) {
      if (item.el.isConnected) {
        item.el.style.visibility = item.prevVisibility;
      }
    }
  };

  useEffect(() => {
    if (!open) {
      restoreHiddenSources();
    }
  }, [open, moduleId]);

  const modalMaxWidth =
    preferredCardWidth > 560
      ? Math.min(1300, preferredCardWidth + 380)
      : 940;

  useEffect(() => () => restoreHiddenSources(), []);

  useLayoutEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      const content = contentRef.current;
      if (content?.dataset.state === "open" && !content.contains(content.ownerDocument.activeElement)) {
        closeRef.current?.focus({ preventScroll: true });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [open, gatherKey]);

  function handleOpenChange(next: boolean) {
    const content = contentRef.current;
    if (!next && content && !reduced) {
      const current = getComputedStyle(content);
      content.style.setProperty("--share-exit-opacity", current.opacity);
      content.style.setProperty("--share-exit-transform", current.transform);
    }
    onOpenChange(next);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="vlife-share-overlay fixed inset-0 z-[60] bg-black/40 backdrop-blur-[5px]" />
        <DialogPrimitive.Content
          ref={contentRef}
          data-restore-dialog-focus
          data-share-picker-bounds=""
          style={{ maxWidth: `min(95vw, ${modalMaxWidth}px)` }}
          className="vlife-share-dialog fixed inset-0 z-[62] m-auto flex h-fit max-h-[92dvh] flex-col overflow-hidden rounded-[20px] border border-border bg-background shadow-2xl outline-none"
          inert={!open}
          onCloseAutoFocus={event => {
            if (!triggerRef?.current?.isConnected) return;
            event.preventDefault();
            if (!open) triggerRef.current.focus({ preventScroll: true });
          }}
          onPointerDownOutside={event => {
            const target = event.detail.originalEvent.target;
            if (target instanceof Node && triggerRef?.current?.contains(target)) event.preventDefault();
          }}
          onEscapeKeyDown={event => {
            const picker = event.target instanceof Element
              ? event.target.closest<HTMLElement>("[data-share-date-picker] [data-open=true]")
              : null;
            if (picker) {
              event.preventDefault();
              // The picker first restores focus on its bubble path. Recover if the browser drops that focus while inert is clearing.
              window.setTimeout(() => {
                if (contentRef.current?.dataset.state !== "open" || !picker.isConnected || picker.hasAttribute("data-open")) return;
                const active = picker.ownerDocument.activeElement;
                if (active === picker.ownerDocument.body) {
                  picker.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.focus({ preventScroll: true });
                }
              }, 280);
              return;
            }
            if (dismissArmedRef.current?.()) event.preventDefault();
          }}
          onKeyDown={event => {
            // A newly mounted toast can temporarily own Radix's document-level Escape listener.
            if (event.key !== "Escape" || event.defaultPrevented || !open) return;
            event.preventDefault();
            if (!dismissArmedRef.current?.()) handleOpenChange(false);
          }}
        >
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-3">
            <div className="min-w-0">
              <DialogPrimitive.Title className="heading-font text-base font-semibold text-foreground">
                {zh ? `${moduleTitle} · 生成分享卡片` : `${moduleTitle} · Share Card`}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-xs text-muted-foreground">
                {t("可自由裁剪条目并导出高清长图", "Prune items cleanly before saving high-DPI PNG")}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close asChild>
              <button
                ref={closeRef}
                type="button"
                aria-label={t("关闭", "Close")}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" />
              </button>
            </DialogPrimitive.Close>
          </div>
          <SharePreviewStage
            key={gatherKey}
            open={open}
            moduleId={moduleId}
            statusLabel={t("正在准备分享预览", "Preparing share preview")}
            onPreferredCardWidthChange={setPreferredCardWidth}
            dismissArmedRef={dismissArmedRef}
            liveSources={liveSources}
            gatherKey={gatherKey}
            reduced={Boolean(reduced)}
            hiddenSourcesRef={hiddenSourcesRef}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function SharePreviewStage({
  moduleId, statusLabel, onPreferredCardWidthChange, dismissArmedRef, ...motionProps
}: ShareMorphOrchestratorProps & {
  moduleId: ShareModuleId;
  statusLabel: string;
  onPreferredCardWidthChange: (width: number) => void;
  dismissArmedRef: React.MutableRefObject<(() => boolean) | null>;
}) {
  const preview = useRef<HTMLDivElement>(null);
  const [fonts, setFonts] = useState<"pending" | "ready" | "fallback">("pending");

  useLayoutEffect(() => {
    let current = true;
    const sample = preview.current?.querySelector(".vlife-share-frame")?.textContent ?? "";
    void waitForShareFonts(sample).then(loaded => {
      if (current) setFonts(loaded ? "ready" : "fallback");
    });
    return () => { current = false; };
  }, []);

  const preparing = fonts === "pending";
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 [scrollbar-gutter:stable]">
      <div ref={preview} data-share-fonts={fonts} inert={preparing} className={preparing ? "invisible" : undefined}>
        <ShareCardStudio
          initialModule={moduleId}
          compact
          onPreferredCardWidthChange={onPreferredCardWidthChange}
          dismissArmedRef={dismissArmedRef}
        />
      </div>
      {preparing
        ? <p role="status" className="absolute inset-x-0 top-8 text-center text-sm text-muted-foreground">{statusLabel}</p>
        : <ShareMorphOrchestrator {...motionProps} />}
    </div>
  );
}
