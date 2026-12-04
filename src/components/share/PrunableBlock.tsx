import type { CSSProperties, ReactNode } from "react";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { motionTokens } from "@/lib/motion-tokens";

export interface ArmedPruneTarget {
  id: string;
  label: string;
}

export function PrunableArmedOverlay({
  tone = "light",
}: {
  tone?: "light" | "dark";
}) {
  return (
    <div
      className={`vlife-share-armed-overlay ${tone === "dark" ? "tone-dark" : ""}`}
      data-share-exclude="true"
      aria-hidden="true"
    >
      <svg
        className="vlife-share-armed-x"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <line
          x1="0"
          y1="0"
          x2="100"
          y2="100"
          className="vlife-share-armed-x-halo"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1="100"
          y1="0"
          x2="0"
          y2="100"
          className="vlife-share-armed-x-halo"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1="0"
          y1="0"
          x2="100"
          y2="100"
          className="vlife-share-armed-x-line"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1="100"
          y1="0"
          x2="0"
          y2="100"
          className="vlife-share-armed-x-line"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

export interface PrunableBlockProps {
  id: string;
  label: string;
  pruned: boolean;
  interactive?: boolean;
  armedId?: string | null;
  onPruneAction?: (id: string, label: string) => void;
  armedTone?: "light" | "dark";
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  shareMatch?: string;
  zh?: boolean;
}

export function PrunableBlock({
  id,
  label,
  pruned,
  interactive,
  armedId,
  onPruneAction,
  armedTone = "light",
  children,
  className = "",
  style,
  shareMatch,
  zh = true,
}: PrunableBlockProps) {
  const reduced = useReducedMotion();
  const isPresent = useIsPresent();
  if (pruned) return null;

  const isArmed = Boolean(interactive && armedId === id);
  const titleText = !interactive
    ? undefined
    : isArmed
      ? zh
        ? `${label}（再次点击确认删除）`
        : `${label} (Click again to delete)`
      : zh
        ? `${label}（点击标红，再点删除）`
        : `${label} (Click to mark, click again to delete)`;

  return (
    <motion.div
      layout={reduced ? false : "position"}
      initial={false}
      exit={reduced ? undefined : { opacity: 0, scale: 0.96, transition: motionTokens.transition.exit }}
      transition={reduced ? { duration: 0 } : motionTokens.transition.reflow}
      className={`vlife-share-prunable ${isArmed ? "is-armed" : ""} ${className}`}
      style={style}
      data-share-exclude={!isPresent ? "true" : undefined}
      data-share-match={shareMatch || undefined}
      data-prune-id={interactive ? id : undefined}
      data-prune-armed={isArmed ? "true" : undefined}
      onClick={(e) => {
        if (!interactive || !onPruneAction) return;
        e.stopPropagation();
        onPruneAction(id, label);
      }}
      title={titleText}
    >
      {children}
      {isArmed && <PrunableArmedOverlay tone={armedTone} />}
    </motion.div>
  );
}
