import Link from "next/link";
import {
  AlertTriangle, Building2, CalendarClock, ChevronRight, Coins, Home, Plus, Receipt, SlidersHorizontal, Users, Wrench,
} from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Fab, SeeMore } from "@/components/ui/misc";
import { StatCard } from "@/components/ui/stat";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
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

      {/* ── Mobile (mockup 3, extended with the same insights as desktop) ── */}
      <div className="lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted">Muraho{viewer ? `, ${viewer.fullName.split(" ")[0]}` : ""} 👋</p>
            <h2 className="truncate text-[22px] font-semibold text-navy-900">Overview · {monthLabel}</h2>
          </div>
          <details className="relative shrink-0">
            <summary className="flex size-11 list-none items-center justify-center rounded-full bg-white/85 shadow-card" aria-label="Filter"><SlidersHorizontal className="size-5 text-navy-900" /></summary>
            <FilterForm properties={properties} sp={sp} className="absolute right-0 z-20 mt-2 w-72 rounded-3xl bg-white p-4 shadow-card" />
          </details>
        </div>
        {isEmpty ? (
          <EmptyState className="mt-6" icon={Building2} title="No properties yet" body="Add a property, then its rental units, to see your portfolio here." action={canAdd && <ButtonLink href="/properties/new" icon={<Plus className="size-5" />}>Add Property</ButtonLink>} />
        ) : (
          <div className="mt-5 space-y-5">
            {/* Hero: this month's rent */}
            <Link href="/payments" className="block overflow-hidden rounded-[1.75rem] bg-linear-to-br from-navy-900 via-navy-800 to-[#3b2f7a] p-5 text-white shadow-card">
              <p className="flex items-center justify-between text-sm text-lavender-200"><span>Rent collected</span><span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs">{monthLabel}</span></p>
              <p className="mt-1 text-[30px] leading-tight font-semibold">{formatRWF(t.collected)}</p>
              <p className="text-sm text-lavender-200">of {formatRWF(t.expectedIncome)} expected</p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/15" aria-hidden><div className="h-full rounded-full bg-coral-400" style={{ width: `${Math.min(100, t.expectedIncome ? Math.round((t.collected / t.expectedIncome) * 100) : 0)}%` }} /></div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-2xl bg-white/10 px-3 py-2"><p className="text-lavender-200">Outstanding</p><p className="font-semibold">{formatRWF(t.outstanding)}</p></div>
                <div className="rounded-2xl bg-white/10 px-3 py-2"><p className="text-lavender-200">Collection rate</p><p className="font-semibold">{insights.collection.thisMonth != null ? `${insights.collection.thisMonth}%` : "—"}{insights.collection.lastMonth != null && <span className="ml-1 text-xs font-normal text-lavender-200">vs {insights.collection.lastMonth}%</span>}</p></div>
              </div>
            </Link>

            <div className="grid grid-cols-2 gap-3">
              <MiniTile href="/properties" icon={Home} tone="violet" label="Properties" value={String(t.properties)} caption={`${t.units} units`} />
              <MiniTile href="/units/occupied" icon={Users} tone="green" label="Occupied" value={`${t.occupied}/${t.units}`} caption={`${t.occupancyRate}% occupancy`} />
              <MiniTile href="/maintenance" icon={Wrench} tone="coral" label="Pending issues" value={String(t.pendingMaintenance)} caption="Maintenance & requests" />
              <MiniTile href="/arrears" icon={AlertTriangle} tone="amber" label="Tenants behind" value={String(t.tenantsInArrears)} caption={formatRWF(t.outstanding)} />
            </div>

            <QuickActions perms={actor.permissions} />
            <TodoPanel data={insights} canRemind={canRemind} orgName={viewer?.orgName} />
            {insights.visible.money && (
              <div className="grid grid-cols-2 gap-3">
                <MiniTile href="/expenses" icon={Receipt} tone="teal" label="Expenses" value={formatRWF(t.expenses)} caption="Approved this month" />
                <MiniTile href="/units?status=AVAILABLE" icon={Home} tone="coral" label="Vacancy cost" value={formatRWF(insights.vacancy.monthly)} caption={`${insights.vacancy.units} vacant / month`} />
              </div>
            )}
            <Card><CardHeader title="Rent Collection" /><IncomeChart data={data.trend} /></Card>
            {insights.visible.arrears && <AgeingPanel data={insights} />}
            {insights.visible.money && <NetIncomePanel data={insights} monthLabel={monthLabel} className="overflow-x-auto" />}
            <RentCalendar data={insights} monthLabel={monthLabel} />
            <MobileList title="Recent payments" more="/payments" empty="No payments recorded yet." items={data.recentPayments.map((p) => ({ id: p.id, name: p.tenant.fullName, photo: p.tenant.photoUrl, line: `${p.lease.unit.name} · ${formatDate(p.paidAt)}`, right: `+${formatRWF(p.amount)}`, href: `/payments/${p.id}` }))} />
            <MobileList title="Leases ending soon" more="/leases?tab=expiring" empty="No leases end in the next 60 days." items={data.expiringLeases.map((l) => ({ id: l.id, name: l.tenant.fullName, photo: l.tenant.photoUrl, line: `${l.property.name} · Unit ${l.unit.name}`, right: `${daysBetween(today, l.endDate)} days`, href: `/leases/${l.id}` }))} />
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

function MobileList({ title, items, empty, more }: { title: string; empty: string; more?: string; items: { id: string; name: string; photo: string | null; line: string; right: string; href: string }[] }) {
  return (
    <Card>
      <CardHeader title={title} action={more && items.length > 0 && <SeeMore href={more}>See all</SeeMore>} />
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-lavender-200">
          {items.map((i) => (
            <li key={i.id}>
              <Link href={i.href} className="flex items-center gap-3 py-2.5">
                <Avatar name={i.name} src={i.photo} size={42} round />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-navy-900">{i.name}</span>
                  <span className="block truncate text-xs text-muted">{i.line}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-navy-900">{i.right}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function MiniTile({ href, icon, tone, label, value, caption }: { href: string; icon: typeof Home; tone: Tone; label: string; value: string; caption: string }) {
  return (
    <Link href={href} className="block rounded-3xl bg-white/85 p-4 shadow-card transition-opacity active:opacity-80">
      <div className="flex items-center justify-between"><IconTile icon={icon} tone={tone} size="sm" /><ChevronRight className="size-4 text-subtle" /></div>
      <p className="mt-3 truncate text-sm text-muted">{label}</p>
      <p className="truncate text-lg leading-tight font-semibold text-navy-900">{value}</p>
      <p className="truncate text-xs text-muted">{caption}</p>
    </Link>
  );
}
