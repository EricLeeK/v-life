import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "paper-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-[hsl(var(--action))] text-[hsl(var(--action-foreground))] hover:bg-[hsl(var(--action-hover))] shadow-[0_1px_2px_rgba(0,0,0,0.08)] hover:shadow-[0_3px_8px_rgba(0,0,0,0.12)]",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-[0_1px_2px_rgba(0,0,0,0.08)]",
        outline: "border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-[var(--line-strong)] hover:bg-[var(--field-warm)] text-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-xl px-3.5",
        lg: "h-11 rounded-xl px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  busy?: boolean;
  busyLabel?: string;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, children, busy, busyLabel, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const showBusy = !asChild && busy;
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }), showBusy && "relative")}
        ref={ref}
        {...props}
        aria-busy={showBusy || props["aria-busy"]}
        aria-label={props["aria-label"] ?? (showBusy ? busyLabel : undefined)}
      >
        {showBusy ? <>
          <span aria-hidden="true" className="invisible contents">{children}</span>
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
            <LoaderCircle className="animate-spin motion-reduce:animate-none" />
          </span>
        </> : children}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
