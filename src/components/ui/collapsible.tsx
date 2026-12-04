import * as React from "react";
import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";
import { cn } from "@/lib/utils";
import { InFlowReveal } from "./in-flow-reveal";

const DisclosureOpen = React.createContext<boolean | null>(null);

const Collapsible = React.forwardRef<
  React.ElementRef<typeof CollapsiblePrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CollapsiblePrimitive.Root>
>(({ open, defaultOpen = false, onOpenChange, ...props }, ref) => {
  const [localOpen, setLocalOpen] = React.useState(defaultOpen);
  const visible = open ?? localOpen;
  return (
    <DisclosureOpen.Provider value={visible}>
      <CollapsiblePrimitive.Root
        {...props}
        ref={ref}
        open={visible}
        onOpenChange={next => {
          if (open === undefined) setLocalOpen(next);
          onOpenChange?.(next);
        }}
      />
    </DisclosureOpen.Provider>
  );
});
Collapsible.displayName = CollapsiblePrimitive.Root.displayName;

const CollapsibleTrigger = CollapsiblePrimitive.CollapsibleTrigger;

const CollapsibleContent = React.forwardRef<
  React.ElementRef<typeof CollapsiblePrimitive.CollapsibleContent>,
  React.ComponentPropsWithoutRef<typeof CollapsiblePrimitive.CollapsibleContent>
>(({ className, forceMount, ...props }, ref) => {
  const open = React.useContext(DisclosureOpen);
  const content = (
    <CollapsiblePrimitive.CollapsibleContent
      {...props}
      ref={ref}
      className={cn("continuity-collapsible-content", className)}
      forceMount={open === null ? forceMount : true}
    />
  );
  if (forceMount || open === null) return content;
  return <InFlowReveal open={open}>{content}</InFlowReveal>;
});
CollapsibleContent.displayName = CollapsiblePrimitive.CollapsibleContent.displayName;

export { Collapsible, CollapsibleTrigger, CollapsibleContent };
