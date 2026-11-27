import { Heading, Paragraph } from "@/components/ui/typography";
import { motion, useReducedMotion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { HairlineFigure, type HairlineName } from "@/components/concepts/HairlineFigure";
import { cn } from "@/lib/utils";
import { motionTokens } from "@/lib/motion-tokens";

export type EmptyStateSize = "page" | "card" | "row" | "menu";

interface EmptyStateProps {
  icon?: LucideIcon;
  figure?: HairlineName;
  compact?: boolean;
  surface?: "page" | "card";
  size?: EmptyStateSize;
  headingLevel?: "h1" | "h2" | "h3";
  picture?: ReactNode;
  title: string;
  hint?: string;
  /** Optional primary action, e.g. the create button for this list. */
  action?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
}

/** One quiet pattern for empty lists and filtered-to-zero moments across the app. */
export function EmptyState({ icon: Icon, figure, compact, surface, size, headingLevel, picture, title, hint, action, secondaryAction, className }: EmptyStateProps) {
  const reduced = useReducedMotion();
  if (size) {
    const page = size === "page";
    const card = size === "card";
    const menu = size === "menu";
    return (
      <motion.div
        data-empty-state={size}
        className={cn(
          page ? "flex h-full flex-col items-center justify-center gap-3 px-5 pb-[min(18vh,9rem)] text-center"
            : menu ? "flex min-h-10 items-center px-3"
            : "flex min-h-9 items-center gap-2",
          card && "min-h-12 gap-3",
          className,
        )}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
        transition={motionTokens.transition.enter}
      >
        {(page || card) && (picture || Icon) && (
          <div aria-hidden="true" className={cn("shrink-0 text-muted-foreground", card && "grid size-10 place-items-center rounded-md bg-muted")}>
            {picture ?? (Icon && <Icon size={page ? 48 : 22} color="currentColor" />)}
          </div>
        )}
        {page
          ? <Heading as={headingLevel} className="heading-font text-lg font-semibold">{title}</Heading>
          : <p title={menu ? title : undefined} className={cn("min-w-0 flex-1 text-sm", menu && "truncate", !card && "text-muted-foreground", card && "font-medium [overflow-wrap:anywhere]")}>{title}</p>}
        {page && hint && <Paragraph className="max-w-sm text-sm text-muted-foreground">{hint}</Paragraph>}
        {!menu && (action || (page && secondaryAction)) && (
          <div className={page ? "mt-1 flex flex-wrap justify-center gap-2" : "shrink-0"}>
            {action}
            {page && secondaryAction}
          </div>
        )}
      </motion.div>
    );
  }
  if (figure) return <div className={cn("concept-empty concept-entry", compact && "concept-empty-compact", className)}>
    <HairlineFigure name={figure} surface={surface} className="concept-empty-art" />
    <div className="concept-empty-copy">
      <Paragraph className="concept-empty-title heading-font">{title}</Paragraph>
      {hint && <Paragraph className="concept-empty-hint">{hint}</Paragraph>}
      {action && <div className="concept-empty-action">{action}</div>}
    </div>
  </div>;
  return (
    <div className={`flex flex-col items-center justify-center gap-2 px-6 py-10 text-center ${className ?? ""}`}>
      {Icon && <div className="grid h-10 w-10 place-items-center rounded-md border border-[var(--line)] bg-card text-muted-foreground">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>}
      <Paragraph className="text-sm font-medium text-foreground">{title}</Paragraph>
      {hint && <Paragraph className="max-w-xs text-xs leading-relaxed text-muted-foreground">{hint}</Paragraph>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
