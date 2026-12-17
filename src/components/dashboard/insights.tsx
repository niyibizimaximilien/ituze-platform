import Link from "next/link";
import { AlertTriangle, Building2, CalendarClock, CheckCircle2, FileText, Home, Plus, TrendingDown, TrendingUp, UserPlus, Wallet, Wrench } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { ReminderButtons } from "@/components/ui/reminder-buttons";
import { cn } from "@/lib/cn";
import { daysBetween, kigaliToday } from "@/lib/dates";
import { formatCompact, formatDate, formatRWF } from "@/lib/format";
import type { Insights } from "@/server/services/insights";

function Source({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 text-[11px] text-subtle">Source: {children}</p>;
}

/** Today's to-do: late rent (with one-click reminders), leases ending within 30 days, urgent repairs. */
export function TodoPanel({ data, canRemind, orgName, className }: { data: Insights; canRemind: boolean; orgName?: string; className?: string }) {
  const { overdue, ending, urgent, overdueTotal } = data.todo;
  const today = kigaliToday();
  const total = overdue.length + ending.length + urgent.length;
  return (
    <Card className={className}>
      <CardHeader title={<span className="flex items-center gap-2">Today&apos;s to-do {total > 0 && <Badge tone="coral">{total}</Badge>}</span>} />
      {total === 0 ? (
        <p className="flex items-center gap-2 py-6 text-success-700"><CheckCircle2 className="size-5" /> Nothing needs you today: no late rent, no leases ending within 30 days, no urgent repairs.</p>
      ) : (
        <div className="space-y-5">
          {data.visible.arrears && overdue.length > 0 && (
            <Group icon={AlertTriangle} tone="text-danger-600" title={`Rent overdue · ${formatRWF(overdueTotal)}`} href="/arrears">
              {overdue.slice(0, 5).map((o) => (
                <li key={o.tenant.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <Link href={`/tenants/${o.tenant.id}`} className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-80">
                    <Avatar name={o.tenant.fullName} src={o.tenant.photoUrl} size={36} round />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-navy-900">{o.tenant.fullName}</span>
                      <span className="block truncate text-xs text-muted">{o.property} · {o.unit} · {daysBetween(o.oldest, today)} days late</span>
                    </span>
                  </Link>
                  <span className="text-sm font-semibold text-danger-600">{formatRWF(o.amount)}</span>
                  {canRemind && <ReminderButtons compact tenantId={o.tenant.id} phone={o.tenant.phone} tenantName={o.tenant.fullName} amount={o.amount} unit={o.unit} property={o.property} dueDate={o.oldest} overdue orgName={orgName} />}
                </li>
              ))}
            </Group>
          )}
          {ending.length > 0 && (
            <Group icon={CalendarClock} tone="text-warning-600" title={`Leases ending within 30 days · ${ending.length}`} href="/leases?tab=expiring">
              {ending.slice(0, 5).map((l) => (
                <li key={l.id}>
                  <Link href={`/leases/${l.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                    <Avatar name={l.tenant.fullName} src={l.tenant.photoUrl} size={36} round />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-navy-900">{l.tenant.fullName}</span>
                      <span className="block truncate text-xs text-muted">{l.property.name} · {l.unit.name}</span>
                    </span>
                    <span className="text-right text-xs"><span className="block text-navy-900">{formatDate(l.endDate)}</span><span className="text-warning-600">{daysBetween(today, l.endDate)} days</span></span>
                  </Link>
                </li>
              ))}
            </Group>
          )}
          {data.visible.maintenance && urgent.length > 0 && (
            <Group icon={Wrench} tone="text-coral-500" title={`Urgent repairs · ${urgent.length}`} href="/maintenance">
              {urgent.map((r) => (
                <li key={r.id}>
                  <Link href={`/maintenance/${r.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-navy-900">{r.title}</span>
                      <span className="block truncate text-xs text-muted">{r.property.name}{r.unit ? ` · ${r.unit.name}` : ""} · reported {formatDate(r.reportedAt)}</span>
                    </span>
                    <Badge tone={r.priority === "URGENT" ? "red" : "amber"}>{r.priority === "URGENT" ? "Urgent" : "High"}</Badge>
                  </Link>
                </li>
              ))}
            </Group>
          )}
        </div>
      )}
      <Source>rent schedules past their grace period, active leases, open high/urgent repair requests</Source>
    </Card>
  );
}

function Group({ icon: Icon, tone, title, href, children }: { icon: typeof Wrench; tone: string; title: string; href: string; children: React.ReactNode }) {
  return (
    <section>
      <Link href={href} className="flex items-center gap-2 text-sm font-semibold text-navy-900 hover:text-coral-600"><Icon className={cn("size-4", tone)} />{title}</Link>
      <ul className="mt-1 divide-y divide-lavender-200">{children}</ul>
    </section>
  );
}

export function QuickActions({ perms, className }: { perms: ReadonlySet<string>; className?: string }) {
  const items = [
    perms.has("payments.record") && { href: "/payments/new", label: "Record payment", icon: Wallet, tone: "bg-success-600" },
    perms.has("leases.manage") && { href: "/leases/new", label: "New lease", icon: FileText, tone: "bg-warning-600" },
    perms.has("tenants.manage") && { href: "/tenants/new", label: "Add tenant", icon: UserPlus, tone: "bg-[#3d7bff]" },
    perms.has("properties.manage") && { href: "/properties/new", label: "Add property", icon: Building2, tone: "bg-[#7b4dff]" },
    perms.has("units.manage") && { href: "/units/new", label: "Add unit", icon: Home, tone: "bg-coral-500" },
    perms.has("maintenance.create") && { href: "/maintenance/new", label: "Log repair", icon: Wrench, tone: "bg-[#e0567a]" },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Home; tone: string }[];
  if (!items.length) return null;
  return (
    <Card className={className}>
      <CardHeader title="Quick actions" />
      <div className="grid grid-cols-3 gap-3">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="flex flex-col items-center gap-2 rounded-2xl p-2 text-center text-xs font-medium text-navy-900 hover:bg-lavender-100">
            <span className={cn("relative inline-flex size-12 items-center justify-center rounded-2xl text-white", i.tone)}><i.icon className="size-6" strokeWidth={1.75} /><Plus className="absolute -right-1 -bottom-1 size-4 rounded-full bg-white p-0.5 text-navy-900" /></span>
            {i.label}
          </Link>
        ))}
      </div>
    </Card>
  );
}

export function CollectionPanel({ data, className }: { data: Insights; className?: string }) {
  const { thisMonth, lastMonth, due, paid } = data.collection;
  const delta = thisMonth != null && lastMonth != null ? thisMonth - lastMonth : null;
  return (
    <Card className={className}>
      <CardHeader title="Collection rate" />
      {thisMonth == null ? <p className="text-sm text-muted">No rent falls due this month yet.</p> : (
        <>
          <div className="flex items-end gap-3">
            <span className="text-4xl font-bold text-navy-900">{thisMonth}%</span>
            {delta != null && (
              <span className={cn("mb-1 inline-flex items-center gap-1 text-sm font-medium", delta >= 0 ? "text-success-600" : "text-danger-600")}>
                {delta >= 0 ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}{delta >= 0 ? "+" : ""}{delta} pts vs last month ({lastMonth}%)
              </span>
            )}
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-lavender-200"><div className="h-full rounded-full bg-success-600" style={{ width: `${Math.min(100, thisMonth)}%` }} /></div>
          <p className="mt-2 text-sm text-muted">{formatRWF(paid)} paid of {formatRWF(due)} due this month</p>
        </>
      )}
      <Source>rent schedules due this month and their paid amounts</Source>
    </Card>
  );
}

export function VacancyPanel({ data, className }: { data: Insights; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader title="Vacancy cost" action={<Link href="/units?status=AVAILABLE" className="text-sm text-coral-600">See units</Link>} />
      <p className="text-3xl font-bold text-danger-600">{formatRWF(data.vacancy.monthly)}</p>
      <p className="mt-1 text-sm text-muted">{data.vacancy.units === 0 ? "Every rentable unit is let." : `Rent lost each month on ${data.vacancy.units} vacant ${data.vacancy.units === 1 ? "unit" : "units"}`}</p>
      <Source>asking rent of units marked vacant</Source>
    </Card>
  );
}

export function AgeingPanel({ data, className }: { data: Insights; className?: string }) {
  const { d0_30, d31_60, d60 } = data.ageing;
  const total = d0_30 + d31_60 + d60;
  const rows = [
    { label: "0–30 days", value: d0_30, bar: "bg-warning-600" },
    { label: "31–60 days", value: d31_60, bar: "bg-coral-500" },
    { label: "60+ days", value: d60, bar: "bg-danger-600" },
  ];
  return (
    <Card className={className}>
      <CardHeader title="Arrears ageing" action={<span className="text-sm font-semibold text-navy-900">{formatRWF(total)}</span>} />
      {total === 0 ? <p className="py-4 text-sm text-success-700">No unpaid rent. Everyone is up to date.</p> : (
        <ul className="space-y-4">
          {rows.map((r) => (
            <li key={r.label}>
              <div className="flex justify-between text-sm"><span className="text-muted">{r.label} late</span><span className="font-semibold text-navy-900">{formatRWF(r.value)}</span></div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-lavender-200"><div className={cn("h-full rounded-full", r.bar)} style={{ width: `${total ? (r.value / total) * 100 : 0}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
      <Source>unpaid rent schedule balances, by days since each due date</Source>
    </Card>
  );
}

export function NetIncomePanel({ data, monthLabel, className }: { data: Insights; monthLabel: string; className?: string }) {
  const rows = data.netByProperty;
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  return (
    <Card className={className}>
      <CardHeader title="Net income per property" action={<span className="text-sm text-muted">{monthLabel}</span>} />
      {rows.length === 0 ? <p className="py-4 text-sm text-muted">No properties yet.</p> : (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted"><th className="pb-2 font-normal">Property</th><th className="pb-2 text-right font-normal">Rent in</th><th className="pb-2 text-right font-normal">Expenses</th><th className="pb-2 text-right font-normal">Net</th><th className="w-28 pb-2" /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-lavender-200">
                <td className="py-2.5"><Link href={`/properties/${r.id}`} className="font-medium text-navy-900 hover:text-coral-600">{r.name}</Link></td>
                <td className="py-2.5 text-right text-navy-700">{formatCompact(r.income)}</td>
                <td className="py-2.5 text-right text-navy-700">{formatCompact(r.expenses)}</td>
                <td className={cn("py-2.5 text-right font-semibold", r.net < 0 ? "text-danger-600" : "text-navy-900")}>{formatRWF(r.net)}</td>
                <td className="py-2.5 pl-3"><div className="h-2 overflow-hidden rounded-full bg-lavender-200"><div className={cn("h-full rounded-full", r.net < 0 ? "bg-danger-600" : "bg-success-600")} style={{ width: `${(Math.abs(r.net) / max) * 100}%` }} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Source>completed payments and approved expenses dated this month; weakest buildings first</Source>
    </Card>
  );
}

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Month grid of rent due dates (desktop) / dated list (phone). */
export function RentCalendar({ data, monthLabel, className }: { data: Insights; monthLabel: string; className?: string }) {
  const { year, month, today, days } = data.calendar;
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay(); // 0 = Sun
  const lead = (first + 6) % 7;
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const dated = Object.entries(days).map(([d, list]) => ({ d: Number(d), list })).sort((a, b) => a.d - b.d);
  return (
    <Card className={className}>
      <CardHeader title="Rent calendar" action={<span className="text-sm text-muted">{monthLabel}</span>} />
      {dated.length === 0 ? <p className="py-4 text-sm text-muted">No rent is due this month.</p> : (
        <>
          <div className="hidden lg:block">
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted">{WEEK.map((w) => <span key={w} className="pb-1">{w}</span>)}</div>
            <div className="grid grid-cols-7 gap-1.5">
              {cells.map((d, i) => {
                const list = d ? days[d] ?? [] : [];
                return (
                  <div key={i} className={cn("min-h-20 rounded-xl p-1.5 text-left", d ? "bg-lavender-100/70" : "", d === today && "ring-2 ring-coral-500")}>
                    {d && <span className="text-xs font-semibold text-navy-900">{d}</span>}
                    <ul className="mt-0.5 space-y-0.5">
                      {list.slice(0, 3).map((e) => (
                        <li key={e.id}>
                          <Link href={`/tenants/${e.tenantId}`} title={`${e.tenant} · ${e.unit} · ${formatRWF(e.amount)}`} className={cn("block truncate rounded-md px-1 text-[10.5px] leading-4", e.paid ? "bg-success-50 text-success-700" : e.late ? "bg-danger-50 text-danger-600" : "bg-white text-navy-900")}>
                            {e.unit} · {e.tenant.split(" ")[0]}
                          </Link>
                        </li>
                      ))}
                      {list.length > 3 && <li className="px-1 text-[10.5px] text-muted">+{list.length - 3} more</li>}
                    </ul>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 flex gap-4 text-xs text-muted">
              <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-success-50 ring-1 ring-success-600/40" />Paid</span>
              <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-white ring-1 ring-lavender-300" />Not yet due / due</span>
              <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-danger-50 ring-1 ring-danger-600/40" />Late</span>
            </p>
          </div>
          <ul className="space-y-3 lg:hidden">
            {dated.map(({ d, list }) => (
              <li key={d} className="flex gap-3">
                <span className={cn("flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-lavender-200 text-navy-900", d === today && "bg-coral-500 text-white")}><span className="text-base leading-none font-semibold">{d}</span></span>
                <ul className="min-w-0 flex-1 space-y-1">
                  {list.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link href={`/tenants/${e.tenantId}`} className="truncate text-navy-900">{e.unit} · {e.tenant}</Link>
                      <span className={e.paid ? "text-success-700" : e.late ? "text-danger-600" : "text-navy-700"}>{e.paid ? "Paid" : formatCompact(e.amount)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
      <Source>rent schedules due this month</Source>
    </Card>
  );
}
