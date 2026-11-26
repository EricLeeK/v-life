"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { motionTokens } from "@/lib/motion-tokens";
import styles from "./bottom-sheet.module.css";

export interface BottomSheetProps {
  /** The control that opens the dialog, usually a button. Focus returns to it when it closes. */
  trigger?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  /** Retained for API compatibility with callers. */
  detents?: number[];
  initialDetent?: number;
  onDetentChange?: (index: number) => void;
  closeLabel?: string;
  className?: string;
  /** Action bar pinned under the scrolling content, so confirm controls never float over the list. */
  footer?: ReactNode;
  children: ReactNode;
}

const pop = { duration: 0.2, ease: [...motionTokens.ease.enter] } as const;
const fade = { duration: 0.16, ease: "linear" } as const;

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
  const reduced = useReducedMotion() ?? false;

  const setOpen = useCallback((next: boolean) => {
    if (openProp === undefined) setUncontrolled(next);
    onOpenChange?.(next);
  }, [openProp, onOpenChange]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Portal key="dialog" forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className={styles.backdrop}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={reduced ? { duration: 0 } : fade}
              />
            </DialogPrimitive.Overlay>
            <div className={styles.positioner}>
              <DialogPrimitive.Content
                asChild
                forceMount
                aria-describedby={description ? undefined : undefined}
              >
                <motion.div
                  className={[styles.dialog, className].filter(Boolean).join(" ")}
                  initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
                  transition={reduced ? { duration: 0 } : pop}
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
                </motion.div>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}

export default BottomSheet;
