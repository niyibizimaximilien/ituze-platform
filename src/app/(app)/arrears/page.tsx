import Link from "next/link";
import { CircleAlert, HandCoins, PartyPopper, Users } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, SearchBox } from "@/components/ui/misc";
import { ReminderButtons } from "@/components/ui/reminder-buttons";
import { StatCard, StatRow } from "@/components/ui/stat";
import { formatDate, formatRWF } from "@/lib/format";
import { getViewer, requireActor } from "@/server/auth/current";
import { FOLLOW_UP_LABELS, listArrears, type Bucket } from "@/server/services/arrears";

export const metadata = { title: "Arrears" };

type Search = { bucket?: string; q?: string };
const BUCKETS: Bucket[] = ["0-30", "31-60", "60+"];
const bucketTone = { "0-30": "amber", "31-60": "coral", "60+": "red" } as const;

export default async function ArrearsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireActor("arrears.view");
  const sp = await searchParams;
  const bucket = BUCKETS.includes(sp.bucket as Bucket) ? (sp.bucket as Bucket) : undefined;
  const [{ rows, summary }, viewer] = await Promise.all([listArrears(actor, { bucket, q: sp.q?.trim() || undefined }), getViewer()]);
  const canRemind = actor.permissions.has("arrears.follow_up");
  const canRecord = actor.permissions.has("payments.record");
  const tabs = [
    { label: "All", href: "/arrears", active: !bucket },
    ...BUCKETS.map((b) => ({ label: `${b} days`, href: `/arrears?bucket=${encodeURIComponent(b)}`, active: bucket === b })),
  ];
  const last = (r: (typeof rows)[number]) => r.lastFollowUp
    ? `${FOLLOW_UP_LABELS[r.lastFollowUp.type]} ${formatDate(r.lastFollowUp.createdAt)}${r.lastFollowUp.type === "PROMISE_TO_PAY" && r.lastFollowUp.promisedDate ? ` · promised ${formatRWF(r.lastFollowUp.promisedAmount)} by ${formatDate(r.lastFollowUp.promisedDate)}` : ""}`
    : "No follow-up yet";
  const empty = <EmptyState icon={PartyPopper} title={summary.tenants === 0 ? "No arrears" : "Nobody in this group"} body={summary.tenants === 0 ? "Every tenant is paid up past their grace period." : "Try another age group."} />;

  return (
    <Screen title="Arrears" subtitle="Rent overdue past the grace period, by tenant. Follow up and log what was agreed." tabs={tabs}>
      {/* ── Phone ── */}
      <div className="lg:hidden">
        <div className="space-y-3">
          <StatRow icon={CircleAlert} tone="coral" title="Total Overdue" caption={`${summary.tenants} ${summary.tenants === 1 ? "tenant" : "tenants"}`} value={formatRWF(summary.total)} valueClass={summary.total ? "text-danger-600" : undefined} />
          {summary.promises > 0 && <StatRow icon={HandCoins} tone="green" title="Promises to pay" caption="Still open" value={summary.promises} />}
        </div>
        <div className="mt-6">
          {rows.length === 0 ? empty : (
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.tenant.id} className="rounded-3xl bg-lavender-100/80 px-3 py-3">
                  <Link href={`/arrears/${r.tenant.id}`} className="flex items-center gap-3 rounded-3xl bg-white/85 p-3 shadow-card transition-opacity active:opacity-80">
                    <Avatar name={r.tenant.fullName} src={r.tenant.photoUrl} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg font-semibold text-navy-900">{r.tenant.fullName}</span>
                      <span className="block truncate text-sm text-muted">Unit {r.unit} · {r.property}</span>
                      <span className="block truncate text-xs text-muted">{last(r)}</span>
                    </span>
                    <span className="shrink-0 text-right"><span className="block text-lg font-semibold text-danger-600">{formatRWF(r.amount)}</span><Badge tone={bucketTone[r.bucket]} className="mt-1">{r.daysLate} days</Badge></span>
                  </Link>
                  {canRemind && <div className="mt-3"><ReminderButtons tenantId={r.tenant.id} leaseId={r.leaseId} phone={r.tenant.phone} tenantName={r.tenant.fullName} amount={r.amount} unit={r.unit} property={r.property} dueDate={r.oldest} overdue orgName={viewer?.orgName} /></div>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:block">
        <div className="grid grid-cols-2 gap-4 2xl:grid-cols-4">
          <StatCard icon={CircleAlert} tone="coral" label="Total overdue" value={formatRWF(summary.total)} caption={`${summary.tenants} ${summary.tenants === 1 ? "tenant" : "tenants"}`} highlight={summary.total > 0} />
          {summary.buckets.map((b) => (
            <Link key={b.bucket} href={`/arrears?bucket=${encodeURIComponent(b.bucket)}`} className="block">
              <StatCard icon={Users} tone={b.bucket === "0-30" ? "amber" : b.bucket === "31-60" ? "coral" : "violet"} label={`${b.bucket} days late`} value={formatRWF(b.amount)} caption={`${b.count} ${b.count === 1 ? "tenant" : "tenants"}`} />
            </Link>
          ))}
        </div>
        <div className="mt-6 mb-4 flex items-center justify-between gap-4">
          <nav className="inline-flex gap-1 rounded-full bg-lavender-200/70 p-1">
            {tabs.map((t) => <Link key={t.href} href={t.href} className={`rounded-full px-5 py-2 text-sm font-medium ${t.active ? "bg-navy-900 text-white" : "text-navy-700 hover:bg-white/60"}`}>{t.label}</Link>)}
          </nav>
          <SearchBox q={sp.q} placeholder="Tenant, unit or property" hidden={{ bucket }} />
        </div>
        <Card>
          {rows.length === 0 ? empty : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Tenant</th><th className="pb-3 font-normal">Property / Unit</th><th className="pb-3 font-normal">Overdue</th><th className="pb-3 font-normal">Since</th><th className="pb-3 font-normal">Last follow-up</th><th className="pb-3 font-normal">Actions</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.tenant.id} className="border-t border-lavender-200">
                    <td className="py-3"><Link href={`/arrears/${r.tenant.id}`} className="flex items-center gap-3 hover:opacity-80"><Avatar name={r.tenant.fullName} src={r.tenant.photoUrl} size={36} /><span className="font-semibold text-navy-900">{r.tenant.fullName}</span></Link></td>
                    <td className="py-3 text-navy-900">{r.property} · {r.unit}{r.leases.length > 1 ? <span className="block text-xs text-muted">+{r.leases.length - 1} more lease</span> : null}</td>
                    <td className="py-3"><span className="font-semibold text-danger-600">{formatRWF(r.amount)}</span><span className="block text-xs text-muted">{r.periods} {r.periods === 1 ? "period" : "periods"}</span></td>
                    <td className="py-3"><span className="text-muted">{formatDate(r.oldest)}</span> <Badge tone={bucketTone[r.bucket]}>{r.daysLate}d</Badge></td>
                    <td className="max-w-64 py-3 text-xs text-muted">{last(r)}</td>
                    <td className="py-3">
                      <span className="flex items-center gap-2">
                        {canRecord && <ButtonLink href={`/payments/new?lease=${r.leaseId}`} size="sm">Record</ButtonLink>}
                        {canRemind && <ReminderButtons compact tenantId={r.tenant.id} leaseId={r.leaseId} phone={r.tenant.phone} tenantName={r.tenant.fullName} amount={r.amount} unit={r.unit} property={r.property} dueDate={r.oldest} overdue orgName={viewer?.orgName} />}
                        <ButtonLink href={`/arrears/${r.tenant.id}`} size="sm" variant="secondary">Log</ButtonLink>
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
