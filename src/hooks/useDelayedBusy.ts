import { useEffect, useRef, useState } from "react";

/** Delay the visual indicator without delaying the operation or its error handling. */
export function useDelayedBusy(busy: boolean, delay = 300, minimum = 500) {
  const [visible, setVisible] = useState(false);
  const shownAt = useRef<number | null>(null);
  useEffect(() => {
    if (busy && shownAt.current === null) {
      const timer = setTimeout(() => {
        shownAt.current = Date.now();
        setVisible(true);
      }, delay);
      return () => clearTimeout(timer);
    }
    if (!busy && shownAt.current !== null) {
      const timer = setTimeout(() => {
        shownAt.current = null;
        setVisible(false);
      }, Math.max(0, minimum - (Date.now() - shownAt.current)));
      return () => clearTimeout(timer);
    }
  }, [busy, delay, minimum]);
  return visible;
}
