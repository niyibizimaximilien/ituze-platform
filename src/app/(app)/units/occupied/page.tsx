import Link from "next/link";
import { CalendarDays, CheckCircle2, Coins, Home, KeyRound, UserPlus } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Fab, SeeMore } from "@/components/ui/misc";
import { ReminderButtons } from "@/components/ui/reminder-buttons";
import { StatCard } from "@/components/ui/stat";
import { formatDate, formatRWF } from "@/lib/format";
import { requireActor, getViewer } from "@/server/auth/current";
import { occupiedOverview } from "@/server/services/units";

export const metadata = { title: "Occupied Units" };
const SHORT = 3;

export default async function OccupiedUnitsPage({ searchParams }: { searchParams: Promise<{ due?: string; paid?: string }> }) {
  const actor = await requireActor("units.view");
  const [sp, data, viewer] = await Promise.all([searchParams, occupiedOverview(actor), getViewer()]);
  const canRemind = actor.permissions.has("arrears.follow_up");
  const canAddTenant = actor.permissions.has("tenants.manage") && actor.permissions.has("leases.manage");
  const dueTotal = data.dueSoon.reduce((s, d) => s + d.balance, 0);
  const paidTotal = data.recentlyPaid.reduce((s, p) => s + p.amount, 0);
  const due = sp.due ? data.dueSoon : data.dueSoon.slice(0, SHORT);
  const paid = sp.paid ? data.recentlyPaid : data.recentlyPaid.slice(0, SHORT);
  const dueLine = (d: (typeof data.dueSoon)[number]) => (d.state === "OVERDUE" ? `Overdue since ${formatDate(d.dueDate)}` : `Next due: ${formatDate(d.dueDate)}`);

  return (
    <Screen
      title="Occupied Units"
      mobileTitle="Ituze"
      subtitle={`${data.occupied} units occupied · who pays next and who just paid`}
      tabs={[
        { label: "Overview", href: "/units/occupied", active: true },
        { label: "Units", href: "/units", active: false },
        { label: "Tenants", href: "/tenants", active: false },
      ]}
    >
      {/* ── Phone (mockup 8) ── */}
      <div className="lg:hidden">
        <h2 className="text-[22px] font-semibold text-navy-900">Occupied Units</h2>
        <p className="text-muted">Total Occupied: {data.occupied} Units</p>
        {data.occupied === 0 ? (
          <EmptyState className="mt-6" icon={Home} title="No occupied units yet" body="When you add a tenant to a unit, it shows here with its rent dates." />
        ) : (
          <>
            <Section title="Due Soon" count={data.dueSoon.length} caption="Rentals with upcoming payments">
              {due.length === 0 ? <p className="text-sm text-muted">No rent falls due in the next 7 days.</p> : due.map((d) => (
                <Row key={d.id} href={`/tenants/${d.lease.tenant.id}`} name={d.lease.tenant.fullName} photo={d.lease.tenant.photoUrl} unit={d.lease.unit.name} line={dueLine(d)} lineClass={d.state === "OVERDUE" ? "text-danger-600" : undefined} icon={<CalendarDays className="size-7 text-coral-500" strokeWidth={1.5} />} />
              ))}
              {data.dueSoon.length > SHORT && !sp.due && <SeeMore href="/units/occupied?due=1" />}
            </Section>
            <Section title="Recently Paid" count={data.recentlyPaid.length} caption="Units with recent rent payments">
              {paid.length === 0 ? <p className="text-sm text-muted">No payments in the last 30 days.</p> : paid.map((p) => (
                <Row key={p.id} href={`/tenants/${p.lease.tenant.id}`} name={p.lease.tenant.fullName} photo={p.lease.tenant.photoUrl} unit={p.lease.unit.name} line={`Paid on: ${formatDate(p.paidAt)}`} icon={<CheckCircle2 className="size-7 text-success-600" strokeWidth={1.5} />} />
              ))}
              {data.recentlyPaid.length > SHORT && !sp.paid && <SeeMore href="/units/occupied?paid=1" />}
            </Section>
          </>
        )}
        {canAddTenant && <Fab href="/tenants/new" label="Add tenant" />}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden space-y-6 lg:block">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard icon={KeyRound} tone="violet" label="Occupied units" value={data.occupied} />
          <StatCard icon={CalendarDays} tone="coral" label="Due in 7 days or late" value={data.dueSoon.length} caption={`${data.dueSoon.filter((d) => d.state === "OVERDUE").length} already late`} />
          <StatCard icon={Coins} tone="amber" label="Amount due soon" value={formatRWF(dueTotal)} highlight={dueTotal > 0} />
          <StatCard icon={CheckCircle2} tone="green" label="Paid in last 30 days" value={formatRWF(paidTotal)} caption={`${data.recentlyPaid.length} units`} />
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader title={<span className="flex items-center gap-2">Due Soon <Badge tone="red">{data.dueSoon.length}</Badge></span>} action={<SeeMore href="/arrears">Arrears</SeeMore>} />
            {data.dueSoon.length === 0 ? <p className="py-8 text-center text-muted">No rent falls due in the next 7 days.</p> : (
              <ul className="divide-y divide-lavender-200">
                {data.dueSoon.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 py-3">
                    <Link href={`/tenants/${d.lease.tenant.id}`} className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-80">
                      <Avatar name={d.lease.tenant.fullName} src={d.lease.tenant.photoUrl} size={44} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-navy-900">{d.lease.unit.name} · {d.lease.tenant.fullName}</span>
                        <span className={d.state === "OVERDUE" ? "block text-xs text-danger-600" : "block text-xs text-muted"}>{d.lease.property.name} · {dueLine(d)}</span>
                      </span>
                    </Link>
                    <span className="text-sm font-semibold text-navy-900">{formatRWF(d.balance)}</span>
                    {canRemind && <ReminderButtons compact tenantId={d.lease.tenant.id} leaseId={d.lease.id} phone={d.lease.tenant.phone} tenantName={d.lease.tenant.fullName} amount={d.balance} unit={d.lease.unit.name} property={d.lease.property.name} dueDate={d.dueDate} overdue={d.state === "OVERDUE"} orgName={viewer?.orgName} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={<span className="flex items-center gap-2">Recently Paid <Badge tone="green">{data.recentlyPaid.length}</Badge></span>} action={<SeeMore href="/payments">Payments</SeeMore>} />
            {data.recentlyPaid.length === 0 ? <p className="py-8 text-center text-muted">No payments in the last 30 days.</p> : (
              <ul className="divide-y divide-lavender-200">
                {data.recentlyPaid.map((p) => (
                  <li key={p.id}>
                    <Link href={`/tenants/${p.lease.tenant.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                      <Avatar name={p.lease.tenant.fullName} src={p.lease.tenant.photoUrl} size={44} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-navy-900">{p.lease.unit.name} · {p.lease.tenant.fullName}</span>
                        <span className="block text-xs text-muted">{p.lease.property.name} · Paid on {formatDate(p.paidAt)}</span>
                      </span>
                      <span className="text-sm font-semibold text-success-700">+{formatRWF(p.amount)}</span>
                      <CheckCircle2 className="size-5 text-success-600" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        {canAddTenant && (
          <p className="text-sm text-muted"><Link href="/tenants/new" className="inline-flex items-center gap-1 font-medium text-coral-600"><UserPlus className="size-4" /> Add a tenant</Link> to fill a vacant unit.</p>
        )}
      </div>
    </Screen>
  );
}

function Section({ title, count, caption, children }: { title: string; count: number; caption: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="flex items-center gap-2 text-xl font-semibold text-navy-900">
        {title}
        {count > 0 && <span className="inline-flex size-6 items-center justify-center rounded-full bg-coral-500 text-xs text-white">{count}</span>}
      </h3>
      <p className="text-sm text-muted">{caption}</p>
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function Row({ href, name, photo, unit, line, lineClass, icon }: { href: string; name: string; photo: string | null; unit: string; line: string; lineClass?: string; icon: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
      <Avatar name={name} src={photo} size={52} />
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold text-navy-900">{unit}</span>
        <span className="block truncate text-[15px] text-navy-700">{name}</span>
        <span className={`block text-sm ${lineClass ?? "text-muted"}`}>{line}</span>
      </span>
      {icon}
    </Link>
  );
}
