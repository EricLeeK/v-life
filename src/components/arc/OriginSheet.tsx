import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCallback, useState } from "react";
import { X } from "lucide-react";
import type { BottomSheetProps } from "@/vendor/uiarc/registry/components/bottom-sheet/bottom-sheet";
import styles from "@/vendor/uiarc/registry/components/bottom-sheet/bottom-sheet.module.css";
import { useOriginSurface } from "@/lib/continuity";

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
}: BottomSheetProps) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;

  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );

  const setDialogRef = useOriginSurface<HTMLDivElement>(null, { kind: "panel", radius: 20, zIndex: 61 });

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={`${styles.backdrop} continuity-scrim animate-fade-in`} />
        <div className={styles.positioner}>
          <DialogPrimitive.Content
            ref={setDialogRef}
            className={[styles.dialog, className].filter(Boolean).join(" ")}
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
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export default BottomSheet;
