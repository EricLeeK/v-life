import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { X } from "lucide-react";
import type { BottomSheetProps } from "@/vendor/uiarc/registry/components/bottom-sheet/bottom-sheet";
import styles from "@/vendor/uiarc/registry/components/bottom-sheet/bottom-sheet.module.css";
import { peekRecentOrigin, useOriginSurface } from "@/lib/continuity";

/**
 * Locks the sheet's centered top offset right after open so dynamic content
 * (e.g. toggling routine/habit fields) expands downward without jumping under the cursor.
 */
function SheetPositioner({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const pos = ref.current;
    if (!open || !pos) return;
    const dlg = pos.firstElementChild as HTMLElement | null;
    if (!dlg) return;

    const lockCenteredTop = () => {
      pos.style.alignItems = "";
      pos.style.paddingTop = "";
      dlg.style.maxHeight = "";
      const top = Math.max(16, Math.round(dlg.offsetTop));
      pos.style.alignItems = "flex-start";
      pos.style.paddingTop = `${top}px`;
      dlg.style.maxHeight = `min(85dvh, 46rem, calc(100dvh - ${top + 16}px))`;
    };

    lockCenteredTop();
    window.addEventListener("resize", lockCenteredTop);
    return () => window.removeEventListener("resize", lockCenteredTop);
  }, [open]);

  return (
    <div ref={ref} className={styles.positioner}>
      {children}
    </div>
  );
}

/**
 * Continuity-aware drop-in replacement for UIArc's BottomSheet dialog.
 * Preserves identical resting geometry, tokens, and ARIA semantics while
 * morphing out of (and shrinking back into) the trigger control that opened it.
 */
export function BottomSheet({
  trigger,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  title,
  description,
  closeLabel = "Close",
  className,
  footer,
  children,
  returnFocusRef,
}: BottomSheetProps & { returnFocusRef?: RefObject<HTMLElement> }) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;

  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );

  const opener = useRef<HTMLElement | null>(null);
  const openRef = useRef(open);
  useLayoutEffect(() => { openRef.current = open; }, [open]);

  const rememberOpener = useCallback((node: HTMLDivElement | null) => {
    if (!node || trigger) return;
    const doc = node.ownerDocument;
    const active = doc.activeElement;
    opener.current = returnFocusRef?.current
      ?? (active instanceof HTMLElement && active !== doc.body && !node.contains(active) ? active : null)
      ?? peekRecentOrigin()?.resolveElement()
      ?? null;
  }, [trigger, returnFocusRef]);
  const setDialogRef = useOriginSurface<HTMLDivElement>(rememberOpener, { kind: "panel", radius: 20, zIndex: 61 });

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={`${styles.backdrop} continuity-scrim animate-fade-in`} />
        <SheetPositioner open={open}>
          <DialogPrimitive.Content
            ref={setDialogRef}
            data-restore-dialog-focus
            className={[styles.dialog, className].filter(Boolean).join(" ")}
            onCloseAutoFocus={event => {
              if (trigger) return;
              event.preventDefault();
              if (openRef.current) return;
              const target = opener.current;
              opener.current = null;
              if (target?.isConnected) target.focus({ preventScroll: true });
            }}
          >
            <div className={styles.header}>
              <div className={styles.heading}>
                <DialogPrimitive.Title className={styles.title}>{title}</DialogPrimitive.Title>
                {description ? (
                  <DialogPrimitive.Description className={styles.description}>
                    {description}
                  </DialogPrimitive.Description>
                ) : (
                  <DialogPrimitive.Description className={styles.srOnly}>
                    {title}
                  </DialogPrimitive.Description>
                )}
              </div>
              <DialogPrimitive.Close asChild>
                <button type="button" className={styles.close} aria-label={closeLabel}>
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </DialogPrimitive.Close>
            </div>
            <div className={styles.body}>{children}</div>
            {footer ? <div className={styles.footer}>{footer}</div> : null}
          </DialogPrimitive.Content>
        </SheetPositioner>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export default BottomSheet;
