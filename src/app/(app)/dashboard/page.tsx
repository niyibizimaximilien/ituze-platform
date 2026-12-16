import Link from "next/link";
import {
  AlertTriangle, Building2, CalendarClock, Coins, Home, Plus, Receipt, SlidersHorizontal, TrendingUp, Users, Wallet, Wrench,
} from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Fab, SeeMore } from "@/components/ui/misc";
import { StatCard, StatRow } from "@/components/ui/stat";
import { IncomeChart } from "@/components/charts/income-chart";
import { OccupancyRing } from "@/components/charts/occupancy-ring";
import { daysBetween, kigaliToday } from "@/lib/dates";
import { formatDate, formatRWF } from "@/lib/format";
import { getViewer, requireActor } from "@/server/auth/current";
import { getInsights } from "@/server/services/insights";
import { AgeingPanel, CollectionPanel, NetIncomePanel, QuickActions, RentCalendar, TodoPanel, VacancyPanel } from "@/components/dashboard/insights";
import { getDashboard, listPropertyOptions } from "@/server/services/dashboard";

export const metadata = { title: "Dashboard" };

type Search = { property?: string; month?: string; details?: string; welcome?: string };

function parseMonth(m?: string) {
  if (!m || !/^\d{4}-\d{2}$/.test(m)) return undefined;
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 15));
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("dashboard.view");
  const sp = await searchParams;
  const filters = { propertyId: sp.property || undefined, month: parseMonth(sp.month) };
  const [data, properties, insights, viewer] = await Promise.all([
    getDashboard(actor, filters),
    listPropertyOptions(actor),
    getInsights(actor, filters),
    getViewer(),
  ]);
  const canRemind = actor.permissions.has("arrears.follow_up");
  const t = data.totals;
  const monthLabel = new Date(data.period.start.getTime() + 3 * 3600_000).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const canAdd = actor.permissions.has("properties.manage");
  const today = kigaliToday();
  const showDetails = sp.details === "1";
  const query = (extra: Record<string, string>) => new URLSearchParams({ ...(sp.property ? { property: sp.property } : {}), ...(sp.month ? { month: sp.month } : {}), ...extra }).toString();

  const isEmpty = t.properties === 0;

  return (
    <Screen
      title="Dashboard"
      mobileTitle="Ituze"
      subtitle={`Your rental portfolio at a glance · ${monthLabel}`}
      tabs={[
        { label: "Dashboard", href: "/dashboard", active: true },
        { label: "Properties", href: "/properties", active: false },
        { label: "Tenants", href: "/tenants", active: false },
      ]}
      actions={canAdd && <ButtonLink href="/properties/new" icon={<Plus className="size-5" />}>Add Property</ButtonLink>}
    >
      {sp.welcome && (
        <p className="mb-6 rounded-3xl bg-success-50 px-5 py-4 text-success-700">
          Your account is ready. Start by adding your first property, then its units and tenants.
        </p>
      )}

      {/* ── Mobile (mockup 3) ── */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-navy-900">Overview</h2>
            <p className="text-muted">Your rental portfolio at a glance</p>
          </div>
          <details className="relative">
            <summary className="list-none rounded-full p-2 hover:bg-lavender-100" aria-label="Filter"><SlidersHorizontal className="size-6 text-navy-900" /></summary>
            <FilterForm properties={properties} sp={sp} className="absolute right-0 z-20 mt-2 w-72 rounded-3xl bg-white p-4 shadow-card" />
          </details>
        </div>
        {isEmpty ? (
          <EmptyState className="mt-6" icon={Building2} title="No properties yet" body="Add a property, then its rental units, to see your portfolio here." action={canAdd && <ButtonLink href="/properties/new" icon={<Plus className="size-5" />}>Add Property</ButtonLink>} />
        ) : (
          <div className="mt-6 space-y-3">
            <StatRow icon={Home} tone="violet" title="Total Properties" caption="All managed properties" value={t.properties} href="/properties" />
            <StatRow icon={Users} tone="green" title="Occupied Units" caption="Units currently rented" value={`${t.occupied} / ${t.units}`} href="/units/occupied" />
            <StatRow icon={Coins} tone="amber" title="Rent Collected" caption="This month" value={formatRWF(t.collected)} valueClass="text-base" href="/payments" />
            <StatRow icon={Wrench} tone="coral" title="Pending Issues" caption="Maintenance & requests" value={t.pendingMaintenance} href="/maintenance" />
            {showDetails && (
              <>
                <StatRow icon={Wallet} tone="blue" title="Expected Rent" caption="Due this month" value={formatRWF(t.expectedIncome)} valueClass="text-base" />
                <StatRow icon={AlertTriangle} tone="coral" title="Outstanding Rent" caption={`${t.tenantsInArrears} tenants behind`} value={formatRWF(t.outstanding)} valueClass="text-base text-danger-600" href="/arrears" />
                <StatRow icon={Receipt} tone="teal" title="Expenses" caption="Approved this month" value={formatRWF(t.expenses)} valueClass="text-base" href="/expenses" />
                <StatRow icon={TrendingUp} tone="green" title="Occupancy Rate" caption={`${t.vacant} vacant units`} value={`${t.occupancyRate}%`} />
                <StatRow icon={Coins} tone="green" title="Collection Rate" caption={insights.collection.lastMonth != null ? `Last month ${insights.collection.lastMonth}%` : "Rent due this month that's paid"} value={insights.collection.thisMonth != null ? `${insights.collection.thisMonth}%` : "—"} />
                <StatRow icon={Home} tone="coral" title="Vacancy Cost" caption={`${insights.vacancy.units} vacant units / month`} value={formatRWF(insights.vacancy.monthly)} valueClass="text-base text-danger-600" href="/units?status=AVAILABLE" />
                <div className="space-y-4 pt-3">
                  <QuickActions perms={actor.permissions} />
                  <TodoPanel data={insights} canRemind={canRemind} orgName={viewer?.orgName} />
                  {insights.visible.arrears && <AgeingPanel data={insights} />}
                  {insights.visible.money && <NetIncomePanel data={insights} monthLabel={monthLabel} className="overflow-x-auto" />}
                  <RentCalendar data={insights} monthLabel={monthLabel} />
                </div>
                <MobileList title="Leases ending soon" empty="No leases end in the next 60 days." items={data.expiringLeases.map((l) => ({ id: l.id, name: l.tenant.fullName, photo: l.tenant.photoUrl, line: `${l.property.name} · Unit ${l.unit.name}`, right: `${daysBetween(today, l.endDate)} days`, href: `/leases/${l.id}` }))} />
                <MobileList title="Recent payments" empty="No payments recorded yet." items={data.recentPayments.map((p) => ({ id: p.id, name: p.tenant.fullName, photo: p.tenant.photoUrl, line: formatDate(p.paidAt), right: `+${formatRWF(p.amount)}`, href: `/payments/${p.id}` }))} />
              </>
            )}
          </div>
        )}
        {!isEmpty && (
          <div className="mt-6">
            <SeeMore href={`/dashboard?${query(showDetails ? {} : { details: "1" })}`}>{showDetails ? "Show less" : "See details"}</SeeMore>
          </div>
        )}
        {canAdd && <Fab href="/properties/new" label="Add property" />}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden space-y-6 lg:block">
        <FilterForm properties={properties} sp={sp} inline />
        {isEmpty ? (
          <EmptyState icon={Building2} title="No properties yet" body="Add a property, then its rental units and tenants. Every figure on this dashboard is calculated from those records." action={canAdd && <ButtonLink href="/properties/new" icon={<Plus className="size-5" />}>Add Property</ButtonLink>} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatCard icon={Building2} tone="violet" label="Properties · Units" value={`${t.properties} · ${t.units}`} caption={`${t.occupied} occupied, ${t.vacant} vacant`} />
              <StatCard icon={Coins} tone="green" label="Rent Collected" value={formatRWF(t.collected)} caption={`of ${formatRWF(t.expectedIncome)} expected`} />
              <StatCard icon={AlertTriangle} tone="coral" label="Outstanding Rent" value={formatRWF(t.outstanding)} caption={`${t.tenantsInArrears} tenants behind`} />
              <StatCard icon={Receipt} tone="amber" label="Expenses" value={formatRWF(t.expenses)} caption={`Net ${formatRWF(t.netOperating)}`} highlight={t.netOperating < 0} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
              <TodoPanel data={insights} canRemind={canRemind} orgName={viewer?.orgName} />
              <div className="grid content-start gap-6 lg:grid-cols-2 xl:grid-cols-1">
                <QuickActions perms={actor.permissions} />
                <CollectionPanel data={insights} />
                <VacancyPanel data={insights} />
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
              <Card>
                <CardHeader
                  title="Rent Collection"
                  action={
                    <span className="flex items-center gap-4 text-sm text-muted">
                      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-lavender-400" />Expected</span>
                      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-coral-400" />Collected</span>
                    </span>
                  }
                />
                <IncomeChart data={data.trend} />
              </Card>
              <Card>
                <CardHeader title="Occupancy" action={<span className="text-sm text-muted">{t.tenants} active tenants</span>} />
                <OccupancyRing occupied={t.occupied} vacant={t.vacant} reserved={t.reserved} other={t.underMaintenance} />
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-[1fr_1.6fr]">
              {insights.visible.arrears && <AgeingPanel data={insights} />}
              {insights.visible.money && <NetIncomePanel data={insights} monthLabel={monthLabel} />}
            </div>

            <RentCalendar data={insights} monthLabel={monthLabel} />

            <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
              <Card>
                <CardHeader title="Recent Payments" action={<SeeMore href="/payments">View all</SeeMore>} />
                {data.recentPayments.length === 0 ? (
                  <p className="py-8 text-center text-muted">No payments recorded yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted">
                        <th className="pb-3 font-normal">Tenant</th>
                        <th className="pb-3 font-normal">Property / Unit</th>
                        <th className="pb-3 font-normal">Amount</th>
                        <th className="pb-3 font-normal">Date</th>
                        <th className="pb-3 font-normal">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentPayments.map((p) => (
                        <tr key={p.id} className="border-t border-lavender-200">
                          <td className="py-3"><Link href={`/payments/${p.id}`} className="flex items-center gap-3 font-medium text-navy-900 hover:text-coral-600"><Avatar name={p.tenant.fullName} src={p.tenant.photoUrl} size={36} />{p.tenant.fullName}</Link></td>
                          <td className="py-3 text-muted">{p.lease.property.name} · {p.lease.unit.name}</td>
                          <td className="py-3 font-semibold text-navy-900">{formatRWF(p.amount)}</td>
                          <td className="py-3 text-muted">{formatDate(p.paidAt)}</td>
                          <td className="py-3"><StatusBadge status={p.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>
              <Card>
                <CardHeader title="Leases Expiring Soon" action={<SeeMore href="/leases?status=expiring">See all</SeeMore>} />
                {data.expiringLeases.length === 0 ? (
                  <p className="py-8 text-center text-muted">No leases end in the next 60 days.</p>
                ) : (
                  <ul className="space-y-3">
                    {data.expiringLeases.map((l) => {
                      const days = daysBetween(today, l.endDate);
                      return (
                        <li key={l.id}>
                          <Link href={`/leases/${l.id}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-lavender-100">
                            <Avatar name={l.tenant.fullName} src={l.tenant.photoUrl} size={40} round />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-navy-900">{l.tenant.fullName}</span>
                              <span className="block truncate text-xs text-muted">{l.property.name} · {l.unit.name}</span>
                            </span>
                            <span className="text-right text-xs">
                              <span className="block text-navy-900">{formatDate(l.endDate)}</span>
                              <span className="mt-1 inline-block rounded-full bg-danger-50 px-2 py-0.5 text-danger-600">{days} days</span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader title="Recent Maintenance" action={<SeeMore href="/maintenance">View all</SeeMore>} />
                {data.recentMaintenance.length === 0 ? (
                  <p className="py-8 text-center text-muted">No maintenance requests.</p>
                ) : (
                  <ul className="divide-y divide-lavender-200">
                    {data.recentMaintenance.map((m) => (
                      <li key={m.id}>
                        <Link href={`/maintenance/${m.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-coral-100 text-coral-500"><Wrench className="size-5" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-navy-900">{m.title}</span>
                            <span className="block truncate text-xs text-muted">{m.property.name}{m.unit ? ` · Unit ${m.unit.name}` : ""} · {formatDate(m.reportedAt)}</span>
                          </span>
                          <StatusBadge status={m.status} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card>
                <CardHeader title="Notifications" action={<SeeMore href="/notifications">View all</SeeMore>} />
                {data.notifications.length === 0 ? (
                  <p className="py-8 text-center text-muted">You&apos;re all caught up.</p>
                ) : (
                  <ul className="divide-y divide-lavender-200">
                    {data.notifications.map((n) => (
                      <li key={n.id} className="flex items-start gap-3 py-3">
                        <CalendarClock className="mt-0.5 size-5 text-lavender-600" />
                        <span className="min-w-0 flex-1">
                          <span className={n.readAt ? "block text-navy-700" : "block font-medium text-navy-900"}>{n.title}</span>
                          {n.body && <span className="block text-xs text-muted">{n.body}</span>}
                        </span>
                        <span className="text-xs text-muted">{formatDate(n.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </Screen>
  );
}

function FilterForm({ properties, sp, inline, className }: { properties: { id: string; name: string }[]; sp: Search; inline?: boolean; className?: string }) {
  return (
    <form method="get" className={inline ? "flex flex-wrap items-end gap-3" : className}>
      <label className={inline ? "" : "block"}>
        <span className="mb-1 block text-xs font-medium text-muted">Property</span>
        <select name="property" defaultValue={sp.property ?? ""} className="h-11 w-full rounded-2xl bg-white/80 px-4 text-sm text-navy-900 shadow-card outline-none lg:w-64">
          <option value="">All properties</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className={inline ? "" : "mt-3 block"}>
        <span className="mb-1 block text-xs font-medium text-muted">Month</span>
        <input type="month" name="month" defaultValue={sp.month ?? ""} className="h-11 w-full rounded-2xl bg-white/80 px-4 text-sm text-navy-900 shadow-card outline-none" />
      </label>
      <button className={inline ? "h-11 rounded-2xl bg-navy-900 px-5 text-sm font-medium text-white hover:bg-navy-800" : "mt-4 h-11 w-full rounded-2xl bg-navy-900 text-sm font-medium text-white"}>Apply</button>
    </form>
  );
}

function MobileList({ title, items, empty }: { title: string; empty: string; items: { id: string; name: string; photo: string | null; line: string; right: string; href: string }[] }) {
  return (
    <section className="pt-5">
      <h3 className="mb-3 text-xl font-semibold text-navy-900">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((i) => (
            <li key={i.id}>
              <Link href={i.href} className="flex items-center gap-3">
                <Avatar name={i.name} src={i.photo} size={52} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-medium text-navy-900">{i.name}</span>
                  <span className="block truncate text-sm text-muted">{i.line}</span>
                </span>
                <span className="text-sm font-semibold text-navy-900">{i.right}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
