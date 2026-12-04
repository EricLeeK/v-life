import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "./button";

describe("Button busy state", () => {
  it("retains the original label as its sizing content and exposes the busy name", () => {
    const { rerender } = render(<Button>Save expense</Button>);
    const button = screen.getByRole("button", { name: "Save expense" });

    rerender(<Button busy busyLabel="Saving expense">Save expense</Button>);
    expect(screen.getByRole("button", { name: "Saving expense" })).toBe(button);
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Save expense")).toHaveAttribute("aria-hidden", "true");
    expect(button.querySelector(".lucide-loader-circle")).toBeInTheDocument();

    rerender(<Button>Save expense</Button>);
    expect(screen.getByRole("button", { name: "Save expense" })).toBe(button);
    expect(button).not.toHaveAttribute("aria-busy");
  });

  it("keeps the original link semantics when rendering as a child", () => {
    render(<Button asChild busy busyLabel="Loading"><a href="/today">Today</a></Button>);

    const link = screen.getByRole("link", { name: "Today" });
    expect(link).toHaveAttribute("href", "/today");
    expect(link).not.toHaveAttribute("aria-busy");
  });
});
