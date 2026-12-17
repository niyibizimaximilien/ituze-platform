import Link from "next/link";
import { ChevronRight, Plus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconTile } from "./icon-tile";

export function SeeMore({ href, children = "See more" }: { href: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-[17px] font-medium text-coral-500 hover:text-coral-600 lg:text-sm">
      {children}
      <ChevronRight className="size-4" aria-hidden />
    </Link>
  );
}

/** Coral floating action button, bottom-right of mobile lists. */
export function Fab({ href, label, icon: Icon = Plus }: { href: string; label: string; icon?: LucideIcon }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 inline-flex size-14 items-center justify-center rounded-2xl bg-coral-500 text-white shadow-fab transition-transform hover:scale-105 lg:hidden"
    >
      <Icon className="size-7" strokeWidth={2} />
    </Link>
  );
}

export function EmptyState({ icon, title, body, action, className }: { icon: LucideIcon; title: string; body?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center rounded-3xl bg-lavender-100/70 px-6 py-10 text-center", className)}>
      <IconTile icon={icon} tone="lavender" size="lg" />
      <p className="mt-4 text-lg font-semibold text-navy-900">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SectionTitle({ title, caption, action, count }: { title: string; caption?: string; action?: React.ReactNode; count?: number }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-semibold text-navy-900">
          {title}
          {count != null && count > 0 && <span className="inline-flex size-6 items-center justify-center rounded-full bg-coral-500 text-xs text-white">{count}</span>}
        </h2>
        {caption && <p className="mt-0.5 text-muted">{caption}</p>}
      </div>
      {action}
    </div>
  );
}

/** Green confirmation strip after a save (driven by ?created=1 / ?saved=1). */
export function Notice({ children, tone = "success" }: { children: React.ReactNode; tone?: "success" | "info" }) {
  return (
    <p role="status" className={cn("mb-5 rounded-3xl px-5 py-3.5 text-[15px]", tone === "success" ? "bg-success-50 text-success-700" : "bg-lavender-100 text-navy-900")}>
      {children}
    </p>
  );
}

/** Search box for desktop list headers (GET form, keeps other filters). */
export function SearchBox({ q, placeholder, hidden = {} }: { q?: string; placeholder: string; hidden?: Record<string, string | undefined> }) {
  return (
    <form method="get" className="flex h-11 w-full items-center gap-2 rounded-full lg:max-w-xs bg-white/80 px-4 shadow-card">
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <svg viewBox="0 0 24 24" className="size-4 text-navy-700" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input name="q" defaultValue={q} placeholder={placeholder} aria-label="Search" className="w-full bg-transparent text-sm outline-none placeholder:text-muted" />
    </form>
  );
}
