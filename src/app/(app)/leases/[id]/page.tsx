import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CalendarDays, CalendarX2, Coins, FileText, Home, ReceiptText, RefreshCw, ShieldCheck, SquarePen, Wallet } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge, type BadgeTone } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/misc";
import { StatCard } from "@/components/ui/stat";
import { ActionButton } from "@/components/forms/action-forms";
import { TerminateForm } from "@/components/forms/lease-forms";
import { kigaliToday } from "@/lib/dates";
import { formatDate, formatRWF } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getLease } from "@/server/services/leases";
import { METHOD_LABELS, type PaymentMethod } from "@/server/services/payments";
import { approveLeaseAction, terminateLeaseAction } from "../actions";

export const metadata = { title: "Lease Details" };

const FREQ: Record<string, string> = { MONTHLY: "Monthly", QUARTERLY: "Every 3 months", SEMI_ANNUAL: "Every 6 months", ANNUAL: "Yearly" };
const DEPOSIT: Record<string, string> = { NONE: "No deposit", HELD: "Refundable amount", PARTIALLY_REFUNDED: "Partly refunded", REFUNDED: "Refunded", FORFEITED: "Kept (forfeited)" };

type Search = { created?: string; renewed?: string; terminated?: string; saved?: string; approved?: string };

export default async function LeaseDetailsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const actor = await requireActor("leases.view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getLease(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { lease: l, display, owing, totals, schedules, daysLeft } = data;
  const can = (p: Parameters<typeof actor.permissions.has>[0]) => actor.permissions.has(p);
  const live = l.status === "ACTIVE";
  const canRenew = can("leases.manage") && !l.renewedTo && (l.status === "ACTIVE" || l.status === "EXPIRED");
  const canTerminate = can("leases.terminate") && (l.status === "ACTIVE" || l.status === "PENDING_APPROVAL");
  const canApprove = can("leases.approve") && (l.status === "PENDING_APPROVAL" || l.status === "DRAFT");
  const canEdit = can("leases.manage") && (l.status === "ACTIVE" || l.status === "PENDING_APPROVAL");
  const canPay = can("payments.record") && ["ACTIVE", "EXPIRED", "TERMINATED", "RENEWED"].includes(l.status);
  const renewal: { label: string; tone: BadgeTone } = l.renewedTo
    ? { label: "Renewed", tone: "blue" }
    : display === "EXPIRING_SOON" || display === "RENEWAL_DUE" || l.status === "EXPIRED" ? { label: "Renewable", tone: "green" }
    : live ? { label: daysLeft > 0 ? `In ${daysLeft} days` : "Ends today", tone: "gray" } : { label: "Closed", tone: "gray" };
  const today = kigaliToday().toISOString().slice(0, 10);

  const notices = (
    <>
      {sp.created && <Notice>Lease {l.code} created.{l.status === "ACTIVE" ? " The rent schedule is set and the unit is occupied." : " It is waiting for approval; the unit is held as Reserved."}</Notice>}
      {sp.renewed && <Notice>Lease renewed. This is the new lease, {l.code}, starting {formatDate(l.startDate)}.</Notice>}
      {sp.terminated && <Notice>Lease terminated. The unit is vacant again.</Notice>}
      {sp.saved && <Notice>Changes saved.</Notice>}
      {sp.approved && <Notice>Lease approved and active. The rent schedule is set.</Notice>}
    </>
  );

  const actions = (
    <div className="space-y-3">
      {canApprove && <ActionButton action={approveLeaseAction.bind(null, l.id)} label="Approve Lease" />}
      {canPay && <ButtonLink href={`/payments/new?lease=${l.id}`} variant={canApprove ? "secondary" : "primary"} size="lg" icon={<Wallet className="size-5" />}>Record Payment</ButtonLink>}
      {canRenew && <ButtonLink href={`/leases/${l.id}/renew`} size="lg" variant={canPay ? "outline" : "primary"} arrow>Renew Lease</ButtonLink>}
      {l.renewedTo && <ButtonLink href={`/leases/${l.renewedTo.id}`} size="lg" variant="secondary" arrow>Open renewal {l.renewedTo.code}</ButtonLink>}
      {l.renewedFrom && <ButtonLink href={`/leases/${l.renewedFrom.id}`} size="lg" variant="ghost">Previous lease {l.renewedFrom.code}</ButtonLink>}
      {canTerminate && (
        <details className="rounded-3xl bg-lavender-100/70 px-5 py-4" open={false}>
          <summary className="cursor-pointer list-none text-[15px] font-medium text-danger-600">End this lease early…</summary>
          <div className="mt-4"><TerminateForm action={terminateLeaseAction.bind(null, l.id)} today={today} hasDeposit={l.depositAmount > 0} /></div>
        </details>
      )}
    </div>
  );

  const scheduleTable = (
    <table className="w-full text-sm">
      <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Period</th><th className="pb-3 font-normal">Due</th><th className="pb-3 font-normal">Amount</th><th className="pb-3 font-normal">Paid</th><th className="pb-3 font-normal">Status</th></tr></thead>
      <tbody>
        {schedules.map((s) => (
          <tr key={s.id} className="border-t border-lavender-200">
            <td className="py-2.5 text-navy-900">{formatDate(s.periodStart)} – {formatDate(s.periodEnd)}</td>
            <td className="py-2.5 text-muted">{formatDate(s.dueDate)}</td>
            <td className="py-2.5 text-navy-900">{formatRWF(s.amountDue)}</td>
            <td className="py-2.5 text-muted">{formatRWF(s.amountPaid)}</td>
            <td className="py-2.5"><StatusBadge status={s.live} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <Screen
      title={`Lease ${l.code}`}
      mobileTitle="Lease Details"
      subtitle={`${l.tenant.fullName} · ${l.property.name} · Unit ${l.unit.name}`}
      back="/leases"
      mobileSearch={false}
      mobileAction={canEdit ? <Link href={`/leases/${l.id}/edit`} aria-label="Edit lease" className="rounded-full p-1.5 hover:bg-white/10"><SquarePen className="size-6" strokeWidth={1.75} /></Link> : undefined}
      actions={<>{canEdit && <ButtonLink href={`/leases/${l.id}/edit`} variant="secondary" icon={<SquarePen className="size-4" />}>Edit terms</ButtonLink>}<StatusBadge status={display} className="px-4 py-2 text-sm" /></>}
    >
      {notices}

      {/* ── Phone (mockup 17) ── */}
      <div className="lg:hidden">
        <Link href={`/tenants/${l.tenant.id}`} className="flex items-center gap-5">
          <Avatar name={l.tenant.fullName} src={l.tenant.photoUrl} size={112} className="rounded-[1.75rem]" />
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold text-navy-900">{l.tenant.fullName}</h2>
            <p className="mt-2 flex items-center gap-2 text-[17px] text-muted"><Home className="size-5 shrink-0" strokeWidth={1.5} />Unit {l.unit.name}</p>
            <p className="mt-1.5 flex items-center gap-2 text-[17px] text-muted"><Building2 className="size-5 shrink-0" strokeWidth={1.5} /><span className="truncate">{l.property.name}</span></p>
          </div>
        </Link>
        <div className="mt-6 space-y-3">
          <Row icon={Coins} tone="coral" title="Monthly Rent" caption={FREQ[l.paymentFrequency] === "Monthly" ? "Per month" : `Paid ${FREQ[l.paymentFrequency].toLowerCase()}`} value={formatRWF(l.rentAmount)} />
          <Row icon={ShieldCheck} tone="amber" title="Security Deposit" caption={DEPOSIT[l.depositStatus]} value={l.depositAmount ? formatRWF(l.depositAmount) : "—"} />
          <Row icon={CalendarDays} tone="violet" title="Lease Start Date" caption="Contract effective from" value={formatDate(l.startDate)} />
          <Row icon={CalendarX2} tone="blue" title="Lease End Date" caption={l.status === "TERMINATED" ? "Terminated" : "Contract ends on"} value={formatDate(l.moveOutDate && l.status === "TERMINATED" ? l.moveOutDate : l.endDate)} />
          <Row icon={RefreshCw} tone="green" title="Renewal Status" caption="Lease renewal status" value={<Badge tone={renewal.tone} className="text-sm">{renewal.label}</Badge>} />
          {(owing > 0 || live) && <Row icon={Wallet} tone="coral" title="Rent Owed Now" caption={owing > 0 ? "Due and unpaid" : "All due rent is paid"} value={<span className={owing > 0 ? "text-danger-600" : "text-success-700"}>{formatRWF(owing)}</span>} />}
        </div>
        <div className="mt-5 flex gap-4 rounded-3xl bg-coral-50 px-4 py-4">
          <IconTile icon={FileText} tone="coral" size="lg" className="self-start" />
          <div className="min-w-0">
            <p className="text-lg font-semibold text-navy-900">Lease Terms &amp; Notes</p>
            <p className="text-[15px] whitespace-pre-line text-muted">{l.terms || "No terms written yet."}</p>
            {l.terminationReason && <p className="mt-2 text-[15px] text-danger-600">Ended: {l.terminationReason}</p>}
          </div>
        </div>
        <div className="mt-6">{actions}</div>
        {schedules.length > 0 && (
          <details className="mt-6 rounded-3xl bg-white/70 p-4">
            <summary className="cursor-pointer list-none font-semibold text-navy-900">Rent schedule ({schedules.length} periods)</summary>
            <ul className="mt-3 divide-y divide-lavender-200">
              {schedules.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span><span className="block text-navy-900">{formatDate(s.dueDate)}</span><span className="text-muted">{formatRWF(s.amountPaid)} of {formatRWF(s.amountDue)}</span></span>
                  <StatusBadge status={s.live} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:grid lg:grid-cols-[340px_1fr] lg:gap-6">
        <div className="space-y-6 self-start">
          <Card>
            <Link href={`/tenants/${l.tenant.id}`} className="flex flex-col items-center text-center hover:opacity-90">
              <Avatar name={l.tenant.fullName} src={l.tenant.photoUrl} size={112} className="rounded-[1.75rem]" />
              <h2 className="mt-4 text-xl font-semibold text-navy-900">{l.tenant.fullName}</h2>
            </Link>
            <p className="text-center text-sm text-muted"><Link href={`/units/${l.unit.id}`} className="hover:text-coral-600">{l.property.name} · Unit {l.unit.name}</Link></p>
            <dl className="mt-6 space-y-3 text-sm">
              <Fact label="Lease">{l.code}</Fact>
              <Fact label="Rent paid">{FREQ[l.paymentFrequency]}</Fact>
              <Fact label="Grace days">{l.gracePeriodDays}</Fact>
              <Fact label="Occupants">{l.occupants}</Fact>
              <Fact label="Deposit">{l.depositAmount ? `${formatRWF(l.depositAmount)} · ${DEPOSIT[l.depositStatus]}` : "None"}</Fact>
              <Fact label="Renewal"><Badge tone={renewal.tone}>{renewal.label}</Badge></Fact>
              {l.terminationReason && <Fact label="Ended">{formatDate(l.moveOutDate)} · {l.terminationReason}</Fact>}
            </dl>
            <div className="mt-6 border-t border-lavender-200 pt-5">{actions}</div>
          </Card>
        </div>
        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-2 gap-4 2xl:grid-cols-4">
            <StatCard icon={Coins} tone="coral" label="Monthly rent" value={formatRWF(l.rentAmount)} caption={FREQ[l.paymentFrequency]} />
            <StatCard icon={CalendarDays} tone="violet" label="Lease period" value={formatDate(l.startDate)} caption={`to ${formatDate(l.endDate)}`} />
            <StatCard icon={Wallet} tone="green" label="Paid on this lease" value={formatRWF(totals.paid)} caption={`of ${formatRWF(totals.due)} scheduled`} />
            <StatCard icon={ReceiptText} tone="amber" label="Owed now" value={formatRWF(owing)} caption={owing ? "Due and unpaid" : "Nothing due"} highlight={owing > 0} />
          </div>
          <Card>
            <CardHeader title="Lease Terms & Notes" />
            <p className="text-[15px] whitespace-pre-line text-muted">{l.terms || "No terms written yet."}</p>
          </Card>
          <div className="grid gap-6 2xl:grid-cols-[1.4fr_1fr]">
            <Card className="min-w-0">
              <CardHeader title="Rent schedule" action={<span className="text-sm text-muted">{schedules.length} periods</span>} />
              {schedules.length === 0 ? <p className="py-6 text-center text-muted">The schedule is written when the lease is approved.</p> : <div className="max-h-[520px] overflow-y-auto">{scheduleTable}</div>}
            </Card>
            <Card className="min-w-0">
              <CardHeader title="Payments" action={canPay && <Link href={`/payments/new?lease=${l.id}`} className="text-sm font-medium text-coral-600">Record</Link>} />
              {l.payments.length === 0 ? <p className="py-6 text-center text-muted">No payments yet.</p> : (
                <ul className="divide-y divide-lavender-200">
                  {l.payments.map((p) => (
                    <li key={p.id}>
                      <Link href={`/payments/${p.id}`} className="flex items-center justify-between gap-3 py-3 hover:opacity-80">
                        <span><span className="block font-medium text-navy-900">{formatRWF(p.amount)}</span><span className="text-xs text-muted">{formatDate(p.paidAt)} · {METHOD_LABELS[p.method as PaymentMethod]}</span></span>
                        <StatusBadge status={p.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </div>
    </Screen>
  );
}

function Row({ icon, tone, title, caption, value }: { icon: typeof Coins; tone: Tone; title: string; caption: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-4 py-3.5">
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-semibold text-navy-900">{title}</p>
        <p className="truncate text-sm text-muted">{caption}</p>
      </div>
      <div className="shrink-0 text-right text-lg font-semibold whitespace-nowrap text-navy-900">{value}</div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 font-medium break-words text-navy-900">{children}</dd>
    </div>
  );
}
