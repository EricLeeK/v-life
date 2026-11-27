import { useLayoutEffect, useRef, type HTMLAttributes } from "react";
import { animateTravel, reducedCrossfadeAllowed, storeTravelRect, takeTravelRect } from "@/lib/continuity";
import { cssCurve } from "@/lib/motion-tokens";

interface TravelIndicatorProps extends HTMLAttributes<HTMLSpanElement> {
  /** Indicators that share a group are one indicator: render it inside whichever item is selected. */
  group: string;
}

/**
 * The selection indicator of a tab row, segmented control or navigation list.
 *
 * Render it inside the selected item only. When the selection changes, the indicator that
 * appears in the new item starts from where the old one was — including mid-flight, so a
 * second tap takes over from the current position — and travels across: its leading edge
 * leaves first, the trailing edge follows, and it settles into the new item's box.
 */
export function TravelIndicator({ group, ...props }: TravelIndicatorProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = takeTravelRect(group);
    const travel = animateTravel(el, from);
    if (!travel && reducedCrossfadeAllowed()) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: cssCurve.out });
    }
    return () => {
      storeTravelRect(group, el);
      travel?.cancel();
    };
  }, [group]);

  return <span ref={ref} aria-hidden="true" {...props} />;
}
