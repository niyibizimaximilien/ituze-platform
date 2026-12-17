"use client";

import { useEffect, useState } from "react";
import { CircleCheck, Info, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { withoutFlashParams } from "@/lib/flash-params";

/** Coral-and-green tick that draws itself: the "money is in" moment. */
export function SuccessTick({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex size-10 shrink-0 items-center justify-center", className)} aria-hidden>
      <span className="tick-burst absolute inset-0 rounded-full bg-success-600/40" />
      <svg viewBox="0 0 40 40" className="tick-ring relative size-10">
        <circle cx="20" cy="20" r="19" className="fill-success-600" />
        <g className="tick-draw"><path d="M12 20.5l5.5 5.5L28.5 15" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></g>
      </svg>
    </span>
  );
}

/**
 * Confirmation strip after a save (driven by ?created=1 / ?saved=1). Slides
 * in, can be dismissed, and takes its flag off the address bar so a refresh
 * doesn't repeat it. `celebrate` adds the drawn tick for money moments.
 */
export function Notice({ children, tone = "success", celebrate }: { children: React.ReactNode; tone?: "success" | "info"; celebrate?: boolean }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const next = withoutFlashParams(window.location.href);
    if (next) window.history.replaceState(window.history.state, "", next);
  }, []);
  if (!open) return null;
  const Icon = tone === "success" ? CircleCheck : Info;
  return (
    <div
      role="status"
      className={cn(
        "mb-5 flex animate-slide-up items-center gap-3 rounded-3xl py-3 pl-4 pr-2 text-[15px]",
        tone === "success" ? "bg-success-50 text-success-700" : "bg-lavender-100 text-navy-900",
        celebrate && "py-3.5",
      )}
    >
      {celebrate ? <SuccessTick /> : <Icon className="size-5 shrink-0" aria-hidden />}
      <p className={cn("min-w-0 flex-1", celebrate && "font-medium")}>{children}</p>
      <button type="button" onClick={() => setOpen(false)} aria-label="Dismiss" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full opacity-70 transition hover:bg-white/60 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-coral-500">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
