import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronRight, Coins, CreditCard, Hash, Home, NotebookText, ReceiptText, ShieldCheck } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader } from "@/components/ui/card";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/misc";
import { ActionButton, ReasonForm } from "@/components/forms/action-forms";
import { PayBadge } from "@/components/payments/payment-bits";
import { ReceiptShare } from "@/components/payments/receipt-share";
import { formatDate, formatRWF } from "@/lib/format";
import { receiptText } from "@/lib/reminders";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getPayment, METHOD_LABELS, paymentBadge } from "@/server/services/payments";
import { rejectPaymentAction, reversePaymentAction, verifyPaymentAction } from "../actions";

export const metadata = { title: "Payment Details" };

type Search = { recorded?: string; verified?: string; rejected?: string; reversed?: string };
const dt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kigali" });

export default async function PaymentDetailsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const actor = await requireActor("payments.view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getPayment(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { payment: p, outstanding, recordedBy, verifiedBy, reversedBy, org } = data;
  const canVerify = actor.permissions.has("payments.verify");
  const badge = paymentBadge(p);
  const periods = p.allocations.length
    ? p.allocations.map((a) => `${formatDate(a.schedule.periodStart)} – ${formatDate(a.schedule.periodEnd)}`)
    : [p.status === "PENDING" ? "Applied when verified" : "Not applied"];
  const receipt = p.receipt && !p.receipt.voidedAt ? p.receipt : null;
  const share = receipt && (
    <ReceiptShare
      paymentId={p.id}
      phone={p.tenant.phone}
      text={receiptText({ tenantName: p.tenant.fullName, amount: p.amount, unit: p.lease.unit.name, property: p.lease.property.name, paidAt: p.paidAt, receiptNo: receipt.number, balance: outstanding, orgName: org?.name })}
      sentNote={receipt.sentAt ? `Last sent ${dt.format(receipt.sentAt)}${receipt.sentTo ? ` · ${receipt.sentTo}` : ""}` : null}
    />
  );
  const manage = canVerify && (
    <div className="space-y-3">
      {p.status === "PENDING" && (
        <>
          <ActionButton action={verifyPaymentAction.bind(null, p.id)} label="Verify Payment" icon={<ShieldCheck className="size-5" />} />
          <ReasonForm action={rejectPaymentAction.bind(null, p.id)} summary="Money never arrived? Reject…" label="Reject Payment" placeholder="e.g. No MoMo transaction with this ID" />
        </>
      )}
      {p.status === "COMPLETED" && (
        <ReasonForm action={reversePaymentAction.bind(null, p.id)} summary="Recorded in error? Reverse…" label="Reverse Payment" placeholder="e.g. Recorded on the wrong tenant" help="The rent it paid becomes owed again and the receipt is voided. The payment stays on record." />
      )}
    </div>
  );
  const notices = (
    <>
      {sp.recorded && <Notice celebrate={p.status === "COMPLETED"}>{p.status === "COMPLETED" ? `Payment saved and applied to the rent schedule. Receipt ${p.receipt?.number} issued.` : "Payment saved as Pending. A finance manager needs to verify it."}</Notice>}
      {sp.verified && <Notice celebrate>Payment verified and applied. Receipt {p.receipt?.number} issued.</Notice>}
      {sp.rejected && <Notice tone="info">Payment rejected.</Notice>}
      {sp.reversed && <Notice tone="info">Payment reversed. The rent it covered is owed again.</Notice>}
    </>
  );
  const proof = p.documents.length > 0 && (
    <Card>
      <CardHeader title="Tenant's proof of payment" />
      <p className="mb-3 text-sm text-muted">Sent by the tenant from their account. Check it against your MoMo or bank statement before verifying.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.documents.map((f) => <a key={f.id} href={`/files/${f.storageKey}`} target="_blank" rel="noreferrer"><img src={`/files/${f.storageKey}`} alt={f.fileName} className="max-h-72 w-full rounded-2xl object-contain bg-lavender-100" /></a>)}
    </Card>
  );
  const facts: [typeof Coins, Tone, string, React.ReactNode][] = [
    [Coins, "coral", "Payment Amount", <span key="a" className={`text-xl font-semibold text-navy-900 ${p.status === "REVERSED" ? "line-through" : ""}`}>{formatRWF(p.amount)}</span>],
    [CalendarDays, "violet", "Payment Date", formatDate(p.paidAt)],
    [CreditCard, "blue", "Payment Method", METHOD_LABELS[p.method]],
    [ReceiptText, "amber", "Receipt Number", p.receipt ? <span key="r" className={p.receipt.voidedAt ? "line-through" : ""}>{p.receipt.number}</span> : "Issued when verified"],
  ];

  return (
    <Screen title={`Payment ${p.reference}`} mobileTitle="Payment Details" subtitle={`${p.tenant.fullName} · ${p.lease.property.name} · Unit ${p.lease.unit.name}`} back="/payments" mobileSearch={false}
      actions={<PayBadge status={badge} className="px-4 py-2 text-sm" />}>
      {notices}

      {/* ── Phone (mockup 14) ── */}
      <div className="lg:hidden">
        <div className="rounded-3xl bg-lavender-100/80 p-4">
          <div className="flex items-center gap-4 border-b border-lavender-200 pb-4">
            <Avatar name={p.tenant.fullName} src={p.tenant.photoUrl} size={64} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xl font-semibold text-navy-900">{p.tenant.fullName}</p>
              <p className="mt-1 flex items-center gap-2 text-muted"><Home className="size-4" />Unit {p.lease.unit.name}</p>
            </div>
            <PayBadge status={badge} className="text-sm" />
          </div>
          <ul className="divide-y divide-lavender-200">
            {facts.map(([icon, tone, label, value]) => (
              <li key={label} className="flex items-center gap-4 py-2.5">
                <IconTile icon={icon} tone={tone} size="sm" />
                <span className="shrink-0 font-medium whitespace-nowrap text-navy-900">{label}</span>
                <span className="min-w-0 flex-1 truncate text-right text-muted">{value}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-4 space-y-3">
          <Link href={`/leases/${p.lease.id}`} className="flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-4 py-3.5">
            <IconTile icon={Home} tone="violet" />
            <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold text-navy-900">Property</span><span className="block truncate text-sm text-muted">{p.lease.property.name}</span></span>
            <ChevronRight className="size-5 text-subtle" />
          </Link>
          <Box icon={CalendarDays} tone="green" title="Billing Period" caption={periods.join(", ")} />
          <Box icon={Coins} tone="coral" title="Outstanding Balance" caption="Due now" value={<span className={`rounded-2xl px-3 py-1.5 text-lg font-semibold ${outstanding ? "bg-coral-100 text-danger-600" : "bg-success-50 text-success-700"}`}>{formatRWF(outstanding)}</span>} />
          <Box icon={NotebookText} tone="amber" title="Notes" caption={p.notes || (p.reversalReason ? `Reason: ${p.reversalReason}` : "No notes.")} />
        </div>
        <div className="mt-6 space-y-4">{share}{manage}{proof}</div>
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:grid lg:grid-cols-[1fr_360px] lg:gap-6">
        <div className="min-w-0 space-y-6">
          <Card>
            <div className="flex items-center gap-5">
              <Avatar name={p.tenant.fullName} src={p.tenant.photoUrl} size={72} />
              <div className="min-w-0 flex-1">
                <Link href={`/tenants/${p.tenant.id}`} className="text-xl font-semibold text-navy-900 hover:text-coral-600">{p.tenant.fullName}</Link>
                <p className="text-sm text-muted"><Link href={`/leases/${p.lease.id}`} className="hover:text-coral-600">{p.lease.property.name} · Unit {p.lease.unit.name} · {p.lease.code}</Link></p>
              </div>
              <p className={`text-3xl font-semibold text-navy-900 ${p.status === "REVERSED" ? "line-through opacity-60" : ""}`}>{formatRWF(p.amount)}</p>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 text-sm 2xl:grid-cols-3">
              <Fact icon={CalendarDays} label="Payment date">{formatDate(p.paidAt)}</Fact>
              <Fact icon={CreditCard} label="Method">{METHOD_LABELS[p.method]}</Fact>
              <Fact icon={Hash} label="Transaction ID">{p.transactionRef ?? "—"}</Fact>
              <Fact icon={ReceiptText} label="Receipt">{p.receipt ? `${p.receipt.number}${p.receipt.voidedAt ? " (voided)" : ""}` : "Issued when verified"}</Fact>
              <Fact icon={Coins} label="Outstanding now">{formatRWF(outstanding)}</Fact>
              <Fact icon={NotebookText} label="Notes">{p.notes ?? "—"}</Fact>
            </dl>
          </Card>
          <Card>
            <CardHeader title="Applied to rent periods" />
            {p.allocations.length === 0 ? <p className="py-4 text-muted">{p.status === "PENDING" ? "This payment is applied to the rent schedule once it is verified." : "This payment was not applied to any rent."}</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Period</th><th className="pb-3 font-normal">Due</th><th className="pb-3 font-normal">Rent</th><th className="pb-3 font-normal">From this payment</th><th className="pb-3 font-normal">Period paid so far</th></tr></thead>
                <tbody>
                  {p.allocations.map((a) => (
                    <tr key={a.schedule.id} className="border-t border-lavender-200">
                      <td className="py-2.5 text-navy-900">{formatDate(a.schedule.periodStart)} – {formatDate(a.schedule.periodEnd)}</td>
                      <td className="py-2.5 text-muted">{formatDate(a.schedule.dueDate)}</td>
                      <td className="py-2.5 text-navy-900">{formatRWF(a.schedule.amountDue)}</td>
                      <td className="py-2.5 font-semibold text-navy-900">{formatRWF(a.amount)}</td>
                      <td className="py-2.5 text-muted">{formatRWF(a.schedule.amountPaid)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <Card>
            <CardHeader title="Record trail" />
            <ul className="space-y-2 text-sm text-muted">
              <li>Recorded {dt.format(p.createdAt)}{recordedBy ? ` by ${recordedBy}` : ""}.</li>
              {p.verifiedAt && <li>Verified {dt.format(p.verifiedAt)}{verifiedBy ? ` by ${verifiedBy}` : ""}.</li>}
              {p.reversedAt && <li className="text-danger-600">{p.status === "FAILED" ? "Rejected" : "Reversed"} {dt.format(p.reversedAt)}{reversedBy ? ` by ${reversedBy}` : ""}: {p.reversalReason}</li>}
              {p.receipt?.sentAt && <li>Receipt sent {dt.format(p.receipt.sentAt)}{p.receipt.sentTo ? ` (${p.receipt.sentTo})` : ""}.</li>}
            </ul>
          </Card>
        </div>
        <div className="space-y-4 self-start">
          {share && <Card><CardHeader title="Receipt" />{share}</Card>}
          {manage && <Card><CardHeader title="Verification" />{manage}</Card>}
          {proof}
        </div>
      </div>
    </Screen>
  );
}

function Box({ icon, tone, title, caption, value }: { icon: typeof Coins; tone: Tone; title: string; caption: string; value?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-4 py-3.5">
      <IconTile icon={icon} tone={tone} />
      <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold text-navy-900">{title}</span><span className="block truncate text-sm text-muted">{caption}</span></span>
      {value}
    </div>
  );
}

function Fact({ icon: Icon, label, children }: { icon: typeof Coins; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-lavender-600" />
      <div><dt className="text-muted">{label}</dt><dd className="font-medium break-words text-navy-900">{children}</dd></div>
    </div>
  );
}
