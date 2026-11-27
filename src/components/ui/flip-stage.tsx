import { Component, createRef, type HTMLAttributes, type ReactNode } from "react";
import {
  continuityDurationMs,
  continuousMotionAllowed,
  rectOf,
  reducedCrossfadeAllowed,
  type ContinuityRect,
} from "@/lib/continuity";
import { cssCurve } from "@/lib/motion-tokens";

interface ItemSnapshot {
  rect: ContinuityRect;
  element: HTMLElement;
  parent: HTMLElement | null;
}

interface FlipSnapshot {
  stageRect: ContinuityRect | null;
  items: Map<string, ItemSnapshot>;
}

interface FlipStageProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Change token that signals a filter/search/sort/insert/delete update. */
  flipKey?: string | number;
  /** Multi-column grids exit at row end and enter at next row start instead of crossing diagonally. */
  gridFlow?: boolean;
}

const MAX_EXIT_GHOSTS = 14;

/**
 * Turns an item React has just removed into a picture of itself. The detached node is reused
 * rather than cloned, so nothing is copied up front for items that might leave, and images,
 * form values and scroll offsets are exactly as they were. A shallow copy of its old parent
 * keeps parent-scoped styles (`.row-list > li`) applying while it fades.
 */
function ghostFromRemoved(item: ItemSnapshot, stageRect: ContinuityRect): HTMLElement {
  const node = item.element;
  node.getAnimations?.().forEach((anim) => anim.cancel());
  node.remove();
  node.removeAttribute("id");
  node.removeAttribute("role");
  node.removeAttribute("data-flip-id");
  node.classList.remove("enter-up");
  node.querySelectorAll("[id],[role],[aria-label]").forEach((el) => {
    el.removeAttribute("id");
    el.removeAttribute("role");
    el.removeAttribute("aria-label");
  });
  Object.assign(node.style, { margin: "0", width: "100%", height: "100%", transform: "none", opacity: "1" });

  const wrapper = (item.parent?.cloneNode(false) as HTMLElement | undefined) ?? document.createElement("div");
  wrapper.removeAttribute("id");
  wrapper.removeAttribute("role");
  wrapper.removeAttribute("aria-label");
  wrapper.setAttribute("aria-hidden", "true");
  wrapper.inert = true;
  wrapper.classList.add("continuity-flight-shell");
  Object.assign(wrapper.style, {
    position: "absolute",
    left: `${item.rect.left - stageRect.left}px`,
    top: `${item.rect.top - stageRect.top}px`,
    width: `${item.rect.width}px`,
    height: `${item.rect.height}px`,
    display: "block",
    columns: "auto",
    margin: "0",
    padding: "0",
    border: "0",
    background: "none",
    boxShadow: "none",
    minHeight: "0",
    overflow: "visible",
    pointerEvents: "none",
    zIndex: "0",
  });
  wrapper.appendChild(node);
  return wrapper;
}

/**
 * Zero-reflow FLIP container for lists and grids (Pattern d & h).
 * Uses React's `getSnapshotBeforeUpdate` so `first` coordinates are measured
 * synchronously right before DOM mutations (including any mid-flight WAAPI transform),
 * while React's real DOM commits synchronously without keeping stale interactive nodes.
 *
 * Only an update that changes `flipKey` is measured: ordinary re-renders of the page
 * (typing, hover state, refetches that return the same list) cost nothing here.
 */
export class FlipStage extends Component<FlipStageProps> {
  private containerRef = createRef<HTMLDivElement>();
  private running = new WeakMap<HTMLElement, Animation>();
  private activeGhosts = new Set<HTMLElement>();

  override componentWillUnmount(): void {
    this.activeGhosts.forEach((ghost) => ghost.remove());
    this.activeGhosts.clear();
  }

  override getSnapshotBeforeUpdate(prevProps: FlipStageProps): FlipSnapshot | null {
    if (this.props.flipKey !== undefined && prevProps.flipKey === this.props.flipKey) return null;
    const root = this.containerRef.current;
    if (!root || !continuousMotionAllowed()) return null;

    const stageRect = rectOf(root);
    if (!stageRect) return null;

    const items = new Map<string, ItemSnapshot>();
    root.querySelectorAll<HTMLElement>("[data-flip-id]").forEach((el) => {
      const id = el.getAttribute("data-flip-id");
      if (!id) return;
      const rect = rectOf(el);
      if (rect) items.set(id, { rect, element: el, parent: el.parentElement });
    });

    return { stageRect, items };
  }

  override componentDidUpdate(prevProps: FlipStageProps, _prevState: unknown, snapshot: FlipSnapshot | null): void {
    const root = this.containerRef.current;
    if (!root) return;

    if (reducedCrossfadeAllowed()) {
      if (prevProps.flipKey !== undefined && prevProps.flipKey !== this.props.flipKey) {
        root.animate([{ opacity: 0.72 }, { opacity: 1 }], { duration: 150, easing: cssCurve.out });
      }
      return;
    }

    if (!snapshot || !continuousMotionAllowed()) return;

    const duration = continuityDurationMs("inScreen");
    const nextElements = Array.from(root.querySelectorAll<HTMLElement>("[data-flip-id]"));

    // 1. Let go of anything still in flight, so the next read is the true resting layout.
    nextElements.forEach((el) => {
      const flying = this.running.get(el);
      if (flying) {
        flying.cancel();
        this.running.delete(el);
      }
    });

    // 2. Read every box in one pass…
    const nextStageRect = rectOf(root) ?? snapshot.stageRect;
    const seen = new Set<string>();
    const measured = nextElements.map((el) => {
      const id = el.getAttribute("data-flip-id");
      if (id) seen.add(id);
      return { el, id, rect: id ? rectOf(el) : null };
    });

    // 3. …then write every animation, so the list is laid out once however long it is.
    const track = (el: HTMLElement, anim: Animation) => {
      this.running.set(el, anim);
      anim.finished.catch(() => undefined).finally(() => {
        if (this.running.get(el) === anim) this.running.delete(el);
      });
    };

    let enterIndex = 0;
    measured.forEach(({ el, id, rect: nextRect }) => {
      if (!id || !nextRect) return;

      const prev = snapshot.items.get(id);
      if (prev) {
        const dx = prev.rect.left - nextRect.left;
        const dy = prev.rect.top - nextRect.top;
        if (Math.abs(dx) < 0.75 && Math.abs(dy) < 0.75) return;

        // Pattern (h): when an item changes row in a multi-column grid, leave at row end
        // and enter at the start of the next row rather than cutting diagonally across cells.
        const changedRowInGrid =
          !!this.props.gridFlow &&
          Math.abs(dy) > prev.rect.height * 0.55 &&
          Math.abs(dx) > prev.rect.width * 0.55;

        const keyframes: Keyframe[] = changedRowInGrid
          ? [
              { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`, opacity: 1, offset: 0 },
              {
                transform: `translate3d(${(dx + Math.sign(-dx) * 24).toFixed(1)}px, ${dy.toFixed(1)}px, 0)`,
                opacity: 0,
                offset: 0.36,
              },
              {
                transform: `translate3d(${(Math.sign(dx) * 24).toFixed(1)}px, 0px, 0)`,
                opacity: 0,
                offset: 0.42,
              },
              { transform: "translate3d(0px, 0px, 0)", opacity: 1, offset: 1 },
            ]
          : [
              { transform: `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)` },
              { transform: "translate3d(0px, 0px, 0)" },
            ];

        track(el, el.animate(keyframes, { duration, easing: cssCurve.inOut }));
      } else if (snapshot.items.size > 0) {
        // Newly added or revealed item: fade in after ~45% as neighbours make room.
        const staggerDelay = Math.min(enterIndex, 8) * 22;
        enterIndex += 1;
        el.classList.remove("enter-up");
        track(
          el,
          el.animate(
            [
              { opacity: 0, transform: "translate3d(0, 6px, 0) scale(0.985)", offset: 0 },
              { opacity: 0, transform: "translate3d(0, 4px, 0) scale(0.99)", offset: 0.4 },
              { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)", offset: 1 },
            ],
            { duration: duration + staggerDelay, easing: cssCurve.out },
          ),
        );
      }
    });

    // Outgoing items fade out in place over the first ~30% while remaining items close the gap.
    if (nextStageRect && snapshot.items.size > 0 && seen.size > 0) {
      let exitCount = 0;
      const exitDuration = Math.max(110, Math.round(duration * 0.34));
      snapshot.items.forEach((prev, id) => {
        if (seen.has(id) || prev.element.isConnected || exitCount >= MAX_EXIT_GHOSTS) return;
        exitCount += 1;
        const ghost = ghostFromRemoved(prev, nextStageRect);
        root.appendChild(ghost);
        this.activeGhosts.add(ghost);

        const anim = ghost.animate(
          [
            { opacity: 1, transform: "scale(1)" },
            { opacity: 0, transform: "scale(0.975)" },
          ],
          { duration: exitDuration, easing: cssCurve.in, fill: "forwards" },
        );
        anim.finished.catch(() => undefined).finally(() => {
          ghost.remove();
          this.activeGhosts.delete(ghost);
        });
      });
    }
  }

  override render() {
    const { children, flipKey: _flipKey, gridFlow: _gridFlow, style, className, ...rest } = this.props;
    return (
      <div
        ref={this.containerRef}
        className={className}
        style={{ position: "relative", ...style }}
        {...rest}
      >
        {children}
      </div>
    );
  }
}
