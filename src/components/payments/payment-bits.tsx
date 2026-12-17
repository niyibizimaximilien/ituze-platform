import Link from "next/link";
import { Check, Clock } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge, STATUS_BADGES } from "@/components/ui/badge";
import type { TabItem } from "@/components/ui/tabs";
import { formatDate, formatRWF } from "@/lib/format";

export function paymentTabs(active: "overview" | "due" | "history"): TabItem[] {
  return [
    { label: "Overview", href: "/payments", active: active === "overview" },
    { label: "Due", href: "/payments/due", active: active === "due" },
    { label: "History", href: "/payments/history", active: active === "history" },
  ];
}

/** Status pill with the tick / clock glyph used in Transaction History. */
export function PayBadge({ status, className }: { status: string; className?: string }) {
  const s = STATUS_BADGES[status] ?? { label: status, tone: "gray" as const };
  return (
    <Badge tone={s.tone} className={className}>
      {s.label}
      {status === "COMPLETED" || status === "PAID" ? <Check className="size-3.5" /> : status === "PENDING" || status === "PARTIAL" || status === "DUE" || status === "OVERDUE" ? <Clock className="size-3.5" /> : null}
    </Badge>
  );
}

export type PaymentRowData = {
  id: string; amount: number; paidAt: Date; status: string;
  tenant: { fullName: string; photoUrl: string | null };
  lease: { unit: { name: string }; property: { name: string } };
};

/** Phone list row (Recent Payments / Transaction History). */
export function PaymentRow({ p, badge, variant = "card" }: { p: PaymentRowData; badge: string; variant?: "card" | "plain" }) {
  const reversed = p.status === "REVERSED" || p.status === "FAILED";
  if (variant === "plain") {
    return (
      <Link href={`/payments/${p.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
        <Avatar name={p.tenant.fullName} src={p.tenant.photoUrl} size={48} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold text-navy-900">{p.tenant.fullName}</span>
          <span className="block text-[15px] text-muted">{formatDate(p.paidAt)}</span>
        </span>
        <Badge tone={reversed ? "gray" : p.status === "PENDING" ? "amber" : "green"} className={`px-3 py-1.5 text-[15px] ${reversed ? "line-through" : ""}`}>+{formatRWF(p.amount)}</Badge>
      </Link>
    );
  }
  return (
    <Link href={`/payments/${p.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
      <Avatar name={p.tenant.fullName} src={p.tenant.photoUrl} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-semibold text-navy-900">{p.tenant.fullName}</span>
        <span className="block truncate text-[15px] text-muted">Unit {p.lease.unit.name} · {p.lease.property.name}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className={`block text-lg font-semibold text-navy-900 ${reversed ? "line-through opacity-60" : ""}`}>{formatRWF(p.amount)}</span>
        <PayBadge status={badge} className="mt-1" />
      </span>
    </Link>
  );
}
