import { CreditCard, Wallet } from "lucide-react";
import { PortalScreen, Panel, PaymentRow } from "@/components/portal/bits";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Fab } from "@/components/ui/misc";
import { formatRWF } from "@/lib/format";
import { requireTenant } from "@/server/auth/current";
import { portalPayments } from "@/server/services/portal";

export const metadata = { title: "Payments" };

export default async function PortalPaymentsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const ctx = await requireTenant();
  const sp = await searchParams;
  const filter = sp.show === "pending" ? "pending" : sp.show === "paid" ? "completed" : undefined;
  const { rows, paidTotal, paidCount, count } = await portalPayments(ctx, filter);
  const tabs = [
    { label: "All", href: "/portal/payments", active: !filter },
    { label: "Checking", href: "/portal/payments?show=pending", active: filter === "pending" },
    { label: "Paid", href: "/portal/payments?show=paid", active: filter === "completed" },
  ];
  const pay = <ButtonLink href="/portal/pay" icon={<Wallet className="size-5" />}>Pay Rent</ButtonLink>;
  return (
    <PortalScreen title="Payments" subtitle="Every payment you made, with its receipt." tabs={tabs} actions={pay}>
      <div className="grid gap-4 lg:grid-cols-[1fr_320px] lg:gap-6">
        <div className="space-y-4 lg:order-2">
          <section className="rounded-3xl bg-linear-to-br from-navy-900 via-navy-800 to-[#3b2f7a] p-5 text-white shadow-card">
            <p className="text-sm text-lavender-200">Paid so far</p>
            <p className="mt-1 text-[28px] leading-tight font-semibold">{formatRWF(paidTotal)}</p>
            <p className="text-sm text-lavender-200">{paidCount} confirmed {paidCount === 1 ? "payment" : "payments"}</p>
          </section>
          <div className="hidden lg:block">{pay}</div>
        </div>
        <Panel className="lg:order-1">
          {rows.length ? (
            <ul className="space-y-1">{rows.map((p) => <PaymentRow key={p.id} p={p} />)}</ul>
          ) : (
            <EmptyState icon={CreditCard} title={count ? "Nothing here" : "No payments yet"} body={count ? "No payments match this filter." : "After you pay with MoMo or bank, send the transaction ID from Pay Rent. Your receipt appears here once it's confirmed."} />
          )}
        </Panel>
      </div>
      <Fab href="/portal/pay" label="Pay rent" icon={Wallet} />
    </PortalScreen>
  );
}
