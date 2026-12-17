import Link from "next/link";
import { CalendarDays, ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const RANGES: [string, string][] = [["month", "This month"], ["6m", "Last 6 months"], ["12m", "Last 12 months"], ["", "Year to date"]];

/** Period dropdown: quick ranges plus a custom from/to (GET form, so the URL is shareable). */
export function PeriodPicker({ label, fromStr, toStr, tab, range, className }: { label: string; fromStr: string; toStr: string; tab?: string; range?: string; className?: string }) {
  const href = (r: string) => { const p = new URLSearchParams(); if (tab) p.set("tab", tab); if (r) p.set("range", r); const s = p.toString(); return `/reports${s ? `?${s}` : ""}`; };
  return (
    <details className={cn("relative", className)}>
      <summary className="flex h-11 cursor-pointer list-none items-center gap-2 rounded-full bg-white/80 px-4 text-sm text-navy-900 shadow-card">
        <CalendarDays className="size-4 text-navy-700" /><span className="whitespace-nowrap">{label}</span><ChevronDown className="size-4 text-muted" />
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-72 rounded-3xl bg-white p-4 shadow-card">
        <ul className="space-y-1 text-sm">
          {RANGES.map(([r, l]) => <li key={l}><Link href={href(r)} className={cn("block rounded-xl px-3 py-2 hover:bg-lavender-100", (range ?? "") === r && "bg-lavender-100 font-medium text-navy-900")}>{l}</Link></li>)}
        </ul>
        <form method="get" action="/reports" className="mt-3 space-y-2 border-t border-lavender-200 pt-3 text-sm">
          {tab && <input type="hidden" name="tab" value={tab} />}
          <p className="font-medium text-navy-900">Custom period</p>
          <label className="flex items-center justify-between gap-2 text-muted">From <input type="date" name="from" defaultValue={fromStr} className="h-9 rounded-xl bg-field px-2 text-navy-900" required /></label>
          <label className="flex items-center justify-between gap-2 text-muted">To <input type="date" name="to" defaultValue={toStr} className="h-9 rounded-xl bg-field px-2 text-navy-900" required /></label>
          <button className={buttonClass("navy", "sm", "w-full")}>Apply</button>
        </form>
      </div>
    </details>
  );
}

/** Export Report: Excel workbook or PDF summary for the chosen period. */
export function ExportMenu({ fromStr, toStr, fab }: { fromStr: string; toStr: string; fab?: boolean }) {
  const q = (f: string) => `/reports/export?format=${f}&from=${fromStr}&to=${toStr}`;
  return (
    <details className={fab ? "fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 lg:hidden" : "relative"}>
      <summary className={cn("cursor-pointer list-none", fab ? "inline-flex size-14 items-center justify-center rounded-2xl bg-coral-500 text-white shadow-fab" : buttonClass("primary", "md"))} aria-label="Export report">
        <Download className="size-5" />{!fab && <span>Export Report</span>}
      </summary>
      <div className={cn("absolute z-30 w-60 rounded-3xl bg-white p-2 shadow-card", fab ? "right-0 bottom-20" : "right-0 mt-2")}>
        <a href={q("xlsx")} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-sm text-navy-900 hover:bg-lavender-100" download><FileSpreadsheet className="size-5 text-success-600" />Excel workbook (.xlsx)</a>
        <a href={q("pdf")} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-sm text-navy-900 hover:bg-lavender-100" download><FileText className="size-5 text-danger-600" />PDF summary</a>
      </div>
    </details>
  );
}
