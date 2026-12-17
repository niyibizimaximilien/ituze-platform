import Link from "next/link";
import { CalendarCheck, Plus } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, Fab, SearchBox } from "@/components/ui/misc";
import { ReminderButtons } from "@/components/ui/reminder-buttons";
import { PillTabs } from "@/components/ui/tabs";
import { PayBadge, paymentTabs } from "@/components/payments/payment-bits";
import { kigaliToday } from "@/lib/dates";
import { formatDate, formatRWF } from "@/lib/format";
import { getViewer, requireActor } from "@/server/auth/current";
import { dueList } from "@/server/services/payments";

export const metadata = { title: "Rent Due" };

type Search = { window?: string; q?: string };

export default async function DuePage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("payments.view");
  const sp = await searchParams;
  const win = sp.window === "overdue" || sp.window === "month" ? sp.window : "week";
  const [rows, viewer] = await Promise.all([
    dueList(actor, { aheadDays: win === "month" ? 30 : 7, overdueOnly: win === "overdue", q: sp.q?.trim() || undefined }),
    getViewer(),
  ]);
  const canRecord = actor.permissions.has("payments.record");
  const canRemind = actor.permissions.has("arrears.follow_up");
  const today = kigaliToday().getTime();
  const total = rows.reduce((s, r) => s + r.balance, 0);
  const filters = [
    { label: "Due this week", href: "/payments/due", active: win === "week" },
    { label: "Next 30 days", href: "/payments/due?window=month", active: win === "month" },
    { label: "Overdue only", href: "/payments/due?window=overdue", active: win === "overdue" },
  ];
  const line = (r: (typeof rows)[number]) => r.daysLate > 0 ? `${r.state === "OVERDUE" ? "Overdue" : "Due"} since ${formatDate(r.oldest)}${r.periods > 1 ? ` · ${r.periods} periods` : ""}` : r.oldest.getTime() === today ? "Due today" : `Due ${formatDate(r.oldest)}`;
  const empty = <EmptyState icon={CalendarCheck} title="Nothing due" body={win === "overdue" ? "No rent is overdue." : "No rent falls due in this window."} />;

  return (
    <Screen title="Rent Due" mobileTitle="Payments" subtitle="Rent to collect, oldest first. Record it or send a reminder." tabs={paymentTabs("due")}
      actions={canRecord && <ButtonLink href="/payments/new" icon={<Plus className="size-5" />}>Record Payment</ButtonLink>}>
      {/* ── Phone ── */}
      <div className="lg:hidden">
        <h2 className="text-[22px] font-semibold text-navy-900">Rent Due</h2>
        <p className="text-muted">{rows.length} {rows.length === 1 ? "lease" : "leases"} · {formatRWF(total)}</p>
        <div className="mt-4 -mx-1 overflow-x-auto px-1"><PillTabs items={filters} tone="coral" /></div>
        <div className="mt-5">
          {rows.length === 0 ? empty : (
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.lease.id} className="rounded-3xl bg-lavender-100/80 px-3 py-3">
                  <Link href={canRecord ? `/payments/new?lease=${r.lease.id}` : `/leases/${r.lease.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
                    <Avatar name={r.lease.tenant.fullName} src={r.lease.tenant.photoUrl} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg font-semibold text-navy-900">{r.lease.tenant.fullName}</span>
                      <span className="block truncate text-sm text-muted">Unit {r.lease.unit.name} · {r.lease.property.name}</span>
                      <span className={r.state === "OVERDUE" ? "block text-sm text-danger-600" : "block text-sm text-muted"}>{line(r)}</span>
                    </span>
                    <span className="shrink-0 text-right"><span className="block text-lg font-semibold text-navy-900">{formatRWF(r.balance)}</span><PayBadge status={r.state} className="mt-1" /></span>
                  </Link>
                  {canRemind && <div className="mt-3"><ReminderButtons tenantId={r.lease.tenant.id} leaseId={r.lease.id} phone={r.lease.tenant.phone} tenantName={r.lease.tenant.fullName} amount={r.balance} unit={r.lease.unit.name} property={r.lease.property.name} dueDate={r.oldest} overdue={r.state === "OVERDUE"} orgName={viewer?.orgName} /></div>}
                </li>
              ))}
            </ul>
          )}
        </div>
        {canRecord && <Fab href="/payments/new" label="Record payment" />}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:block">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3"><PillTabs items={paymentTabs("due")} /><PillTabs items={filters} tone="coral" /></div>
          <SearchBox q={sp.q} placeholder="Tenant, unit or property" hidden={{ window: win === "week" ? undefined : win }} />
        </div>
        <Card>
          <div className="mb-3 flex justify-between text-sm text-muted"><span>{rows.length} {rows.length === 1 ? "lease" : "leases"}</span><span>To collect: <b className="text-navy-900">{formatRWF(total)}</b></span></div>
          {rows.length === 0 ? empty : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Tenant</th><th className="pb-3 font-normal">Property / Unit</th><th className="pb-3 font-normal">Due</th><th className="pb-3 font-normal">Amount</th><th className="pb-3 font-normal">Status</th><th className="pb-3 font-normal">Actions</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.lease.id} className="border-t border-lavender-200">
                    <td className="py-3"><Link href={`/tenants/${r.lease.tenant.id}`} className="flex items-center gap-3 hover:opacity-80"><Avatar name={r.lease.tenant.fullName} src={r.lease.tenant.photoUrl} size={36} /><span className="font-semibold text-navy-900">{r.lease.tenant.fullName}</span></Link></td>
                    <td className="py-3 text-navy-900">{r.lease.property.name} · {r.lease.unit.name}</td>
                    <td className={r.state === "OVERDUE" ? "py-3 text-danger-600" : "py-3 text-muted"}>{line(r)}</td>
                    <td className="py-3 font-semibold whitespace-nowrap text-navy-900">{formatRWF(r.balance)}</td>
                    <td className="py-3"><PayBadge status={r.state} /></td>
                    <td className="py-3">
                      <span className="flex items-center gap-2">
                        {canRecord && <ButtonLink href={`/payments/new?lease=${r.lease.id}`} size="sm">Record</ButtonLink>}
                        {canRemind && <ReminderButtons compact tenantId={r.lease.tenant.id} leaseId={r.lease.id} phone={r.lease.tenant.phone} tenantName={r.lease.tenant.fullName} amount={r.balance} unit={r.lease.unit.name} property={r.lease.property.name} dueDate={r.oldest} overdue={r.state === "OVERDUE"} orgName={viewer?.orgName} />}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </Screen>
  );
}
