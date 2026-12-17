import Link from "next/link";
import { Ban, Building2, CreditCard, DoorOpen, FileText, ScrollText, UserCheck, Users } from "lucide-react";
import { AuditList } from "@/components/admin/audit-list";
import { PhoneSignOut } from "@/components/admin/topbar";
import { TrendArea } from "@/components/charts/finance-charts";
import { Screen } from "@/components/layout/screen";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, SeeMore } from "@/components/ui/misc";
import { StatCard, StatRow } from "@/components/ui/stat";
import { formatRWF } from "@/lib/format";
import { requirePlatformAdmin } from "@/server/auth/current";
import { platformOverview } from "@/server/services/platform";

export const metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const admin = await requirePlatformAdmin();
  const o = await platformOverview(admin);
  const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Kigali" }).format(new Date());
  const maxNew = Math.max(1, ...o.trend.map((t) => t.organizations));
  const sampleNote = o.organizations.sample > 0 ? `${o.organizations.sample} sample organization${o.organizations.sample === 1 ? "" : "s"} left out of these figures.` : undefined;

  const recent = (
    <Card>
      <CardHeader title="Recent admin actions" action={<SeeMore href="/admin/audit">Audit log</SeeMore>} />
      {o.recent.length ? <AuditList entries={o.recent} /> : <EmptyState icon={ScrollText} title="No admin actions yet" body="Suspensions and reactivations will be listed here with who did them and why." />}
    </Card>
  );

  const growth = (
    <Card>
      <CardHeader title="New organizations" />
      <div className="flex h-36 items-end gap-3" role="img" aria-label="New organizations per month">
        {o.trend.map((t) => (
          <div key={t.label} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-xs font-medium text-navy-900">{t.organizations}</span>
            <div className="w-full max-w-10 rounded-t-xl bg-lavender-400" style={{ height: `${Math.max(4, (t.organizations / maxNew) * 96)}px` }} />
            <span className="text-xs text-muted">{t.label}</span>
          </div>
        ))}
      </div>
    </Card>
  );

  return (
    <Screen title="Platform overview" mobileTitle="Platform" subtitle={`Every organization on Ituze, live from the database · ${month}`} home="/admin" mobileAction={<PhoneSignOut />}>
      {/* ── Phone ── */}
      <div className="space-y-5 lg:hidden">
        <div>
          <p className="text-sm text-muted">Muraho, {admin.fullName.split(" ")[0]} 👋</p>
          <h2 className="text-[22px] font-semibold text-navy-900">Platform · {month}</h2>
        </div>
        <Link href="/admin/organizations" className="block overflow-hidden rounded-[1.75rem] bg-linear-to-br from-navy-900 via-navy-800 to-[#3b2f7a] p-5 text-white shadow-card">
          <p className="flex items-center justify-between text-sm text-lavender-200"><span>Rent collected on Ituze</span><span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs">this month</span></p>
          <p className="mt-1 text-[30px] leading-tight font-semibold">{formatRWF(o.money.collectedThisMonth)}</p>
          <p className="text-sm text-lavender-200">{o.money.paymentsThisMonth} payments · last month {formatRWF(o.money.collectedLastMonth)}</p>
          <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-2xl bg-white/10 px-3 py-2"><p className="text-lavender-200">Orgs</p><p className="font-semibold">{o.organizations.total}</p></div>
            <div className="rounded-2xl bg-white/10 px-3 py-2"><p className="text-lavender-200">Active</p><p className="font-semibold">{o.organizations.active}</p></div>
            <div className="rounded-2xl bg-coral-500/25 px-3 py-2"><p className="text-coral-100">Suspended</p><p className="font-semibold">{o.organizations.suspended}</p></div>
          </div>
        </Link>
        <div className="space-y-3">
          <StatRow icon={Users} tone="blue" title="Staff accounts" caption={`${o.users.suspended} suspended`} value={o.users.staff} href="/admin/users?filter=staff" />
          <StatRow icon={UserCheck} tone="green" title="Tenants with a login" caption={`${o.portfolio.tenants} active tenants`} value={o.users.tenantsWithLogin} href="/admin/users?filter=tenants" />
          <StatRow icon={Building2} tone="violet" title="Properties" caption={`${o.portfolio.units} units`} value={o.portfolio.properties} />
          <StatRow icon={DoorOpen} tone="amber" title="Occupancy" caption={`${o.portfolio.occupied} of ${o.portfolio.units} units let`} value={`${o.portfolio.occupancy}%`} />
          <StatRow icon={FileText} tone="teal" title="Active leases" value={o.portfolio.activeLeases} />
        </div>
        {sampleNote && <p className="px-1 text-xs text-muted">{sampleNote}</p>}
        {growth}
        {recent}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden space-y-6 lg:block">
        <div className="grid grid-cols-3 gap-4 xl:grid-cols-6">
          <StatCard compact icon={Building2} tone="violet" label="Organizations" value={o.organizations.total} caption={`${o.organizations.newThisMonth} new this month`} />
          <StatCard compact icon={Ban} tone="coral" label="Suspended" value={o.organizations.suspended} caption={<Link href="/admin/organizations?filter=suspended" className="text-coral-600">Review →</Link>} highlight={o.organizations.suspended > 0} />
          <StatCard compact icon={Users} tone="blue" label="Staff accounts" value={o.users.staff} caption={`${o.users.suspended} people suspended`} />
          <StatCard compact icon={UserCheck} tone="green" label="Tenants with a login" value={o.users.tenantsWithLogin} caption={`${o.portfolio.tenants} active tenants`} />
          <StatCard compact icon={DoorOpen} tone="amber" label="Occupancy" value={`${o.portfolio.occupancy}%`} caption={`${o.portfolio.occupied} of ${o.portfolio.units} units · ${o.portfolio.properties} properties`} />
          <StatCard compact icon={CreditCard} tone="teal" label="Collected this month" value={formatRWF(o.money.collectedThisMonth)} delta={o.money.delta} deltaLabel="vs last month" />
        </div>
        {sampleNote && <p className="-mt-3 text-xs text-muted">{sampleNote}</p>}
        <div className="grid grid-cols-3 gap-6">
          <Card className="col-span-2 flex flex-col">
            <CardHeader title="Rent collected across the platform" action={<span className="text-sm text-muted">Last 6 months · verified payments</span>} />
            <div className="flex-1"><TrendArea data={o.trend} dataKey="collected" label="Collected" height={440} /></div>
          </Card>
          <div className="space-y-6">
            {growth}
            <Card>
              <CardHeader title="Portfolio" />
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {[["Properties", o.portfolio.properties], ["Units", o.portfolio.units], ["Active leases", o.portfolio.activeLeases], ["Active tenants", o.portfolio.tenants]].map(([k, v]) => (
                  <div key={k} className="rounded-2xl bg-lavender-100/80 px-3 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-lg font-semibold text-navy-900">{v}</dd></div>
                ))}
              </dl>
            </Card>
          </div>
        </div>
        {recent}
      </div>
    </Screen>
  );
}
