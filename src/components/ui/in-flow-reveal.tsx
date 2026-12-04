import type { ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { curve, durationMs } from "@/lib/motion-tokens";

function FlowContent({ children, className }: { children: ReactNode; className?: string }) {
  const present = useIsPresent();
  return (
    <motion.div
      className={className}
      inert={!present}
      aria-hidden={!present}
      initial={{ height: 0, opacity: 0, overflow: "clip" }}
      animate={{
        height: "auto", opacity: 1,
        transition: { duration: durationMs.disclosureIn / 1000, ease: curve.out },
        transitionEnd: { overflow: "visible" },
      }}
      exit={{
        height: 0, opacity: 0, overflow: "clip",
        transition: { duration: durationMs.disclosureOut / 1000, ease: curve.inOut },
      }}
    >
      {children}
    </motion.div>
  );
}

export function InFlowReveal({ open, className, children }: { open: boolean; className?: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  if (reduced) return open ? <div className={className}>{children}</div> : null;
  return <AnimatePresence initial={false}>{open && <FlowContent className={className}>{children}</FlowContent>}</AnimatePresence>;
}
