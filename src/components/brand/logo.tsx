import { cn } from "@/lib/cn";

/** Coral house mark used on every screen header and the sidebar. */
export function HouseMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={cn("text-coral-500", className)} aria-hidden>
      <path d="M6 18.5 20 6l14 12.5V32a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V18.5Z" stroke="currentColor" strokeWidth="3.4" strokeLinejoin="round" />
      <path d="M15.5 35v-9.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2V35" stroke="currentColor" strokeWidth="3.4" strokeLinejoin="round" />
    </svg>
  );
}

/** The brand mark from the logo sheet: two navy rings, coral and lavender quarter-discs. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="16" cy="16" r="11" fill="none" stroke="#151841" strokeWidth="5" />
      <path d="M27 16h0" stroke="#151841" strokeWidth="5" strokeLinecap="round" />
      <path d="M35 5c13 0 24 11 24 24v1.5a2.5 2.5 0 0 1-2.5 2.5H37.5A2.5 2.5 0 0 1 35 30.5V5Z" fill="#fd7260" />
      <path d="M29 59C16 59 5 48 5 35v-1.5A2.5 2.5 0 0 1 7.5 31h19a2.5 2.5 0 0 1 2.5 2.5V59Z" fill="#aea0fd" />
      <circle cx="48" cy="48" r="11" fill="none" stroke="#151841" strokeWidth="5" />
    </svg>
  );
}

export function Wordmark({ tone = "light", sub = true, className }: { tone?: "light" | "dark"; sub?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <HouseMark className="size-10" />
      <span className="leading-none">
        <span className={cn("block text-[28px] font-semibold tracking-tight", tone === "light" ? "text-white" : "text-navy-900")}>Ituze</span>
        {sub && <span className={cn("block text-sm", tone === "light" ? "text-white/80" : "text-muted")}>Real Estate</span>}
      </span>
    </span>
  );
}
