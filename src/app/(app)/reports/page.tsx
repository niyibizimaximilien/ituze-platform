import Link from "next/link";
import { AlertCircle, BarChart3, Building2, Coins, Layers, Percent, Receipt, TrendingDown, TrendingUp, Users, Wallet, Wrench } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Card, CardHeader } from "@/components/ui/card";
import { IconTile, type Tone } from "@/components/ui/icon-tile";
import { EmptyState } from "@/components/ui/misc";
import { StatCard } from "@/components/ui/stat";
import { PillTabs } from "@/components/ui/tabs";
import { DONUT_COLORS, Donut, RevenueExpenseBars, TrendArea } from "@/components/charts/finance-charts";
import { ExpenseIcon } from "@/components/expenses/bits";
import { ExportMenu, PeriodPicker } from "@/components/reports/period";
import { cn } from "@/lib/cn";
import { formatCompact, formatDate, formatRWF } from "@/lib/format";
import { requireActor } from "@/server/auth/current";
import { financialReport, parsePeriod } from "@/server/services/reports";

export const metadata = { title: "Financial Reports" };

type Tab = "overview" | "income" | "expenses" | "properties";
type Search = { tab?: string; from?: string; to?: string; range?: string };
const TABS: Tab[] = ["overview", "income", "expenses", "properties"];
type Report = Awaited<ReturnType<typeof financialReport>>;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("reports.view");
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "overview";
  const period = parsePeriod(sp);
  const r = await financialReport(actor, period);
  const canExport = actor.permissions.has("reports.export");
  const keep = (t: Tab) => { const p = new URLSearchParams(); if (t !== "overview") p.set("tab", t); for (const k of ["from", "to", "range"] as const) if (sp[k]) p.set(k, sp[k]!); const s = p.toString(); return `/reports${s ? `?${s}` : ""}`; };
  const phoneTabs = (["overview", "income", "expenses"] as Tab[]).map((t) => ({ label: t[0].toUpperCase() + t.slice(1), href: keep(t), active: tab === t || (t === "overview" && tab === "properties") }));
  const desktopTabs = TABS.map((t) => ({ label: t === "properties" ? "Property Performance" : t[0].toUpperCase() + t.slice(1), href: keep(t), active: tab === t }));
  const picker = (cls?: string) => <PeriodPicker label={period.label} fromStr={period.fromStr} toStr={period.toStr} tab={tab === "overview" ? undefined : tab} range={sp.from ? "custom" : sp.range} className={cls} />;
  const t = r.totals;
  const nothing = t.rentDue === 0 && t.collected === 0 && t.expenses === 0;
  const empty = <EmptyState icon={BarChart3} title="No money moved in this period" body="Reports fill in from recorded rent payments and approved expenses. Pick another period, or record a payment or expense first." />;

  return (
    <Screen title="Financial Reports" mobileTitle="Reports" subtitle="Track income, expenses and property performance." tabs={phoneTabs}
      actions={<>{picker()}{canExport && <ExportMenu fromStr={period.fromStr} toStr={period.toStr} />}</>}>
      {/* ── Phone (mockup 20) ── */}
      <div className="lg:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[26px] font-semibold text-navy-900">{tab === "income" ? "Income" : tab === "expenses" ? "Expenses" : "Financial Summary"}</h2>
            <p className="text-muted">{period.label}</p>
          </div>
          {picker("shrink-0 [&_summary>span]:hidden")}
        </div>
        <div className="mt-5">
          {nothing ? empty : tab === "income" ? <PhoneIncome r={r} /> : tab === "expenses" ? <PhoneExpenses r={r} /> : <PhoneOverview r={r} />}
        </div>
        {canExport && <ExportMenu fromStr={period.fromStr} toStr={period.toStr} fab />}
      </div>

      {/* ── Desktop (mockup 23) ── */}
      <div className="hidden lg:block">
        <div className="mb-6"><PillTabs items={desktopTabs} /></div>
        {nothing ? <Card>{empty}</Card> : tab === "income" ? <DeskIncome r={r} /> : tab === "expenses" ? <DeskExpenses r={r} /> : tab === "properties" ? <DeskProperties r={r} /> : <DeskOverview r={r} />}
      </div>
    </Screen>
  );
}

/* ───────────── Phone ───────────── */

function Tile({ icon, tone, label, value }: { icon: typeof Coins; tone: Tone; label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-lavender-100/80 p-3.5">
      <IconTile icon={icon} tone={tone} size="sm" />
      <p className="mt-3 truncate text-sm text-muted">{label}</p>
      <p className="truncate text-lg font-semibold text-navy-900">{value}</p>
    </div>
  );
}

function PhoneOverview({ r }: { r: Report }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Tile icon={Coins} tone="amber" label="Rent Collected" value={`RWF ${formatCompact(r.totals.collected)}`} />
        <Tile icon={Users} tone="green" label="Occupancy Rate" value={`${r.occupancy.rate}%`} />
        <Tile icon={Wrench} tone="coral" label="Maintenance Cost" value={`RWF ${formatCompact(r.maintenanceCost)}`} />
        <Tile icon={BarChart3} tone="violet" label="Net Income" value={`RWF ${formatCompact(r.totals.net)}`} />
      </div>
      <section className="mt-5 rounded-3xl bg-lavender-100/80 p-4">
        <h3 className="mb-2 text-lg font-semibold text-navy-900">Rent Collection Trend</h3>
        <TrendArea data={r.months} dataKey="revenue" label="Collected" height={190} />
      </section>
      <TopProperties r={r} />
    </>
  );
}

function TopProperties({ r }: { r: Report }) {
  const top = [...r.properties].sort((a, b) => b.income - a.income).slice(0, 4);
  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between"><h3 className="text-xl font-semibold text-navy-900">Top Performing Properties</h3><Link href="/reports?tab=properties" className="text-coral-600 lg:hidden">See all ›</Link></div>
      <ul className="divide-y divide-lavender-200">
        {top.map((p, i) => (
          <li key={p.id}>
            <Link href={`/properties/${p.id}`} className="flex items-center gap-4 py-3">
              <IconTile icon={Building2} tone={i % 2 ? "amber" : "violet"} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-semibold text-navy-900">{p.name}</span><span className="block truncate text-sm text-muted">{p.units} units · {p.occupancy}% occupied · RWF {formatCompact(p.income)}</span></span>
              <Change v={p.change} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PhoneIncome({ r }: { r: Report }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Tile icon={Coins} tone="amber" label="Collected" value={`RWF ${formatCompact(r.totals.collected)}`} />
        <Tile icon={Wallet} tone="violet" label="Rent Due" value={`RWF ${formatCompact(r.totals.rentDue)}`} />
        <Tile icon={AlertCircle} tone="coral" label="Outstanding" value={`RWF ${formatCompact(r.totals.outstanding)}`} />
        <Tile icon={Percent} tone="green" label="Collection Rate" value={r.totals.collectionRate == null ? "—" : `${r.totals.collectionRate}%`} />
      </div>
      <section className="mt-5 rounded-3xl bg-lavender-100/80 p-4">
        <h3 className="mb-2 text-lg font-semibold text-navy-900">Money Received</h3>
        <TrendArea data={r.months} dataKey="revenue" label="Collected" height={190} />
      </section>
      <Distribution r={r} />
      <TopProperties r={r} />
    </>
  );
}

function PhoneExpenses({ r }: { r: Report }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Tile icon={Layers} tone="coral" label="Total Expenses" value={`RWF ${formatCompact(r.totals.expenses)}`} />
        <Tile icon={Wrench} tone="amber" label="Maintenance" value={`RWF ${formatCompact(r.maintenanceCost)}`} />
        <Tile icon={Building2} tone="violet" label="Company-wide" value={`RWF ${formatCompact(r.orgWideExpenses)}`} />
        <Tile icon={BarChart3} tone="green" label="Net Income" value={`RWF ${formatCompact(r.totals.net)}`} />
      </div>
      <section className="mt-5 rounded-3xl bg-lavender-100/80 p-4">
        <h3 className="mb-2 text-lg font-semibold text-navy-900">Monthly Spending</h3>
        <TrendArea data={r.months} dataKey="expenses" label="Spent" height={190} />
      </section>
      <Categories r={r} className="mt-6" />
      <RecentExpenses r={r} className="mt-6" />
    </>
  );
}

/* ───────────── Shared ───────────── */

function Change({ v }: { v: number | null }) {
  if (v == null) return null; // nothing to compare with in the previous period
  const up = v >= 0;
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium", up ? "bg-success-50 text-success-600" : "bg-danger-50 text-danger-600")}>{up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}{up ? "+" : ""}{v}%</span>;
}

function Distribution({ r, desk }: { r: Report; desk?: boolean }) {
  const body = r.distribution.length === 0 ? <p className="py-6 text-sm text-muted">No rent received in this period.</p> : (
    <div className={cn("flex items-center gap-6", !desk && "flex-col")}>
      <Donut data={r.distribution} center={formatCompact(r.totals.collected)} />
      <ul className="w-full flex-1 space-y-3 text-sm">
        {r.distribution.map((d, i) => (
          <li key={d.name} className="flex items-start gap-3">
            <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }} />
            <span className="min-w-0 flex-1"><span className="block text-navy-900">{d.name}</span><span className="block text-xs text-muted" title={formatRWF(d.amount)}>RWF {formatCompact(d.amount)}</span></span>
            <span className="font-medium text-navy-900">{d.share}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
  return desk ? <Card><CardHeader title="Income Distribution" action={<span className="text-sm text-muted">By property type</span>} />{body}</Card>
    : <section className="mt-6 rounded-3xl bg-lavender-100/80 p-4"><h3 className="mb-3 text-lg font-semibold text-navy-900">Income by Property Type</h3>{body}</section>;
}

function Categories({ r, className }: { r: Report; className?: string }) {
  return (
    <section className={className}>
      <h3 className="mb-3 text-xl font-semibold text-navy-900">Expense Categories</h3>
      {r.categories.length === 0 ? <p className="text-sm text-muted">No approved expenses in this period.</p> : (
        <ul className="space-y-3">
          {r.categories.map((c) => (
            <li key={c.id} className="flex items-center gap-3 text-sm">
              <ExpenseIcon category={c.key} />
              <span className="min-w-0 flex-1"><span className="block truncate text-navy-900">{c.name}</span><span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-lavender-200"><span className="block h-full rounded-full bg-coral-500" style={{ width: `${c.share}%` }} /></span></span>
              <span className="w-10 text-right text-muted">{c.share}%</span>
              <span className="w-28 text-right font-medium text-navy-900">{formatRWF(c.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentExpenses({ r, className, card }: { r: Report; className?: string; card?: boolean }) {
  const list = r.recentExpenses.length === 0 ? <p className="text-sm text-muted">No approved expenses in this period.</p> : (
    <ul className="space-y-1">
      {r.recentExpenses.map((e) => (
        <li key={e.id}>
          <Link href={`/expenses/${e.id}`} className="flex items-center gap-3 rounded-2xl py-2 hover:bg-lavender-100/60">
            <ExpenseIcon category={e.category.key} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-navy-900">{e.title}</span><span className="block text-xs text-muted">{formatDate(e.paidAt)}</span></span>
            <span className="text-sm font-semibold text-navy-900">{formatRWF(e.amount)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
  if (card) return <Card className={className}><CardHeader title="Recent Expenses" action={<Link href="/expenses" className="text-sm text-coral-600">See all →</Link>} />{list}</Card>;
  return <section className={className}><div className="mb-2 flex items-center justify-between"><h3 className="text-xl font-semibold text-navy-900">Recent Expenses</h3><Link href="/expenses" className="text-coral-600">See all ›</Link></div>{list}</section>;
}

/* ───────────── Desktop ───────────── */

function Kpis({ r }: { r: Report }) {
  const t = r.totals, d = r.deltas, vs = "vs. previous period";
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
      <StatCard icon={Wallet} tone="violet" label="Rent Due" value={formatRWF(t.rentDue)} delta={d.rentDue} compact deltaLabel={vs} />
      <StatCard icon={Coins} tone="blue" label="Collected Rent" compact value={formatRWF(t.collected)} delta={d.collected} deltaLabel={vs} />
      <StatCard icon={AlertCircle} tone="coral" label="Outstanding Balance" compact value={formatRWF(t.outstanding)} delta={d.outstanding} deltaLabel={vs} inverse />
      <StatCard icon={Layers} tone="lavender" label="Total Expenses" value={formatRWF(t.expenses)} delta={d.expenses} compact deltaLabel={vs} inverse />
      <StatCard icon={BarChart3} tone="coral" label="Net Income" value={formatRWF(t.net)} delta={d.net} compact deltaLabel={vs} highlight />
    </div>
  );
}

function PropertyTable({ r, full }: { r: Report; full?: boolean }) {
  const rows = full ? r.properties : r.properties.slice(0, 5);
  return (
    <Card>
      <CardHeader title="Property Performance" action={!full && r.properties.length > 0 && <Link href="/reports?tab=properties" className="text-sm text-coral-600">See all →</Link>} />
      {rows.length === 0 ? <p className="text-sm text-muted">No properties yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted [&>th]:px-2 [&>th:first-child]:pl-0"><th className="pb-3 font-normal">Property</th><th className="pb-3 font-normal">Units</th><th className="pb-3 font-normal">Occupancy</th><th className="pb-3 text-right font-normal">Income</th><th className="pb-3 text-right font-normal">Expenses</th><th className="pb-3 text-right font-normal">Net Income</th>{full && <th className="pb-3 text-right font-normal">Income change</th>}</tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-t border-lavender-200 [&>td]:px-2 [&>td:first-child]:pl-0">
                  <td className="py-3">
                    <Link href={`/properties/${p.id}`} className="flex items-center gap-3 hover:opacity-80">
                      {p.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.photo} alt="" className="size-11 rounded-xl object-cover" loading="lazy" />
                      ) : <IconTile icon={Building2} tone="violet" />}
                      <span className="min-w-36"><span className="block font-medium text-navy-900">{p.name}</span><span className="block text-xs text-muted">{p.place || p.type}</span></span>
                    </Link>
                  </td>
                  <td className="py-3 text-navy-900">{p.units}</td>
                  <td className="py-3"><span className={cn("rounded-full px-3 py-1 text-xs font-medium", p.occupancy >= 90 ? "bg-success-50 text-success-700" : "bg-lavender-200 text-navy-900")}>{p.occupancy}%</span></td>
                  <td className="py-3 text-right whitespace-nowrap text-navy-900">{formatRWF(p.income)}</td>
                  <td className="py-3 text-right whitespace-nowrap text-navy-900">{formatRWF(p.expenses)}</td>
                  <td className="py-3 text-right"><span className={cn("rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap", p.net >= 0 ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-600")}>{formatRWF(p.net)}</span></td>
                  {full && <td className="py-3 text-right"><Change v={p.change} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
          {full && r.orgWideExpenses > 0 && <p className="mt-4 text-sm text-muted">Company-wide expenses not tied to one property: <span className="font-medium text-navy-900">{formatRWF(r.orgWideExpenses)}</span>. They count in total expenses and net income above.</p>}
        </div>
      )}
    </Card>
  );
}

function DeskOverview({ r }: { r: Report }) {
  return (
    <>
      <Kpis r={r} />
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card><CardHeader title="Monthly Revenue & Expenses" /><RevenueExpenseBars data={r.months} /></Card>
        <Distribution r={r} desk />
      </div>
      <div className="mt-6 grid items-start gap-6 2xl:grid-cols-[1.6fr_1fr]">
        <PropertyTable r={r} />
        <RecentExpenses r={r} card />
      </div>
    </>
  );
}

function DeskIncome({ r }: { r: Report }) {
  const t = r.totals;
  return (
    <>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard icon={Wallet} tone="violet" label="Rent Due" value={formatRWF(t.rentDue)} delta={r.deltas.rentDue} deltaLabel="vs. previous period" />
        <StatCard icon={Coins} tone="blue" label="Collected" value={formatRWF(t.collected)} delta={r.deltas.collected} deltaLabel="vs. previous period" caption={`${t.payments} ${t.payments === 1 ? "payment" : "payments"}`} />
        <StatCard icon={AlertCircle} tone="coral" label="Outstanding (from this period)" value={formatRWF(t.outstanding)} delta={r.deltas.outstanding} deltaLabel="vs. previous period" inverse />
        <StatCard icon={Percent} tone="green" label="Collection Rate" value={t.collectionRate == null ? "—" : `${t.collectionRate}%`} caption={r.previous.collectionRate == null ? "Share of rent due that is paid" : `${r.previous.collectionRate}% in the previous period`} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card><CardHeader title="Money Received per Month" /><TrendArea data={r.months} dataKey="revenue" label="Collected" height={260} /></Card>
        <Distribution r={r} desk />
      </div>
      <div className="mt-6"><PropertyTable r={r} full /></div>
    </>
  );
}

function DeskExpenses({ r }: { r: Report }) {
  const t = r.totals;
  return (
    <>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard icon={Layers} tone="coral" label="Total Expenses" value={formatRWF(t.expenses)} delta={r.deltas.expenses} deltaLabel="vs. previous period" inverse />
        <StatCard icon={Wrench} tone="amber" label="Maintenance Cost" value={formatRWF(r.maintenanceCost)} caption={t.expenses ? `${Math.round((r.maintenanceCost / t.expenses) * 100)}% of expenses` : undefined} />
        <StatCard icon={Building2} tone="violet" label="Company-wide" value={formatRWF(r.orgWideExpenses)} caption="Not tied to one property" />
        <StatCard icon={Receipt} tone="green" label="Expense Ratio" value={t.collected ? `${Math.round((t.expenses / t.collected) * 100)}%` : "—"} caption="Expenses ÷ rent collected" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card><CardHeader title="Monthly Revenue & Expenses" /><RevenueExpenseBars data={r.months} /></Card>
        <Card><Categories r={r} /></Card>
      </div>
      <div className="mt-6"><RecentExpenses r={r} card /></div>
    </>
  );
}

function DeskProperties({ r }: { r: Report }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard icon={Building2} tone="violet" label="Properties" value={String(r.properties.length)} />
        <StatCard icon={Users} tone="green" label="Occupancy" value={`${r.occupancy.rate}%`} caption={`${r.occupancy.occupied} of ${r.occupancy.units} units occupied`} />
        <StatCard icon={Coins} tone="blue" label="Collected" value={formatRWF(r.totals.collected)} />
        <StatCard icon={BarChart3} tone="coral" label="Net Income" value={formatRWF(r.totals.net)} highlight />
      </div>
      <div className="mt-6"><PropertyTable r={r} full /></div>
    </>
  );
}
