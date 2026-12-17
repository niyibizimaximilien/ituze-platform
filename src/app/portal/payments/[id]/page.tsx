import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, Printer, XCircle } from "lucide-react";
import { PortalScreen, Panel, Fact, PaymentBadge } from "@/components/portal/bits";
import { buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import { formatDate, formatRWF } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requireTenant } from "@/server/auth/current";
import { METHOD_LABELS, paymentBadge, type PaymentMethod } from "@/server/services/payments";
import { portalPayment } from "@/server/services/portal";

export const metadata = { title: "Payment" };

export default async function PortalPaymentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const ctx = await requireTenant();
  const { id } = await params;
  const sp = await searchParams;
  const d = await portalPayment(ctx, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!d) notFound();
  const p = d.payment;
  const badge = paymentBadge(p);
  const state = p.status === "PENDING"
    ? { icon: Clock, tone: "bg-warning-50 text-warning-600", title: "Waiting for confirmation", body: "Your manager checks that the money arrived. You'll get a notification and your receipt once it's confirmed." }
    : p.status === "COMPLETED"
      ? { icon: CheckCircle2, tone: "bg-success-50 text-success-700", title: "Payment confirmed", body: p.receipt ? `Receipt ${p.receipt.number}${p.receipt.voidedAt ? " (voided)" : ""}` : "Confirmed." }
      : { icon: XCircle, tone: "bg-danger-50 text-danger-600", title: p.status === "FAILED" ? "Payment not received" : "Payment reversed", body: p.reversalReason ?? "Message your manager if you think this is a mistake." };

  return (
    <PortalScreen title={formatRWF(p.amount)} mobileTitle="Payment Details" subtitle={`${p.reference} · ${formatDate(p.paidAt)}`} back="/portal/payments">
      {sp.sent && <Notice celebrate>Sent. Your manager will confirm the payment and your receipt will appear here.</Notice>}
      <div className="grid gap-4 lg:grid-cols-[1fr_360px] lg:gap-6">
        <div className="space-y-4">
          <div className={`flex items-start gap-3 rounded-3xl p-4 ${state.tone}`}>
            <state.icon className="mt-0.5 size-6 shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold">{state.title}</p>
              <p className="text-sm">{state.body}</p>
            </div>
          </div>
          <Panel title="Details">
            <div className="divide-y divide-lavender-200">
              <Fact label="Amount" value={formatRWF(p.amount)} strong />
              <Fact label="Status" value={<PaymentBadge status={badge} />} />
              <Fact label="Method" value={METHOD_LABELS[p.method as PaymentMethod] ?? p.method} />
              <Fact label="Transaction ID" value={p.transactionRef ?? "—"} />
              <Fact label="Date paid" value={formatDate(p.paidAt)} />
              <Fact label="Reference" value={p.reference} />
              <Fact label="Home" value={`${p.lease.unit.name} · ${p.lease.property.name}`} />
              {p.notes && <Fact label="Note" value={p.notes} />}
            </div>
          </Panel>
          {p.allocations.length > 0 && (
            <Panel title="What it paid for">
              <ul className="divide-y divide-lavender-200">
                {p.allocations.map((a) => (
                  <li key={a.schedule.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                    <span className="text-muted">{formatDate(a.schedule.periodStart)} to {formatDate(a.schedule.periodEnd)}</span>
                    <span className="font-medium text-navy-900">{formatRWF(a.amount)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          {p.receipt && !p.receipt.voidedAt && (
            <Panel title="Receipt">
              <p className="text-sm text-muted">Receipt {p.receipt.number}, issued {formatDate(p.receipt.issuedAt)}.</p>
              <Link href={`/receipts/${p.id}`} className={buttonClass("primary", "md", "mt-3 w-full")}><Printer className="size-5" /> View & Print Receipt</Link>
            </Panel>
          )}
          <Panel title="Your balance">
            <Fact label="Owed now" value={formatRWF(d.outstanding)} strong />
            <Fact label="Left on this lease" value={formatRWF(d.leaseRemaining)} />
          </Panel>
          {d.proofs.length > 0 && (
            <Panel title="Your screenshot">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {d.proofs.map((f) => <a key={f.id} href={`/files/${f.storageKey}`} target="_blank" rel="noreferrer"><img src={`/files/${f.storageKey}`} alt={f.fileName} className="max-h-64 w-full rounded-2xl object-cover" /></a>)}
            </Panel>
          )}
        </div>
      </div>
    </PortalScreen>
  );
}
