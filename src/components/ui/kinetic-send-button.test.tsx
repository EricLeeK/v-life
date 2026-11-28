import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KineticSendButton } from "./kinetic-send-button";

describe("KineticSendButton", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("transitions across empty -> ready -> sending -> done -> empty", () => {
    const { rerender } = render(
      <KineticSendButton hasContent={false} loading={false} aria-label="Send" />
    );

    const btn = screen.getByRole("button", { name: "Send" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("data-state", "empty");

    rerender(<KineticSendButton hasContent loading={false} aria-label="Send" />);
    expect(btn).toBeEnabled();
    expect(btn).toHaveAttribute("data-state", "ready");

    rerender(<KineticSendButton hasContent={false} loading aria-label="Send" />);
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("data-state", "sending");
    expect(btn).toHaveAttribute("aria-busy", "true");

    rerender(<KineticSendButton hasContent={false} loading={false} aria-label="Send" />);
    expect(btn).toHaveAttribute("data-state", "done");

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(btn).toHaveAttribute("data-state", "empty");
  });

  it("plays launch -> done -> empty on launchKey even while disabled waiting for reply", () => {
    const { rerender } = render(
      <KineticSendButton hasContent launchKey={0} disabled={false} aria-label="Send" />
    );

    const btn = screen.getByRole("button", { name: "Send" });
    expect(btn).toHaveAttribute("data-state", "ready");

    rerender(<KineticSendButton hasContent={false} launchKey={1} disabled aria-label="Send" />);
    expect(btn).toHaveAttribute("data-state", "sending");
    expect(btn).toHaveAttribute("data-spinning", "false");

    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(btn).toHaveAttribute("data-state", "done");

    act(() => {
      vi.advanceTimersByTime(760);
    });
    expect(btn).toHaveAttribute("data-state", "empty");
  });

  it("exits done state immediately when new content is typed", () => {
    const { rerender } = render(
      <KineticSendButton hasContent={false} loading aria-label="Send" />
    );

    const btn = screen.getByRole("button", { name: "Send" });
    rerender(<KineticSendButton hasContent={false} loading={false} aria-label="Send" />);
    expect(btn).toHaveAttribute("data-state", "done");

    rerender(<KineticSendButton hasContent loading={false} aria-label="Send" />);
    expect(btn).toHaveAttribute("data-state", "ready");
    expect(btn).toBeEnabled();
  });

  it("keeps done state visible when hasContent stayed true across launch", () => {
    const { rerender } = render(
      <KineticSendButton hasContent launchKey={0} aria-label="Send" />
    );

    const btn = screen.getByRole("button", { name: "Send" });
    rerender(<KineticSendButton hasContent launchKey={1} aria-label="Send" />);
    expect(btn).toHaveAttribute("data-state", "sending");

    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(btn).toHaveAttribute("data-state", "done");

    act(() => {
      vi.advanceTimersByTime(760);
    });
    expect(btn).toHaveAttribute("data-state", "ready");
  });

  it("updates pointer parallax CSS variables in ready state and clears on leave", () => {
    render(<KineticSendButton hasContent loading={false} aria-label="Send" />);
    const btn = screen.getByRole("button", { name: "Send" });
    vi.spyOn(btn, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 40,
      height: 40,
      right: 40,
      bottom: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const moveEvent = new MouseEvent("pointermove", { bubbles: true, clientX: 40, clientY: 0 });
    fireEvent(btn, moveEvent);
    expect(btn.style.getPropertyValue("--ksb-mx")).toBe("2.5px");
    expect(btn.style.getPropertyValue("--ksb-my")).toBe("-2.5px");

    fireEvent.pointerLeave(btn);
    expect(btn.style.getPropertyValue("--ksb-mx")).toBe("");
    expect(btn.style.getPropertyValue("--ksb-my")).toBe("");
  });
});
