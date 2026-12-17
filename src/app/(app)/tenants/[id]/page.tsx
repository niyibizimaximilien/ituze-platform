import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { notFound } from "next/navigation";
import { CalendarDays, Coins, FileText, Home, IdCard, Mail, NotebookText, Phone, ShieldCheck, SquarePen, Wallet, Wrench } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { ReminderButtons } from "@/components/ui/reminder-buttons";
import { StatCard } from "@/components/ui/stat";
import { IconTile } from "@/components/ui/icon-tile";
import { formatDate, formatRWF, timeAgo } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { NotFoundError } from "@/server/auth/context";
import { getViewer, requireActor } from "@/server/auth/current";
import { getTenant } from "@/server/services/tenants";
import { portalAccess } from "@/server/services/tenant-access";
import { PortalAccessCard } from "@/components/tenants/portal-access";
import { inviteTenantAction, revokeTenantAccessAction } from "../actions";

export const metadata = { title: "Tenant Profile" };

const METHOD: Record<string, string> = { CASH: "Cash", MTN_MOMO: "MTN MoMo", AIRTEL_MONEY: "Airtel Money", BANK_TRANSFER: "Bank transfer", CARD: "Card", CHEQUE: "Cheque", OTHER: "Other" };

export default async function TenantProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; saved?: string }> }) {
  const actor = await requireActor("tenants.view");
  const [{ id }, sp, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const data = await getTenant(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const access = await portalAccess(actor, id);
  const { tenant: t, activeLease: lease, outstanding, nextDue, latestPayment, payments, maintenance, daysLeft } = data;
  const left = daysLeft == null ? null : daysLeft < 45 ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left` : `${Math.round(daysLeft / 30.44)} months left`;
  const canEdit = actor.permissions.has("tenants.manage");
  const canRemind = actor.permissions.has("arrears.follow_up") && lease && nextDue;
  const unitLine = lease ? `${lease.property.name} · Unit ${lease.unit.name}` : "No unit assigned";
  const reminders = canRemind && (
    <ReminderButtons tenantId={t.id} leaseId={lease.id} phone={t.phone} tenantName={t.fullName} amount={outstanding || nextDue.amount} unit={lease.unit.name} property={lease.property.name} dueDate={nextDue.dueDate} overdue={nextDue.overdue} orgName={viewer?.orgName} />
  );

  const accessCard = (
    <PortalAccessCard
      status={access.status} signInWith={access.signInWith} canManage={canEdit} canInvite={access.canInvite}
      lastLogin={access.lastLoginAt ? timeAgo(access.lastLoginAt) : null} linkExpires={access.linkExpiresAt ? formatDate(access.linkExpiresAt) : null}
      tenantName={t.fullName} phone={t.phone} invite={inviteTenantAction.bind(null, t.id)} revoke={revokeTenantAccessAction.bind(null, t.id)}
    />
  );

  return (
    <Screen
      title={t.fullName}
      mobileTitle="Tenant Profile"
      subtitle={`${t.code} · ${unitLine}`}
      back="/tenants"
      mobileAction={canEdit ? <Link href={`/tenants/${t.id}/edit`} aria-label="Edit tenant" className="rounded-full p-1.5 hover:bg-white/10"><SquarePen className="size-6" strokeWidth={1.75} /></Link> : undefined}
      mobileSearch={false}
      actions={<>{actor.permissions.has("messages.use") && <ButtonLink href={`/messages/new?tenant=${t.id}`} variant="secondary" icon={<MessageSquare className="size-4" />}>Message</ButtonLink>}{canEdit && <ButtonLink href={`/tenants/${t.id}/edit`} variant="secondary" icon={<SquarePen className="size-4" />}>Edit</ButtonLink>}</>}
    >
      {sp.created && <Notice>Tenant saved.{lease ? ` Lease ${lease.code} is active and the rent schedule is set.` : ""}</Notice>}
      {sp.saved && <Notice>Changes saved.</Notice>}

      {/* ── Phone (mockup 5) ── */}
      <div className="lg:hidden">
        <div className="flex items-center gap-5">
          <Avatar name={t.fullName} src={t.photoUrl} size={124} className="rounded-[1.75rem]" />
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold text-navy-900">{t.fullName}</h2>
            <p className="mt-2 flex items-center gap-2 text-[17px] text-muted"><Home className="size-5" strokeWidth={1.5} />{lease ? `Unit ${lease.unit.name}` : "No unit"}</p>
            <a href={`tel:${t.phone}`} className="mt-1.5 flex items-center gap-2 text-[17px] text-muted"><Phone className="size-5" strokeWidth={1.5} />{formatPhone(t.phone)}</a>
          </div>
        </div>
        <div className="mt-7 space-y-4">
          <ProfileCard icon={Wallet} tone="coral" title="Latest Payment" caption={latestPayment ? formatDate(latestPayment.paidAt) : "No payments yet"}>
            {latestPayment && (
              <span className="text-right">
                <Badge tone="green" className="text-sm">Paid</Badge>
                <span className="mt-1 block text-lg font-semibold whitespace-nowrap text-navy-900">{formatRWF(latestPayment.amount)}</span>
              </span>
            )}
          </ProfileCard>
          <ProfileCard icon={Coins} tone="coral" title="Outstanding Balance" caption={outstanding > 0 ? "Due now" : nextDue ? `Next: ${formatDate(nextDue.dueDate)}` : "All paid"} className={outstanding > 0 ? "bg-coral-50" : undefined}>
            <span className={outstanding > 0 ? "rounded-2xl bg-coral-100 px-4 py-2 text-xl font-semibold text-danger-600" : "text-xl font-semibold text-success-700"}>{formatRWF(outstanding)}</span>
          </ProfileCard>
          <ProfileCard icon={CalendarDays} tone="violet" title="Lease End Date" caption={lease ? formatDate(lease.endDate) : "No active lease"}>
            {left && <span className="rounded-2xl bg-lavender-200/80 px-4 py-2 text-sm whitespace-nowrap text-navy-700">{left}</span>}
          </ProfileCard>
          <ProfileCard icon={NotebookText} tone="amber" title="Notes" caption={t.notes || "No notes yet."} wrap />
          {reminders && <div className="pt-1">{reminders}</div>}
          <div className="rounded-3xl bg-white/85 p-4 shadow-card">{accessCard}</div>
        </div>
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:grid lg:grid-cols-[340px_1fr] lg:gap-6">
        <Card className="self-start">
          <div className="flex flex-col items-center text-center">
            <Avatar name={t.fullName} src={t.photoUrl} size={128} className="rounded-[2rem]" />
            <h2 className="mt-4 text-xl font-semibold text-navy-900">{t.fullName}</h2>
            <p className="text-sm text-muted">{unitLine}</p>
            <StatusBadge status={t.status} className="mt-2" />
          </div>
          <dl className="mt-6 space-y-3 text-sm">
            <Fact icon={Phone} label="Phone"><a href={`tel:${t.phone}`} className="hover:text-coral-600">{formatPhone(t.phone)}</a></Fact>
            <Fact icon={Mail} label="Email">{t.email ?? "—"}</Fact>
            <Fact icon={IdCard} label="National ID">{t.nationalIdNumber ?? "—"}</Fact>
            <Fact icon={ShieldCheck} label="Emergency">{t.emergencyContactName ? `${t.emergencyContactName}${t.emergencyContactPhone ? ` · ${formatPhone(t.emergencyContactPhone)}` : ""}` : "—"}</Fact>
            <Fact icon={NotebookText} label="Notes">{t.notes ?? "—"}</Fact>
          </dl>
          {reminders && <div className="mt-6 border-t border-lavender-200 pt-5"><p className="mb-3 text-sm font-medium text-navy-900">Send a rent reminder</p>{reminders}</div>}
          <div className="mt-6 border-t border-lavender-200 pt-5">{accessCard}</div>
        </Card>
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 2xl:grid-cols-4">
            <StatCard icon={Wallet} tone="green" label="Latest payment" value={latestPayment ? formatRWF(latestPayment.amount) : "—"} caption={latestPayment ? formatDate(latestPayment.paidAt) : "No payments yet"} />
            <StatCard icon={Coins} tone="coral" label="Outstanding balance" value={formatRWF(outstanding)} caption={outstanding > 0 ? "Due now" : "Nothing overdue"} highlight={outstanding > 0} />
            <StatCard icon={CalendarDays} tone="violet" label="Next rent due" value={nextDue ? formatDate(nextDue.dueDate) : "—"} caption={nextDue ? formatRWF(nextDue.amount) : "Fully paid"} />
            <StatCard icon={FileText} tone="amber" label="Lease ends" value={lease ? formatDate(lease.endDate) : "—"} caption={left ?? "No active lease"} />
          </div>
          <Card>
            <CardHeader title="Leases" />
            {t.leases.length === 0 ? <p className="py-6 text-center text-muted">No lease yet. Assign a unit from the unit&apos;s page.</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Lease</th><th className="pb-3 font-normal">Unit</th><th className="pb-3 font-normal">Period</th><th className="pb-3 font-normal">Rent</th><th className="pb-3 font-normal">Deposit</th><th className="pb-3 font-normal">Status</th></tr></thead>
                <tbody>
                  {t.leases.map((l) => (
                    <tr key={l.id} className="border-t border-lavender-200">
                      <td className="py-3 font-medium text-navy-900">{l.code}</td>
                      <td className="py-3"><Link href={`/units/${l.unit.id}`} className="text-navy-900 hover:text-coral-600">{l.property.name} · {l.unit.name}</Link></td>
                      <td className="py-3 text-muted">{formatDate(l.startDate)} – {formatDate(l.endDate)}</td>
                      <td className="py-3 text-navy-900">{formatRWF(l.rentAmount)}</td>
                      <td className="py-3 text-muted">{l.depositAmount ? formatRWF(l.depositAmount) : "—"}</td>
                      <td className="py-3"><StatusBadge status={l.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            <Card>
              <CardHeader title="Payment history" />
              {payments.length === 0 ? <p className="py-6 text-center text-muted">No payments recorded.</p> : (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-muted"><th className="pb-3 font-normal">Reference</th><th className="pb-3 font-normal">Date</th><th className="pb-3 font-normal">Method</th><th className="pb-3 font-normal">Amount</th><th className="pb-3 font-normal">Status</th></tr></thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id} className="border-t border-lavender-200">
                        <td className="py-3 font-medium text-navy-900">{p.reference}</td>
                        <td className="py-3 text-muted">{formatDate(p.paidAt)}</td>
                        <td className="py-3 text-muted">{METHOD[p.method] ?? p.method}</td>
                        <td className="py-3 font-semibold text-navy-900">{formatRWF(p.amount)}</td>
                        <td className="py-3"><StatusBadge status={p.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            <Card>
              <CardHeader title="Repair requests" />
              {maintenance.length === 0 ? <p className="py-6 text-center text-muted">None reported.</p> : (
                <ul className="divide-y divide-lavender-200">
                  {maintenance.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 py-3">
                      <Wrench className="size-4 text-coral-500" />
                      <span className="min-w-0 flex-1"><span className="block truncate text-navy-900">{m.title}</span><span className="text-xs text-muted">{formatDate(m.reportedAt)}</span></span>
                      <StatusBadge status={m.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </div>
    </Screen>
  );
}

function ProfileCard({ icon, tone, title, caption, children, className, wrap }: { icon: typeof Wallet; tone: "coral" | "violet" | "amber"; title: string; caption: string; children?: React.ReactNode; className?: string; wrap?: boolean }) {
  return (
    <div className={`flex items-center gap-4 rounded-3xl bg-lavender-100/80 px-4 py-4 ${className ?? ""}`}>
      <IconTile icon={icon} tone={tone} className={wrap ? "self-start" : undefined} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[16px] font-semibold text-navy-900">{title}</p>
        <p className={wrap ? "text-[15px] text-muted" : "truncate text-[15px] text-muted"}>{caption}</p>
      </div>
      {children}
    </div>
  );
}

function Fact({ icon: Icon, label, children }: { icon: typeof Phone; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-lavender-600" />
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 font-medium break-words text-navy-900">{children}</dd>
    </div>
  );
}
