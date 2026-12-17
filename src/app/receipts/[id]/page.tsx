import { readSettings } from "@/server/services/settings";
import { notFound, redirect } from "next/navigation";
import { Wordmark } from "@/components/brand/logo";
import { PrintButton } from "@/components/payments/receipt-share";
import { formatDate, formatRWF } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { NotFoundError } from "@/server/auth/context";
import { getActor, isTenantActor, requireTenantOrNull } from "@/server/auth/current";
import { portalPayment } from "@/server/services/portal";
import { getPayment, METHOD_LABELS } from "@/server/services/payments";

export const metadata = { title: "Receipt" };

/** Printable A4/A5 receipt, outside the app shell so it prints clean. */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  const { id } = await params;
  if (!actor) redirect(`/login?next=/receipts/${id}`);
  const tenant = isTenantActor(actor) ? await requireTenantOrNull() : null;
  if (!tenant && !actor.permissions.has("payments.view")) redirect("/no-access");
  const data = await (tenant ? portalPayment(tenant, id) : getPayment(actor, id)).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data || !data.payment.receipt) notFound();
  const { payment: p, outstanding, org, recordedBy } = data;
  const pay = readSettings(org?.settings).payment;
  const momo = [pay.momoCode && `MoMo Pay code ${pay.momoCode}`, pay.momoNumber && `${formatPhone(pay.momoNumber)}${pay.momoName ? ` (${pay.momoName})` : ""}`].filter(Boolean).join(" · ");
  const bank = pay.bankAccountNumber ? [pay.bankName, pay.bankAccountNumber, pay.bankAccountName].filter(Boolean).join(" · ") : "";
  const payTo = momo || bank || pay.receiptNote ? { momo, bank, note: pay.receiptNote } : null;
  const r = p.receipt!;
  return (
    <main className="min-h-dvh bg-lavender-100 px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-2xl justify-end print:hidden"><PrintButton /></div>
      <article className="relative mx-auto max-w-2xl overflow-hidden rounded-3xl bg-white p-8 shadow-card print:rounded-none print:shadow-none">
        {r.voidedAt && <p className="absolute top-10 right-[-60px] rotate-30 bg-danger-600 px-20 py-1 text-lg font-bold tracking-widest text-white">VOID</p>}
        <header className="flex items-start justify-between gap-6 border-b border-lavender-200 pb-6">
          <div>
            <Wordmark tone="dark" />
            <p className="mt-3 font-semibold text-navy-900">{org?.name}</p>
            {org?.address && <p className="text-sm text-muted">{org.address}</p>}
            <p className="text-sm text-muted">{[org?.phone && formatPhone(org.phone), org?.email].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-navy-900">RECEIPT</p>
            <p className="mt-1 font-medium text-navy-900">{r.number}</p>
            <p className="text-sm text-muted">Issued {formatDate(r.issuedAt)}</p>
          </div>
        </header>
        <section className="grid grid-cols-2 gap-6 py-6 text-sm">
          <div>
            <p className="text-muted">Received from</p>
            <p className="text-lg font-semibold text-navy-900">{p.tenant.fullName}</p>
            <p className="text-muted">{formatPhone(p.tenant.phone)}</p>
          </div>
          <div>
            <p className="text-muted">For</p>
            <p className="font-semibold text-navy-900">{p.lease.property.name}, Unit {p.lease.unit.name}</p>
            <p className="text-muted">Lease {p.lease.code}</p>
          </div>
        </section>
        <table className="w-full text-sm">
          <thead><tr className="border-y border-lavender-200 text-left text-muted"><th className="py-2 font-normal">Rent period</th><th className="py-2 text-right font-normal">Amount</th></tr></thead>
          <tbody>
            {p.allocations.map((a) => (
              <tr key={a.schedule.id} className="border-b border-lavender-100"><td className="py-2 text-navy-900">{formatDate(a.schedule.periodStart)} – {formatDate(a.schedule.periodEnd)}</td><td className="py-2 text-right text-navy-900">{formatRWF(a.amount)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr><td className="pt-4 text-lg font-semibold text-navy-900">Total received</td><td className="pt-4 text-right text-lg font-semibold text-navy-900">{formatRWF(p.amount)}</td></tr></tfoot>
        </table>
        <dl className="mt-6 grid grid-cols-2 gap-3 rounded-2xl bg-lavender-100/70 p-4 text-sm">
          <div><dt className="text-muted">Payment date</dt><dd className="font-medium text-navy-900">{formatDate(p.paidAt)}</dd></div>
          <div><dt className="text-muted">Method</dt><dd className="font-medium text-navy-900">{METHOD_LABELS[p.method]}{p.transactionRef ? ` · ${p.transactionRef}` : ""}</dd></div>
          <div><dt className="text-muted">Payment reference</dt><dd className="font-medium text-navy-900">{p.reference}</dd></div>
          <div><dt className="text-muted">Balance still due</dt><dd className="font-medium text-navy-900">{formatRWF(outstanding)}</dd></div>
        </dl>
        {payTo && (
          <div className="mt-4 rounded-2xl border border-lavender-200 p-4 text-sm">
            <p className="font-medium text-navy-900">How to pay rent</p>
            {payTo.momo && <p className="text-muted">Mobile money: {payTo.momo}</p>}
            {payTo.bank && <p className="text-muted">Bank: {payTo.bank}</p>}
            {payTo.note && <p className="mt-1 text-muted">{payTo.note}</p>}
          </div>
        )}
        <footer className="mt-8 flex items-end justify-between text-xs text-muted">
          <p>Received by {recordedBy ?? org?.name}. Thank you for your payment.</p>
          <p>Generated by Ituze</p>
        </footer>
      </article>
    </main>
  );
}
