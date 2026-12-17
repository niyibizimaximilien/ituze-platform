import Link from "next/link";
import { ChevronRight, CreditCard, Droplets, Hammer, KeyRound, Lightbulb, Paintbrush, Sparkles, Bug, Wind, Wrench, Building2, type LucideIcon } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { cn } from "@/lib/cn";
import { formatDate, formatRWF } from "@/lib/format";
import type { TabItem } from "@/components/ui/tabs";

/** Page frame for portal screens: same look as the staff app, home goes to /portal. */
export function PortalScreen(props: { title: string; mobileTitle?: string; subtitle?: string; back?: string; tabs?: TabItem[]; actions?: React.ReactNode; mobileAction?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <Screen {...props} home="/portal" mobileSearch={false} />;
}

/** A white card on phones and desktop alike. */
export function Panel({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-3xl bg-white/85 p-4 shadow-card lg:p-6", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-[17px] font-semibold text-navy-900 lg:text-lg">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function SeeAll({ href, children = "See all" }: { href: string; children?: React.ReactNode }) {
  return <Link href={href} className="inline-flex shrink-0 items-center gap-0.5 text-sm font-medium text-coral-500 hover:text-coral-600">{children}<ChevronRight className="size-4" /></Link>;
}

/** Label on the left, value on the right; never wraps the label. */
export function Fact({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <span className="shrink-0 text-sm text-muted">{label}</span>
      <span className={cn("min-w-0 truncate text-right text-[15px] text-navy-900", strong && "font-semibold")}>{value}</span>
    </div>
  );
}

const PAYMENT_LABEL: Record<string, string> = { PENDING: "Checking", COMPLETED: "Paid", PARTIAL: "Partial", FAILED: "Not received", REVERSED: "Reversed", REFUNDED: "Refunded", CANCELLED: "Cancelled" };
const PAYMENT_TONE: Record<string, "amber" | "green" | "red" | "gray" | "blue"> = { PENDING: "amber", COMPLETED: "green", PARTIAL: "amber", FAILED: "red", REVERSED: "gray", REFUNDED: "blue", CANCELLED: "gray" };

export function PaymentBadge({ status }: { status: string }) {
  return <Badge tone={PAYMENT_TONE[status] ?? "gray"}>{PAYMENT_LABEL[status] ?? status}</Badge>;
}

export function PaymentRow({ p }: { p: { id: string; reference: string; amount: number; paidAt: Date; badge: string; lease: { unit: { name: string } }; receipt: { number: string } | null } }) {
  return (
    <li>
      <Link href={`/portal/payments/${p.id}`} className="flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-lavender-100/70">
        <IconTile icon={CreditCard} tone={p.badge === "PENDING" ? "amber" : p.badge === "FAILED" ? "coral" : "green"} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium text-navy-900">{formatRWF(p.amount)}</span>
          <span className="block truncate text-xs text-muted">{formatDate(p.paidAt)} · {p.receipt?.number ?? p.reference}</span>
        </span>
        <PaymentBadge status={p.badge} />
      </Link>
    </li>
  );
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  plumbing: Droplets, electrical: Lightbulb, hvac: Wind, locks: KeyRound, appliance: Wrench, structural: Building2,
  cleaning: Sparkles, pest: Bug, painting: Paintbrush, other: Hammer,
};
export function categoryIcon(c: string) {
  return CATEGORY_ICONS[c] ?? Wrench;
}

export function RepairRow({ r }: { r: { id: string; code: string; title: string; category: string; status: string; reportedAt: Date; unit: { name: string } | null } }) {
  const tone: Tone = r.status === "COMPLETED" ? "green" : r.status === "REJECTED" ? "lavender" : r.status === "SUBMITTED" ? "coral" : "violet";
  return (
    <li>
      <Link href={`/portal/repairs/${r.id}`} className="flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-lavender-100/70">
        <IconTile icon={categoryIcon(r.category)} tone={tone} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium text-navy-900">{r.title}</span>
          <span className="block truncate text-xs text-muted">{r.code} · {formatDate(r.reportedAt)}{r.unit ? ` · ${r.unit.name}` : ""}</span>
        </span>
        <StatusBadge status={r.status === "SUBMITTED" ? "SUBMITTED_T" : r.status} />
      </Link>
    </li>
  );
}

export const FREQUENCY_LABEL: Record<string, string> = { MONTHLY: "month", QUARTERLY: "quarter", SEMI_ANNUAL: "6 months", ANNUAL: "year" };
