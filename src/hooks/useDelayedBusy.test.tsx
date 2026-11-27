import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useDelayedBusy } from "./useDelayedBusy";

afterEach(() => { vi.useRealTimers(); });

it("skips a fast wait and keeps a visible indicator for at least 500 ms", () => {
  vi.useFakeTimers();
  const view = renderHook(({ busy }) => useDelayedBusy(busy), { initialProps: { busy: true } });
  const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  advance(299);
  view.rerender({ busy: false });
  advance(500);
  expect(view.result.current).toBe(false);

  view.rerender({ busy: true });
  advance(299);
  expect(view.result.current).toBe(false);
  advance(1);
  expect(view.result.current).toBe(true);
  view.rerender({ busy: false });
  advance(499);
  expect(view.result.current).toBe(true);
  advance(1);
  expect(view.result.current).toBe(false);
  view.unmount();
});
