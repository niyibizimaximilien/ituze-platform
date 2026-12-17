import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, CircleAlert, Phone } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { ReminderButtons } from "@/components/ui/reminder-buttons";
import { StatCard } from "@/components/ui/stat";
import { FollowUpForm } from "@/components/forms/follow-up-form";
import { PayBadge } from "@/components/payments/payment-bits";
import { kigaliToday } from "@/lib/dates";
import { formatDate, formatRWF } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { NotFoundError } from "@/server/auth/context";
import { getViewer, requireActor } from "@/server/auth/current";
import { FOLLOW_UP_LABELS, getTenantArrears } from "@/server/services/arrears";
import { logFollowUpAction } from "../actions";

export const metadata = { title: "Tenant Arrears" };

const dt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kigali" });

export default async function TenantArrearsPage({ params, searchParams }: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ logged?: string }> }) {
  const actor = await requireActor("arrears.view");
  const [{ tenantId }, sp, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const data = await getTenantArrears(actor, tenantId).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { tenant: t, periods, overdueTotal, dueTotal, oldest, daysLate, followUps } = data;
  const canLog = actor.permissions.has("arrears.follow_up");
  const canRecord = actor.permissions.has("payments.record");
  const leaseOpts = [...new Map(periods.map((p) => [p.lease.id, { id: p.lease.id, label: `${p.lease.property.name} · ${p.lease.unit.name} (${p.lease.code})` }])).values()];
  const first = periods[0];
  const reminders = canLog && first && (
    <ReminderButtons tenantId={t.id} leaseId={first.lease.id} phone={t.phone} tenantName={t.fullName} amount={dueTotal} unit={first.lease.unit.name} property={first.lease.property.name} dueDate={first.dueDate} overdue={overdueTotal > 0} orgName={viewer?.orgName} />
  );

  const periodList = periods.length === 0 ? <p className="py-4 text-muted">Nothing owed right now.</p> : (
    <ul className="divide-y divide-lavender-200">
      {periods.map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
          <span><span className="block font-medium text-navy-900">{formatDate(p.periodStart)} – {formatDate(p.periodEnd)}</span><span className="text-muted">{p.lease.property.name} · {p.lease.unit.name} · due {formatDate(p.dueDate)}{p.daysLate > 0 ? ` · ${p.daysLate} days ago` : ""}</span></span>
          <span className="text-right"><span className="block font-semibold text-navy-900">{formatRWF(p.balance)}</span><PayBadge status={p.state} /></span>
        </li>
      ))}
    </ul>
  );
  const history = followUps.length === 0 ? <p className="py-4 text-muted">No follow-ups logged yet.</p> : (
    <ol className="space-y-4">
      {followUps.map((f) => (
        <li key={f.id} className="border-l-2 border-lavender-300 pl-4">
          <p className="text-sm font-medium text-navy-900">{FOLLOW_UP_LABELS[f.type]}{f.type === "PROMISE_TO_PAY" && f.promisedAmount ? <> · {formatRWF(f.promisedAmount)} by {formatDate(f.promisedDate)} {f.promisedDate && f.promisedDate < kigaliToday() ? <Badge tone="red">Missed?</Badge> : null}</> : null}</p>
          {f.note && <p className="text-sm text-muted">{f.note}</p>}
          <p className="text-xs text-subtle">{dt.format(f.createdAt)}{f.by ? ` · ${f.by}` : ""}</p>
        </li>
      ))}
    </ol>
  );

  return (
    <Screen title={t.fullName} mobileTitle="Arrears" subtitle={`${t.code} · ${formatPhone(t.phone)}`} back="/arrears" mobileSearch={false}
      actions={<><ButtonLink href={`/tenants/${t.id}`} variant="secondary">Tenant profile</ButtonLink>{canRecord && first && <ButtonLink href={`/payments/new?lease=${first.lease.id}`}>Record Payment</ButtonLink>}</>}>
      {sp.logged && <Notice>Follow-up saved.</Notice>}

      {/* ── Phone ── */}
      <div className="space-y-5 lg:hidden">
        <div className="flex items-center gap-4">
          <Avatar name={t.fullName} src={t.photoUrl} size={84} />
          <div className="min-w-0">
            <Link href={`/tenants/${t.id}`} className="block truncate text-2xl font-semibold text-navy-900">{t.fullName}</Link>
            <a href={`tel:${t.phone}`} className="mt-1 flex items-center gap-2 text-muted"><Phone className="size-4" />{formatPhone(t.phone)}</a>
          </div>
        </div>
        <div className="rounded-3xl bg-coral-50 px-5 py-4">
          <p className="text-muted">Overdue</p>
          <p className="text-3xl font-semibold text-danger-600">{formatRWF(overdueTotal)}</p>
          <p className="text-sm text-muted">{oldest ? `Oldest due ${formatDate(oldest)} · ${daysLate} days` : "Nothing past the grace period"}{dueTotal > overdueTotal ? ` · ${formatRWF(dueTotal)} due in total` : ""}</p>
        </div>
        {reminders}
        {canRecord && first && <ButtonLink href={`/payments/new?lease=${first.lease.id}`} size="lg" arrow>Record Payment</ButtonLink>}
        <section><h2 className="mb-2 text-xl font-semibold text-navy-900">Unpaid periods</h2>{periodList}</section>
        {canLog && <section className="rounded-3xl bg-white/70 p-4"><h2 className="mb-3 text-xl font-semibold text-navy-900">Log a follow-up</h2><FollowUpForm action={logFollowUpAction.bind(null, t.id)} leases={leaseOpts} today={kigaliToday().toISOString().slice(0, 10)} /></section>}
        <section><h2 className="mb-3 text-xl font-semibold text-navy-900">History</h2>{history}</section>
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:grid lg:grid-cols-[1fr_380px] lg:gap-6">
        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <StatCard icon={CircleAlert} tone="coral" label="Overdue" value={formatRWF(overdueTotal)} caption="Past the grace period" highlight={overdueTotal > 0} />
            <StatCard icon={CalendarClock} tone="amber" label="Days late" value={daysLate} caption={oldest ? `Since ${formatDate(oldest)}` : "—"} />
            <StatCard icon={CircleAlert} tone="violet" label="Due in total" value={formatRWF(dueTotal)} caption="Including within grace" />
          </div>
          <Card><CardHeader title="Unpaid periods" />{periodList}</Card>
          <Card><CardHeader title="Follow-up history" />{history}</Card>
        </div>
        <div className="space-y-6 self-start">
          {reminders && <Card><CardHeader title="Send a reminder" />{reminders}<p className="mt-3 text-xs text-muted">Opens WhatsApp or SMS with the message filled in. Each press is logged here.</p></Card>}
          {canLog && <Card><CardHeader title="Log a follow-up" /><FollowUpForm action={logFollowUpAction.bind(null, t.id)} leases={leaseOpts} today={kigaliToday().toISOString().slice(0, 10)} /></Card>}
        </div>
      </div>
    </Screen>
  );
}
