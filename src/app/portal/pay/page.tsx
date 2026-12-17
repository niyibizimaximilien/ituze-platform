import { CopyButton } from "@/components/feedback/copy-button";
import { Building2, Info, Smartphone } from "lucide-react";
import { PortalScreen, Panel, Fact } from "@/components/portal/bits";
import { PayForm } from "@/components/portal/forms";
import { EmptyState } from "@/components/ui/misc";
import { IconTile } from "@/components/ui/icon-tile";
import { formatRWF } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { requireTenant } from "@/server/auth/current";
import { payOptions } from "@/server/services/portal";
import { submitPaymentAction } from "../actions";

export const metadata = { title: "Pay Rent" };

export default async function PayPage() {
  const ctx = await requireTenant();
  const { payTo, orgName, leases } = await payOptions(ctx);
  const hasMomo = !!(payTo.momoCode || payTo.momoNumber);
  const hasBank = !!payTo.bankAccountNumber;
  const owed = leases.reduce((s, l) => s + l.owedNow, 0);

  const howTo = (
    <Panel title="Where to send money">
      {!hasMomo && !hasBank && <p className="text-sm text-muted">{orgName} hasn&apos;t added payment details yet. Message them to ask how to pay.</p>}
      {hasMomo && (
        <div className="flex items-start gap-3 py-2">
          <IconTile icon={Smartphone} tone="amber" size="sm" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-navy-900">Mobile Money</p>
            {payTo.momoCode && <p className="text-muted">MoMo Pay code: <span className="font-semibold text-navy-900">{payTo.momoCode}</span><CopyButton value={payTo.momoCode} hideLabel label="Copy MoMo Pay code" toastTitle="MoMo Pay code copied" className="ml-1.5 inline-flex size-8 items-center justify-center rounded-full align-middle text-navy-700 hover:bg-lavender-200" /></p>}
            {payTo.momoCode && <p className="text-xs text-muted">Dial *182*8*1*{payTo.momoCode}# and follow the steps.</p>}
            {payTo.momoNumber && <p className="text-muted">Send to: <span className="font-semibold text-navy-900">{formatPhone(payTo.momoNumber)}</span>{payTo.momoName ? ` (${payTo.momoName})` : ""}<CopyButton value={payTo.momoNumber} hideLabel label="Copy MoMo number" toastTitle="MoMo number copied" className="ml-1.5 inline-flex size-8 items-center justify-center rounded-full align-middle text-navy-700 hover:bg-lavender-200" /></p>}
          </div>
        </div>
      )}
      {hasBank && (
        <div className="flex items-start gap-3 py-2">
          <IconTile icon={Building2} tone="navy" size="sm" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-navy-900">Bank transfer</p>
            <p className="text-muted">{payTo.bankName}</p>
            <p className="font-semibold break-all text-navy-900">{payTo.bankAccountNumber}<CopyButton value={payTo.bankAccountNumber!} hideLabel label="Copy account number" toastTitle="Account number copied" className="ml-1.5 inline-flex size-8 items-center justify-center rounded-full align-middle text-navy-700 hover:bg-lavender-200" /></p>
            {payTo.bankAccountName && <p className="text-muted">{payTo.bankAccountName}</p>}
          </div>
        </div>
      )}
      {payTo.receiptNote && <p className="mt-2 flex gap-2 rounded-2xl bg-lavender-100 p-3 text-sm text-navy-900"><Info className="mt-0.5 size-4 shrink-0" />{payTo.receiptNote}</p>}
    </Panel>
  );

  return (
    <PortalScreen title="Pay Rent" subtitle="Pay with MoMo or bank, then tell us the transaction ID." back="/portal">
      {!leases.length || leases.every((l) => l.leaseRemaining === 0) ? (
        <EmptyState icon={Smartphone} title={leases.length ? "You're paid up" : "Nothing to pay"} body={leases.length ? "All the rent scheduled on your lease is paid. Nothing to send right now." : "You have no lease with rent to pay. Message your property manager if this looks wrong."} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_400px] lg:gap-6">
          <div className="space-y-4 lg:order-2">
            <section className="rounded-3xl bg-linear-to-br from-navy-900 via-navy-800 to-[#3b2f7a] p-5 text-white shadow-card">
              <p className="text-sm text-lavender-200">{owed ? "Due now" : "Nothing due right now"}</p>
              <p className="mt-1 text-[28px] leading-tight font-semibold">{formatRWF(owed || leases[0].next?.balance || 0)}</p>
              {!owed && leases[0].next && <p className="text-sm text-lavender-200">Next rent. You can pay ahead.</p>}
            </section>
            {howTo}
          </div>
          <Panel title="1. Pay  ·  2. Tell us here" className="lg:order-1">
            <ol className="mb-5 space-y-1 text-sm text-muted">
              <li>1. Send the money with MoMo or your bank.</li>
              <li>2. Copy the transaction ID from the SMS and fill in this form.</li>
              <li>3. Your manager confirms it and your receipt appears in Payments.</li>
            </ol>
            <PayForm action={submitPaymentAction} leases={leases} hasMomo={hasMomo || !hasBank} />
            {leases.length === 1 && (
              <div className="mt-5 divide-y divide-lavender-200 border-t border-lavender-200 pt-2">
                <Fact label="Paying for" value={`${leases[0].unit} · ${leases[0].property}`} />
                <Fact label="Left on this lease" value={formatRWF(leases[0].leaseRemaining)} />
              </div>
            )}
          </Panel>
        </div>
      )}
    </PortalScreen>
  );
}
