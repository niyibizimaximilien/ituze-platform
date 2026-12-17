import Link from "next/link";
import { cn } from "@/lib/cn";

export type TabItem = { label: string; href: string; active: boolean; count?: number };

/** Segmented control inside the navy mobile header (All / Active / New). */
export function HeaderTabs({ items }: { items: TabItem[] }) {
  return (
    <nav className="mx-auto mt-4 flex w-full max-w-md rounded-2xl bg-white/10 p-1" aria-label="Filter">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "flex-1 rounded-xl px-2 py-2 text-center text-sm font-medium whitespace-nowrap transition-colors",
            t.active ? "bg-navy-950 text-white shadow" : "text-white/85 hover:text-white",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Pill tabs on light backgrounds (desktop: Overview / Income / Expenses). */
export function PillTabs({ items, tone = "navy" }: { items: TabItem[]; tone?: "navy" | "coral" }) {
  return (
    <nav className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-lavender-200/70 p-1 scrollbar-none" aria-label="Sections">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "rounded-full px-5 py-2 text-sm font-medium whitespace-nowrap transition-colors",
            t.active ? (tone === "coral" ? "bg-coral-500 text-white" : "bg-navy-900 text-white") : "text-navy-700 hover:bg-white/60",
          )}
        >
          {t.label}
          {t.count != null && <span className="ml-1 opacity-80">({t.count})</span>}
        </Link>
      ))}
    </nav>
  );
}
