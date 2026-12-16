import { cn } from "@/lib/cn";

function Bone({ className, light }: { className?: string; light?: boolean }) {
  return <div className={cn(light ? "skeleton-light" : "skeleton", "rounded-xl", className)} />;
}

/**
 * Shown instantly while a page's data loads, shaped like the Screen frame so
 * nothing jumps when the real content arrives: navy header + rows on phones,
 * title + stat cards + panels on desktop.
 */
export function PageSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading">
      <span className="sr-only">Loading…</span>

      {/* Mobile */}
      <div className="lg:hidden">
        <div className="bg-surface">
          <div className="rounded-bl-[var(--radius-panel)] bg-navy-900 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-8">
            <div className="flex items-center justify-between">
              <Bone light className="size-9 rounded-full" />
              <Bone light className="h-7 w-40" />
              <Bone light className="size-9 rounded-full" />
            </div>
            <Bone light className="mt-6 h-11 w-full rounded-2xl" />
          </div>
        </div>
        <div className="bg-navy-900">
          <div className="min-h-[70dvh] space-y-3 rounded-tr-[var(--radius-panel)] bg-surface px-5 pt-8 pb-36">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-card">
                <Bone className="size-12 shrink-0 rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <Bone className="h-4 w-2/3" />
                  <Bone className="h-3 w-1/3" />
                </div>
                <Bone className="h-5 w-16" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop */}
      <div className="hidden px-8 pt-6 pb-10 lg:block">
        <div className="mb-6 flex items-end justify-between">
          <div className="space-y-3">
            <Bone className="h-9 w-64" />
            <Bone className="h-4 w-96" />
          </div>
          <Bone className="h-11 w-40 rounded-2xl" />
        </div>
        <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="rounded-3xl bg-white p-5 shadow-card">
              <Bone className="size-11 rounded-2xl" />
              <Bone className="mt-4 h-3 w-24" />
              <Bone className="mt-2 h-7 w-32" />
            </div>
          ))}
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-3">
          <div className="rounded-3xl bg-white p-6 shadow-card xl:col-span-2">
            <Bone className="h-5 w-40" />
            <Bone className="mt-6 h-64 w-full rounded-2xl" />
          </div>
          <div className="rounded-3xl bg-white p-6 shadow-card">
            <Bone className="h-5 w-32" />
            <div className="mt-6 space-y-4">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Bone className="size-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Bone className="h-3.5 w-3/4" />
                    <Bone className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
