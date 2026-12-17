import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

export function OrgStatusBadge({ status, sample }: { status: "ACTIVE" | "SUSPENDED"; sample?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {status === "SUSPENDED" ? <Badge tone="red">Suspended</Badge> : <Badge tone="green">Active</Badge>}
      {sample && <Badge tone="gray">Sample</Badge>}
    </span>
  );
}

export function PersonStatusBadge({ suspended, admin, inactive }: { suspended: boolean; admin?: boolean; inactive?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {suspended ? <Badge tone="red">Suspended</Badge> : inactive ? <Badge tone="gray">Deactivated</Badge> : <Badge tone="green">Active</Badge>}
      {admin && <Badge tone="violet">Platform admin</Badge>}
    </span>
  );
}

/** Previous / next for console lists, keeping the other query parameters. */
export function Pager({ page, pages, base, params }: { page: number; pages: number; base: string; params: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams(Object.entries({ ...params, page: p > 1 ? String(p) : undefined }).filter(([, v]) => v) as [string, string][]);
    const s = sp.toString();
    return s ? `${base}?${s}` : base;
  };
  const btn = "inline-flex h-10 items-center gap-1 rounded-full px-4 text-sm font-medium";
  return (
    <nav className="mt-5 flex items-center justify-between gap-3" aria-label="Pages">
      {page > 1 ? <Link href={href(page - 1)} className={cn(btn, "bg-white/80 text-navy-900 shadow-card")}><ChevronLeft className="size-4" /> Previous</Link> : <span />}
      <span className="text-sm text-muted">Page {page} of {pages}</span>
      {page < pages ? <Link href={href(page + 1)} className={cn(btn, "bg-white/80 text-navy-900 shadow-card")}>Next <ChevronRight className="size-4" /></Link> : <span />}
    </nav>
  );
}

/** A label/value line in detail panels. */
export function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words text-navy-900">{children}</dd>
    </div>
  );
}
