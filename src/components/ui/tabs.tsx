import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";
import { TravelIndicator } from "@/components/ui/travel-indicator";

interface TabsContextValue {
  selected: string | undefined;
  direction: -1 | 0 | 1;
  /** One selection surface per tab set: it travels between triggers instead of being swapped. */
  indicatorGroup: string;
  registerTrigger: (value: string) => void;
}

const TabsContext = React.createContext<TabsContextValue>({
  selected: undefined,
  direction: 0,
  indicatorGroup: "tabs",
  registerTrigger: () => {},
});

const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>
>(({ value, defaultValue, onValueChange, ...props }, ref) => {
  const [localValue, setLocalValue] = React.useState(defaultValue);
  const selected = value ?? localValue;
  const orderRef = React.useRef<string[]>([]);
  const prevSelectedRef = React.useRef<string | undefined>(selected);
  const [direction, setDirection] = React.useState<-1 | 0 | 1>(0);
  const indicatorGroup = `tabs:${React.useId()}`;

  const registerTrigger = React.useCallback((val: string) => {
    if (!orderRef.current.includes(val)) {
      orderRef.current.push(val);
    }
  }, []);

  React.useLayoutEffect(() => {
    const prev = prevSelectedRef.current;
    if (prev !== undefined && selected !== undefined && prev !== selected) {
      const prevIdx = orderRef.current.indexOf(prev);
      const nextIdx = orderRef.current.indexOf(selected);
      if (prevIdx !== -1 && nextIdx !== -1) {
        setDirection(nextIdx > prevIdx ? 1 : -1);
      }
    }
    prevSelectedRef.current = selected;
  }, [selected]);

  const ctx = React.useMemo<TabsContextValue>(
    () => ({ selected, direction, indicatorGroup, registerTrigger }),
    [selected, direction, indicatorGroup, registerTrigger],
  );

  return (
    <TabsContext.Provider value={ctx}>
      <TabsPrimitive.Root
        ref={ref}
        {...props}
        value={selected}
        onValueChange={(next) => {
          const prev = selected;
          if (prev !== undefined && prev !== next) {
            const prevIdx = orderRef.current.indexOf(prev);
            const nextIdx = orderRef.current.indexOf(next);
            if (prevIdx !== -1 && nextIdx !== -1) {
              setDirection(nextIdx > prevIdx ? 1 : -1);
            }
          }
          if (value === undefined) setLocalValue(next);
          onValueChange?.(next);
        }}
      />
    </TabsContext.Provider>
  );
});
Tabs.displayName = TabsPrimitive.Root.displayName;

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "paper-tabs relative isolate inline-flex h-10 items-center justify-center gap-0.5 rounded-xl bg-muted p-1 text-muted-foreground",
      className,
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, children, value, ...props }, ref) => {
  const { selected, indicatorGroup, registerTrigger } = React.useContext(TabsContext);

  React.useLayoutEffect(() => {
    registerTrigger(value);
  }, [registerTrigger, value]);

  return (
    <TabsPrimitive.Trigger
      ref={ref}
      value={value}
      className={cn(
        "paper-tab relative inline-flex items-center justify-center whitespace-nowrap rounded-[10px] px-3 py-1.5 text-sm font-medium ring-offset-background transition-colors data-[state=active]:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {selected === value && (
        <TravelIndicator group={indicatorGroup} className="paper-tab-surface absolute inset-0 z-0 rounded-[inherit]" />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">{children}</span>
    </TabsPrimitive.Trigger>
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => {
  const { selected, direction } = React.useContext(TabsContext);
  const isSelected = props.value === selected;
  const enterClass =
    isSelected && direction > 0
      ? "continuity-slide-right"
      : isSelected && direction < 0
        ? "continuity-slide-left"
        : "";

  return (
    <TabsPrimitive.Content
      ref={ref}
      className={cn(
        "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        enterClass,
        className,
      )}
      {...props}
    />
  );
});
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
