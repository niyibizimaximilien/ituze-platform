import Link from "next/link";
import { CalendarDays, Clock, FileText, Home, MessageSquare, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { PortalScreen, Panel, PaymentRow, RepairRow, SeeAll, FREQUENCY_LABEL } from "@/components/portal/bits";
import { EmptyState, Notice } from "@/components/ui/misc";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { StatusBadge } from "@/components/ui/badge";
import { PropertyThumb } from "@/components/property/property-thumb";
import { formatDate, formatRWF } from "@/lib/format";
import { requireTenant } from "@/server/auth/current";
import { portalHome } from "@/server/services/portal";

export const metadata = { title: "Home" };

export default async function PortalHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const ctx = await requireTenant();
  const sp = await searchParams;
  const d = await portalHome(ctx);
  const first = d.profile.fullName.split(" ")[0];
  const lease = d.lease;
  const money = d.money;

  return (
    <PortalScreen title={`Muraho, ${first}`} mobileTitle="My Home" subtitle={lease ? `${lease.unit.name} · ${lease.property.name}` : d.profile.organization.name}>
      {sp.welcome && <Notice>Your account is ready. This is your home for rent, receipts, repairs and messages with {d.profile.organization.name}.</Notice>}

      {/* Phone greeting */}
      <div className="mb-4 lg:hidden">
        <p className="text-sm text-muted">Muraho, {first} 👋</p>
        <h1 className="text-[22px] leading-tight font-semibold text-navy-900">{lease ? `${lease.unit.name} · ${lease.property.name}` : "Your home"}</h1>
      </div>

      {!lease ? (
        <EmptyState icon={Home} title="No lease yet" body={`When ${d.profile.organization.name} sets up your lease, your rent, receipts and repairs will show here. You can already message them.`} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
          {/* Rent hero */}
          <section className="overflow-hidden rounded-[1.75rem] bg-linear-to-br from-navy-900 via-navy-800 to-[#3b2f7a] p-5 text-white shadow-card lg:col-span-2 lg:p-7">
            {d.owedNow > 0 ? (
              <>
                <p className="flex items-center justify-between gap-2 text-sm text-lavender-200">
                  <span>{money?.overdueAmount ? "Rent overdue" : "Rent due now"}</span>
                  {money?.overdueSince && <span className="rounded-full bg-coral-500/90 px-2.5 py-0.5 text-xs text-white">since {formatDate(money.overdueSince)}</span>}
                </p>
                <p className="mt-1 text-[32px] leading-tight font-semibold lg:text-[40px]">{formatRWF(d.owedNow)}</p>
                <p className="text-sm text-lavender-200">Pay with MoMo or bank, then send the transaction ID here.</p>
              </>
            ) : money?.next ? (
              <>
                <p className="flex items-center justify-between gap-2 text-sm text-lavender-200"><span>You are paid up</span><span className="rounded-full bg-success-600 px-2.5 py-0.5 text-xs text-white">Nothing due</span></p>
                <p className="mt-1 text-[32px] leading-tight font-semibold lg:text-[40px]">{formatRWF(money.next.balance)}</p>
                <p className="text-sm text-lavender-200">Next rent, due {formatDate(money.next.dueDate)}</p>
              </>
            ) : (
              <>
                <p className="text-sm text-lavender-200">Rent</p>
                <p className="mt-1 text-[32px] leading-tight font-semibold lg:text-[40px]">All paid</p>
                <p className="text-sm text-lavender-200">Nothing left to pay on this lease.</p>
              </>
            )}
            {money && money.periods > 0 && (
              <div className="mt-4">
                <div className="h-2 overflow-hidden rounded-full bg-white/15" aria-hidden><div className="h-full rounded-full bg-coral-400" style={{ width: `${Math.round((money.periodsPaid / money.periods) * 100)}%` }} /></div>
                <p className="mt-1.5 text-xs text-lavender-200">{money.periodsPaid} of {money.periods} rent periods paid on this lease</p>
              </div>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-white/10 px-3 py-2"><p className="truncate text-lavender-200">Rent per {FREQUENCY_LABEL[lease.paymentFrequency]}</p><p className="truncate font-semibold">{formatRWF(lease.rentAmount)}</p></div>
              <div className="rounded-2xl bg-white/10 px-3 py-2"><p className="text-lavender-200">Lease ends</p><p className="truncate font-semibold">{d.daysLeft != null && d.daysLeft >= 0 ? `in ${d.daysLeft} days` : formatDate(lease.endDate)}</p></div>
            </div>
            {d.owedNow > 0 && (
              <Link href="/portal/pay" className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-coral-500 py-3 font-medium text-white hover:bg-coral-600 lg:w-auto lg:px-8">
                <Wallet className="size-5" /> Pay Rent
              </Link>
            )}
          </section>

          {/* Lease card */}
          <Link href="/portal/lease" className="flex flex-col rounded-3xl bg-white/85 p-4 shadow-card transition-shadow hover:shadow-lg lg:p-6">
            <div className="flex items-center gap-3">
              <PropertyThumb name={lease.property.name} src={lease.property.coverImageUrl} size={56} className="rounded-2xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-navy-900">{lease.property.name}</p>
                <p className="truncate text-sm text-muted">{lease.unit.name}{lease.property.district ? ` · ${lease.property.district}` : ""}</p>
              </div>
              <StatusBadge status={lease.status} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-lavender-100 px-3 py-2"><dt className="text-muted">Started</dt><dd className="font-medium text-navy-900">{formatDate(lease.startDate)}</dd></div>
              <div className="rounded-2xl bg-lavender-100 px-3 py-2"><dt className="text-muted">Ends</dt><dd className="font-medium text-navy-900">{formatDate(lease.endDate)}</dd></div>
              <div className="rounded-2xl bg-lavender-100 px-3 py-2"><dt className="text-muted">Deposit</dt><dd className="truncate font-medium text-navy-900">{formatRWF(lease.depositAmount)}</dd></div>
              <div className="rounded-2xl bg-lavender-100 px-3 py-2"><dt className="text-muted">Lease</dt><dd className="font-medium text-navy-900">{lease.code}</dd></div>
            </dl>
            <span className="mt-auto pt-3 text-sm font-medium text-coral-500">View lease details</span>
          </Link>

          {d.pending.count > 0 && (
            <div className="flex items-center gap-3 rounded-3xl bg-warning-50 p-4 text-sm text-warning-600 lg:col-span-3">
              <Clock className="size-5 shrink-0" />
              <p className="min-w-0 flex-1">{d.pending.count === 1 ? "1 payment" : `${d.pending.count} payments`} ({formatRWF(d.pending.amount)}) waiting for your manager to confirm. Your receipt comes once it is confirmed.</p>
              <SeeAll href="/portal/payments?show=pending">View</SeeAll>
            </div>
          )}

          {/* Quick actions */}
          <div className="grid grid-cols-4 gap-2 lg:col-span-3 lg:gap-4">
            <Action href="/portal/pay" icon={Wallet} tone="coral" label="Pay Rent" />
            <Action href="/portal/repairs/new" icon={Wrench} tone="violet" label="Report Repair" />
            <Action href="/portal/messages" icon={MessageSquare} tone="blue" label="Message" badge={d.unreadMessages} />
            <Action href="/portal/lease" icon={FileText} tone="green" label="My Lease" />
          </div>

          <Panel title="Recent payments" action={<SeeAll href="/portal/payments" />} className="lg:col-span-2">
            {d.payments.length ? (
              <ul className="space-y-1">{d.payments.map((p) => <PaymentRow key={p.id} p={p} />)}</ul>
            ) : (
              <p className="py-4 text-sm text-muted">No payments yet. When you pay, send the transaction ID from <Link href="/portal/pay" className="font-medium text-coral-500">Pay Rent</Link> and your receipt appears here.</p>
            )}
          </Panel>

          <Panel title={`Repairs${d.openRepairs ? ` · ${d.openRepairs} open` : ""}`} action={<SeeAll href="/portal/repairs" />}>
            {d.repairs.length ? (
              <ul className="space-y-1">{d.repairs.map((r) => <RepairRow key={r.id} r={r} />)}</ul>
            ) : (
              <div className="py-2">
                <p className="text-sm text-muted">Nothing reported. If something breaks at home, report it with a photo.</p>
                <Link href="/portal/repairs/new" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-coral-500"><Wrench className="size-4" /> Report a repair</Link>
              </div>
            )}
          </Panel>

          {money?.next && d.owedNow > 0 && (
            <Panel className="lg:col-span-3">
              <div className="flex items-center gap-3">
                <IconTile icon={CalendarDays} tone="amber" size="sm" />
                <p className="min-w-0 flex-1 text-sm text-navy-900">Oldest unpaid period: <span className="font-medium">{formatDate(money.next.periodStart)} to {formatDate(money.next.periodEnd)}</span>, {formatRWF(money.next.balance)} left.</p>
              </div>
            </Panel>
          )}
        </div>
      )}
    </PortalScreen>
  );
}

function Action({ href, icon, tone, label, badge }: { href: string; icon: LucideIcon; tone: Tone; label: string; badge?: number }) {
  return (
    <Link href={href} className="relative flex flex-col items-center gap-2 rounded-3xl bg-white/85 px-1 py-3 text-center shadow-card transition-shadow hover:shadow-lg lg:flex-row lg:gap-3 lg:px-5 lg:py-4 lg:text-left">
      <IconTile icon={icon} tone={tone} size="sm" />
      <span className="text-xs leading-tight font-medium text-navy-900 lg:text-[15px]">{label}</span>
      {!!badge && <span className="absolute top-2 right-2 min-w-5 rounded-full bg-coral-500 px-1.5 text-center text-[11px] leading-5 font-semibold text-white">{badge}</span>}
    </Link>
  );
}
