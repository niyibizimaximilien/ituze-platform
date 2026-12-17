import Link from "next/link";
import { ArrowRight, CalendarDays, CircleAlert, Coins, CreditCard, Plus, Wallet } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Fab, SeeMore } from "@/components/ui/misc";
import { StatCard, StatRow } from "@/components/ui/stat";
import { PillTabs } from "@/components/ui/tabs";
import { PaymentForm } from "@/components/forms/payment-form";
import { PayBadge, PaymentRow, paymentTabs } from "@/components/payments/payment-bits";
import { kigaliToday } from "@/lib/dates";
import { formatDate, formatRWF } from "@/lib/format";
import { requireActor } from "@/server/auth/current";
import { listPayments, paymentBadge, paymentFormOptions, paymentStats } from "@/server/services/payments";
import { recordPaymentAction } from "./actions";

export const metadata = { title: "Payments & Rent Collection" };

export default async function PaymentsPage() {
  const actor = await requireActor("payments.view");
  const canRecord = actor.permissions.has("payments.record");
  const canVerify = actor.permissions.has("payments.verify");
  const [stats, recent, pending, payable] = await Promise.all([
    paymentStats(actor),
    listPayments(actor, {}, 1, 8),
    canVerify ? listPayments(actor, { status: "PENDING" }, 1, 5) : Promise.resolve(null),
    canRecord ? paymentFormOptions(actor) : Promise.resolve([]),
  ]);
  const today = kigaliToday().toISOString().slice(0, 10);
  const recordBtn = canRecord && <ButtonLink href="/payments/new" icon={<Plus className="size-5" />}>Record Payment</ButtonLink>;
  const tabs = paymentTabs("overview");
  const noPayments = recent.total === 0;

  return (
    <Screen title="Payments & Rent Collection" mobileTitle="Payments" subtitle="Track, collect and manage all rent payments." tabs={tabs} actions={recordBtn}>
      {/* ── Phone (mockup 15) ── */}
      <div className="lg:hidden">
        <h2 className="text-[26px] font-semibold text-navy-900">Payments Overview</h2>
        <p className="text-muted">Rental collection and payment summary</p>
        <div className="mt-5 space-y-3">
          <StatRow icon={Coins} tone="green" title="Total Collected" caption="This month" value={formatRWF(stats.collectedThisMonth)} href="/payments/history?period=month" />
          <StatRow icon={CalendarDays} tone="amber" title="Due This Week" caption={`${stats.dueThisWeekCount} ${stats.dueThisWeekCount === 1 ? "payment" : "payments"}`} value={formatRWF(stats.dueThisWeek)} href="/payments/due" />
          <StatRow icon={CircleAlert} tone="coral" title="Overdue Amount" caption={`${stats.overdueTenants} ${stats.overdueTenants === 1 ? "payment" : "payments"}`} value={formatRWF(stats.overdue)} valueClass={stats.overdue ? "text-danger-600" : undefined} href="/arrears" />
          <StatRow icon={CreditCard} tone="violet" title="Recent Payments" caption={`Last 7 days · ${stats.last7DaysCount}`} value={formatRWF(stats.last7DaysAmount)} href="/payments/history?period=week" />
          {stats.pendingCount > 0 && <StatRow icon={Wallet} tone="amber" title="Awaiting Verification" caption={`${stats.pendingCount} pending`} value={formatRWF(stats.pendingAmount)} href="/payments/history?status=PENDING" />}
        </div>
        <h3 className="mt-7 text-xl font-semibold text-navy-900">Recent Payments</h3>
        <div className="mt-4">
          {noPayments ? <EmptyState icon={Wallet} title="No payments yet" body="Record the first rent payment you receive." action={recordBtn} /> : (
            <ul className="space-y-4">
              {recent.items.slice(0, 5).map((p) => <li key={p.id}><PaymentRow p={p} badge={paymentBadge(p)} variant="plain" /></li>)}
            </ul>
          )}
        </div>
        {!noPayments && <div className="mt-6"><SeeMore href="/payments/history">See all payments</SeeMore></div>}
        {canRecord && <Fab href="/payments/new" label="Record payment" />}
      </div>

      {/* ── Desktop (mockup 21) ── */}
      <div className="hidden lg:block">
        <div className="mb-6"><PillTabs items={tabs} /></div>
        <div className="grid grid-cols-2 gap-4 2xl:grid-cols-4">
          <StatCard icon={Coins} tone="violet" label="Total Collected" value={formatRWF(stats.collectedThisMonth)} delta={stats.collectedDelta} deltaLabel="vs last month" caption={stats.collectedDelta == null ? `${stats.collectedCount} payments this month` : undefined} />
          <StatCard icon={Wallet} tone="lavender" label="Pending Payments" value={formatRWF(stats.pendingAmount)} caption={`${stats.pendingCount} awaiting verification`} />
          <StatCard icon={CircleAlert} tone="coral" label="Overdue Balance" value={formatRWF(stats.overdue)} caption={`${stats.overdueTenants} ${stats.overdueTenants === 1 ? "lease" : "leases"}`} highlight={stats.overdue > 0} />
          <StatCard icon={CalendarDays} tone="blue" label="This Month's Due" value={formatRWF(stats.monthDue)} caption={`${formatRWF(stats.monthDueLeft)} still to collect`} />
        </div>
        <div className={`mt-6 grid gap-6 ${canRecord ? "xl:grid-cols-[1fr_340px]" : ""}`}>
          <div className="min-w-0 space-y-6">
            {pending && pending.total > 0 && (
              <Card className="bg-warning-50/70">
                <CardHeader title={`Waiting for verification (${pending.total})`} action={<SeeMore href="/payments/history?status=PENDING">View all</SeeMore>} />
                <ul className="divide-y divide-lavender-200">
                  {pending.items.map((p) => (
                    <li key={p.id}>
                      <Link href={`/payments/${p.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                        <Avatar name={p.tenant.fullName} src={p.tenant.photoUrl} size={36} />
                        <span className="min-w-0 flex-1 truncate font-medium text-navy-900">{p.tenant.fullName} · {p.lease.unit.name}</span>
                        <span className="text-sm text-muted">{formatDate(p.paidAt)}</span>
                        <span className="w-32 text-right font-semibold text-navy-900">{formatRWF(p.amount)}</span>
                        <ArrowRight className="size-4 text-coral-500" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <Card>
              <CardHeader title="Recent Transactions" action={!noPayments && <SeeMore href="/payments/history">View All</SeeMore>} />
              {noPayments ? <EmptyState icon={Wallet} title="No payments yet" body="Payments you record show here with their receipts." /> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Tenant</th><th className="pb-3 font-normal">Property / Unit</th><th className="pb-3 font-normal">Amount</th><th className="pb-3 font-normal">Date</th><th className="pb-3 font-normal">Status</th></tr></thead>
                    <tbody>
                      {recent.items.map((p) => (
                        <tr key={p.id} className="border-t border-lavender-200">
                          <td className="py-3">
                            <Link href={`/payments/${p.id}`} className="flex items-center gap-3 hover:opacity-80">
                              <Avatar name={p.tenant.fullName} src={p.tenant.photoUrl} size={40} />
                              <span><span className="block font-semibold text-navy-900">{p.tenant.fullName}</span><span className="block text-xs text-muted">{p.lease.property.name}</span></span>
                            </Link>
                          </td>
                          <td className="py-3"><span className="rounded-lg bg-lavender-200/80 px-2.5 py-1 font-medium text-navy-900">{p.lease.unit.name}</span></td>
                          <td className="py-3 font-semibold whitespace-nowrap text-navy-900">{formatRWF(p.amount)}</td>
                          <td className="py-3 whitespace-nowrap text-muted">{formatDate(p.paidAt)}</td>
                          <td className="py-3"><PayBadge status={paymentBadge(p)} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
          {canRecord && (
            <section className="self-start overflow-hidden rounded-[1.75rem] bg-navy-900 shadow-card">
              <h2 className="px-6 pt-5 pb-6 text-xl font-semibold text-white">Collect Rent</h2>
              <div className="rounded-tl-[1.75rem] bg-surface p-5">
                {payable.length === 0 ? <p className="text-sm text-muted">No leases to collect rent for yet.</p> : (
                  <PaymentForm compact action={recordPaymentAction} leases={payable} today={today} canVerify={canVerify} />
                )}
                <Link href="/payments/new" className="mt-3 block text-center text-sm text-coral-600 hover:underline">Full form: date, billing period, notes</Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </Screen>
  );
}
