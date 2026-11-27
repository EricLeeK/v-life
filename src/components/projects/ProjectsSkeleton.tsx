/**
 * 1:1 skeleton for the Projects workspace during data loading.
 * Uses soft card surfaces with subtle pulsing lines instead of heavy grey blocks.
 */
export function ProjectsSkeleton() {
  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col md:flex-row gap-0 animate-pulse">
      <div aria-hidden="true" className="flex h-[69px] shrink-0 items-center gap-3 border-b border-border bg-card p-3 md:hidden">
        <div className="h-10 flex-1 rounded-md bg-muted" />
        <div className="h-10 w-24 shrink-0 rounded-md bg-muted" />
      </div>
      <div aria-hidden="true" className="hidden md:block md:w-56 shrink-0 border-r border-border p-3 space-y-3">
        <div className="flex items-center justify-between px-1 py-1">
          <div className="h-4 w-16 rounded bg-muted" />
          <div className="h-6 w-6 rounded bg-muted" />
        </div>
        {Array.from({ length: 4 }, (_, idx) => (
          <div key={idx} className="rounded-lg border border-border/60 bg-card p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="h-5 w-5 shrink-0 rounded bg-muted" />
              <div className="h-3.5 w-24 rounded bg-muted" />
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted" />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex flex-1 min-w-0 h-full min-h-0 flex-col bg-background overflow-hidden">
        <div className="shrink-0 px-7 pt-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-8 w-8 shrink-0 rounded-lg bg-muted" />
              <div className="h-6 w-40 rounded bg-muted" />
              <div className="h-5 w-14 shrink-0 rounded bg-muted/80" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="h-9 w-16 rounded-md bg-muted" />
              <div className="h-9 w-24 rounded-md bg-muted" />
            </div>
          </div>
          <div className="mt-[22px] flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-4">
              <div className="h-3.5 w-16 rounded bg-muted" />
              <div className="h-3.5 w-20 rounded bg-muted" />
              <div className="h-3.5 w-16 rounded bg-muted" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-7 w-12 rounded bg-muted" />
              <div className="h-7 w-12 rounded bg-muted" />
              <div className="h-7 w-12 rounded bg-muted" />
            </div>
          </div>
          <div className="mt-[18px] h-1 w-full rounded bg-muted" />
        </div>
        <div className="flex-1 min-h-0 overflow-hidden px-3.5 pt-3.5 pb-[18px]">
          <div className="grid h-full min-h-0 gap-3" style={{ gridTemplateColumns: "repeat(4, minmax(220px, 1fr))" }}>
            {[2, 1, 2, 1].map((cardCount, colIdx) => (
              <div key={colIdx} className="flex min-w-0 min-h-0 flex-col">
                <div className="mb-2.5 flex h-10 shrink-0 items-center gap-2 px-0.5">
                  <div className="h-3.5 w-3.5 rounded-full bg-muted" />
                  <div className="h-3.5 w-16 rounded bg-muted" />
                </div>
                <div className="flex flex-1 flex-col gap-4 px-1.5 pt-[18px] pb-[22px]">
                  {Array.from({ length: cardCount }, (_, cardIdx) => (
                    <div key={cardIdx} className="rounded-lg border border-border/40 bg-card p-[15px] shadow-sm">
                      <div className="h-3.5 w-4/5 rounded bg-muted" />
                      <div className="mt-2 h-3 w-3/5 rounded bg-muted/70" />
                      <div className="mt-5 flex items-center justify-between">
                        <div className="h-3 w-12 rounded bg-muted/70" />
                        <div className="h-5 w-5 rounded bg-muted/70" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
