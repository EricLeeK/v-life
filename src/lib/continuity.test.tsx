import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  continuityDurationMs,
  cubicBezier,
  recordOriginElement,
  consumeRecentOrigin,
  resolveOriginElement,
  setShellStepBack,
} from "@/lib/continuity";
import { FlipStage } from "@/components/ui/flip-stage";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

describe("spatial continuity primitives", () => {
  it("scales desktop durations down from phone and shortens keyboard-triggered transitions", () => {
    const originalMatchMedia = window.matchMedia;

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(max-width: 767px)",
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    const phonePanel = continuityDurationMs("panel", "pointer");

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    const desktopPointer = continuityDurationMs("panel", "pointer");
    const desktopKeyboard = continuityDurationMs("panel", "keyboard");

    expect(desktopPointer).toBeLessThan(phonePanel);
    expect(desktopKeyboard).toBeLessThan(desktopPointer);

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    expect(continuityDurationMs("fullscreen", "pointer")).toBe(150);

    window.matchMedia = originalMatchMedia;
  });

  it("captures live trigger origin only while connected and clears stepback cleanly", () => {
    const button = document.createElement("button");
    document.body.appendChild(button);
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
      left: 120,
      top: 240,
      width: 88,
      height: 36,
      right: 208,
      bottom: 276,
      x: 120,
      y: 240,
      toJSON: () => ({}),
    });

    const snap = recordOriginElement(button, "pointer");
    expect(snap?.rect).toEqual({ left: 120, top: 240, width: 88, height: 36 });
    expect(snap?.resolveLiveRect()).toEqual({ left: 120, top: 240, width: 88, height: 36 });

    button.remove();
    expect(snap?.resolveLiveRect()).toBeNull();
    expect(consumeRecentOrigin(2000)).toBe(snap);
    expect(consumeRecentOrigin(2000)).toBeNull();

    setShellStepBack(true);
    expect(document.documentElement).toHaveAttribute("data-shell-stepback", "true");
    setShellStepBack(false);
    expect(document.documentElement).not.toHaveAttribute("data-shell-stepback");
  });

  it("samples the continuity curve exactly at its ends and monotonically in between", () => {
    const ease = cubicBezier(0.32, 0.72, 0, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    let previous = 0;
    for (let i = 1; i <= 20; i += 1) {
      const value = ease(i / 20);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
    // Fast start, long settle: most of the distance is covered in the first half.
    expect(ease(0.5)).toBeGreaterThan(0.85);
  });

  it("hands a menu item's origin back to the row that owns the menu's trigger", () => {
    const row = document.createElement("div");
    row.setAttribute("data-continuity-origin", "");
    const trigger = document.createElement("button");
    trigger.id = "row-menu-trigger";
    row.appendChild(trigger);
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-labelledby", "row-menu-trigger");
    const item = document.createElement("div");
    item.setAttribute("role", "menuitem");
    const label = document.createElement("span");
    item.appendChild(label);
    menu.appendChild(item);
    const plain = document.createElement("button");
    document.body.append(row, menu, plain);

    expect(resolveOriginElement(label)).toBe(row);
    expect(resolveOriginElement(trigger)).toBe(row);
    expect(resolveOriginElement(plain)).toBe(plain);
    expect(resolveOriginElement(document.body)).toBeNull();

    row.remove();
    menu.remove();
    plain.remove();
  });

  it("applies directional slide classes to TabsContent based on tab order", () => {
    function DemoTabs() {
      const [tab, setTab] = useState("first");
      return (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="first">第一项</TabsTrigger>
            <TabsTrigger value="second">第二项</TabsTrigger>
            <TabsTrigger value="third">第三项</TabsTrigger>
          </TabsList>
          <TabsContent value="first" data-testid="panel-first">面板一</TabsContent>
          <TabsContent value="second" data-testid="panel-second">面板二</TabsContent>
          <TabsContent value="third" data-testid="panel-third">面板三</TabsContent>
        </Tabs>
      );
    }

    render(<DemoTabs />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "第三项" }), { button: 0, ctrlKey: false });
    expect(screen.getByTestId("panel-third")).toHaveClass("continuity-slide-right");

    fireEvent.mouseDown(screen.getByRole("tab", { name: "第一项" }), { button: 0, ctrlKey: false });
    expect(screen.getByTestId("panel-first")).toHaveClass("continuity-slide-left");
  });

  it("updates FlipStage children synchronously without leaving ghost nodes in headless DOM", () => {
    function FilterList() {
      const [onlyB, setOnlyB] = useState(false);
      const items = onlyB ? ["B"] : ["A", "B", "C"];
      return (
        <div>
          <button type="button" onClick={() => setOnlyB(true)}>筛选</button>
          <FlipStage flipKey={items.join(",")}>
            <ul>
              {items.map((id) => (
                <li key={id} data-flip-id={id}>条目 {id}</li>
              ))}
            </ul>
          </FlipStage>
        </div>
      );
    }

    render(<FilterList />);
    expect(screen.getByText("条目 A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "筛选" }));
    expect(screen.queryByText("条目 A")).not.toBeInTheDocument();
    expect(screen.getByText("条目 B")).toBeInTheDocument();
  });

  it("morphs DialogContent from the trigger rect when a closed Dialog later opens", () => {
    const animateSpy = vi.fn((_keyframes: Keyframe[], _options?: KeyframeAnimationOptions) => ({
      cancel: vi.fn(),
      finished: Promise.resolve(),
    }));
    const originalAnimate = Element.prototype.animate;
    (Element.prototype as unknown as { animate: unknown }).animate = animateSpy;

    try {
      render(
        <Dialog>
          <DialogTrigger asChild>
            <button type="button">添加食材</button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>新增食材</DialogTitle>
            <DialogDescription>填写名称和数量</DialogDescription>
          </DialogContent>
        </Dialog>,
      );

      const trigger = screen.getByRole("button", { name: "添加食材" });
      vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
        left: 980, top: 80, width: 100, height: 36, right: 1080, bottom: 116, x: 980, y: 80, toJSON: () => ({}),
      });
      recordOriginElement(trigger, "pointer");

      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        if (this === trigger) {
          return { left: 980, top: 80, width: 100, height: 36, right: 1080, bottom: 116, x: 980, y: 80, toJSON: () => ({}) } as DOMRect;
        }
        return { left: 400, top: 200, width: 512, height: 320, right: 912, bottom: 520, x: 400, y: 200, toJSON: () => ({}) } as DOMRect;
      });

      fireEvent.click(trigger);

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(animateSpy).toHaveBeenCalled();
      const firstCallKeyframes = animateSpy.mock.calls[0]?.[0] as Array<{ transform?: string }>;
      expect(firstCallKeyframes[0]?.transform).toContain("translate3d(580.00px, -120.00px, 0)");
    } finally {
      (Element.prototype as unknown as { animate: unknown }).animate = originalAnimate;
      vi.restoreAllMocks();
    }
  });
});
