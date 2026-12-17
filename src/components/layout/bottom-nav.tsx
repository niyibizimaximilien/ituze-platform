"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MoreHorizontal, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { BOTTOM_TABS, NAV } from "./nav";
import { LinkSpinner, usePendingHref } from "./nav-pending";

/** Mobile bottom bar (Tenant Profile mockup) with a "More" sheet for the remaining modules. */
export function BottomNav({ allowed }: { allowed: string[] }) {
  const { isActive, onNavigate } = usePendingHref();
  const [open, setOpen] = useState(false);
  const tabs = BOTTOM_TABS.filter((t) => allowed.includes(t.key));
  const tabKeys = new Set(tabs.map((t) => t.key));
  const more = NAV.filter((n) => allowed.includes(n.key) && !tabKeys.has(n.key));
  // Escape closes the sheet, like any other overlay.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 animate-fade-in bg-navy-950/40 lg:hidden" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="More modules" className="absolute inset-x-3 bottom-24 animate-slide-up rounded-[2rem] bg-surface p-4 shadow-card" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between px-2">
              <p className="text-lg font-semibold text-navy-900">More</p>
              <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-2 hover:bg-lavender-100"><X className="size-5" /></button>
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {more.map((n) => (
                <li key={n.key}>
                  <Link href={n.href} onClick={(e) => { onNavigate(n.href)(e); setOpen(false); }} className="flex flex-col items-center gap-2 rounded-2xl p-3 text-center text-sm text-navy-900 hover:bg-lavender-100">
                    <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-lavender-200 text-navy-900"><n.icon className="size-6" strokeWidth={1.75} /></span>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 rounded-t-[1.75rem] bg-navy-900 px-3 pt-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(28_33_65/0.35)] lg:hidden" aria-label="Main">
        <ul className="mx-auto flex max-w-md justify-between">
          {tabs.map((t) => {
            const active = isActive(t.href);
            return (
              <li key={t.key}>
                <Link href={t.href} onClick={onNavigate(t.href)} aria-current={active ? "page" : undefined} className={cn("flex w-16 flex-col items-center gap-1 text-[11px] transition-transform active:scale-95", active ? "font-semibold text-white" : "text-white/75")}>
                  <span className={cn("relative inline-flex size-10 items-center justify-center rounded-xl transition", t.tile, active ? "ring-2 ring-white/80 ring-offset-2 ring-offset-navy-900" : "opacity-80")}>
                    <t.icon className="size-5" strokeWidth={1.9} />
                    <LinkSpinner className="absolute -top-1 -right-1 size-3.5 border-white bg-navy-900 border-t-transparent" />
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-16 flex-col items-center gap-1 text-[11px] text-white/75 transition-transform active:scale-95">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-lavender-400 opacity-80"><MoreHorizontal className="size-5" /></span>
              More
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
