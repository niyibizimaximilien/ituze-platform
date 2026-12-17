import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Building2, CreditCard, DoorOpen, FileText, History, Mail, MapPin, Phone, ShieldAlert, Wrench } from "lucide-react";
import { reactivateOrgAction, suspendOrgAction } from "@/app/admin/actions";
import { InfoRow, OrgStatusBadge, PersonStatusBadge } from "@/components/admin/bits";
import { ReactivateForm, SuspendForm } from "@/components/admin/standing-forms";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { StatCard, StatRow } from "@/components/ui/stat";
import { formatDate, formatRWF, timeAgo } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requirePlatformAdmin } from "@/server/auth/current";
import { getOrganizationForAdmin } from "@/server/services/platform";

export const metadata = { title: "Organization" };

const activityLabel = (a: string) => a.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export default async function AdminOrganizationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const admin = await requirePlatformAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const org = await getOrganizationForAdmin(admin, id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const s = org.stats;
  const suspended = org.status === "SUSPENDED";
  const isMember = org.members.some((m) => m.user.id === admin.userId);
  const place = [org.address, org.sector, org.district, org.city].filter(Boolean).join(", ");

  const notice = sp.done === "suspended" ? <Notice>{org.name} is suspended. Its team and tenants were signed out and can&apos;t sign in until you reactivate it.</Notice>
    : sp.done === "reactivated" ? <Notice>{org.name} is active again. Its team and tenants can sign in.</Notice> : null;

  const standing = (
    <Card>
      <CardHeader title="Account standing" action={<OrgStatusBadge status={org.status} sample={org.isSample} />} />
      {suspended ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-danger-50 px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-danger-600"><ShieldAlert className="size-4" /> Suspended {org.suspendedAt ? timeAgo(org.suspendedAt) : ""}</p>
            {org.suspendedReason && <p className="mt-1 break-words text-navy-900">&ldquo;{org.suspendedReason}&rdquo;</p>}
            <p className="mt-1 text-xs text-muted">by {org.suspendedByName ?? "a platform admin"} · {formatDate(org.suspendedAt)}</p>
          </div>
          <ReactivateForm action={reactivateOrgAction.bind(null, org.id)} label="Reactivate organization" consequence="Its team and tenants can sign in again straight away. Nothing was deleted while it was suspended." />
        </div>
      ) : isMember ? (
        <p className="rounded-2xl bg-lavender-100 px-4 py-3 text-sm text-navy-700">You belong to this organization, so another platform admin has to suspend it.</p>
      ) : (
        <SuspendForm
          action={suspendOrgAction.bind(null, org.id)}
          label="Suspend organization"
          consequence={`All ${org.staff.length} staff and ${org.tenantLogins} tenant login${org.tenantLogins === 1 ? "" : "s"} are signed out now and can't sign in. Staff see that the account is suspended and to contact Ituze; tenants see that the portal is paused and their records are safe. Pending invitations stop working. No data is deleted.`}
        />
      )}
    </Card>
  );

  const contact = (
    <Card>
      <CardHeader title="Contact" />
      <dl className="divide-y divide-lavender-200">
        <InfoRow label="Owner">{org.owner ? <Link href={`/admin/users/${org.owner.id}`} className="text-coral-600 hover:underline">{org.owner.fullName}</Link> : "—"}</InfoRow>
        <InfoRow label="Owner email">{org.owner?.email ?? "—"}</InfoRow>
        <InfoRow label="Business email">{org.email ?? "—"}</InfoRow>
        <InfoRow label="Phone">{org.phone ?? org.owner?.phone ?? "—"}</InfoRow>
        <InfoRow label="Location">{place || org.country}</InfoRow>
        <InfoRow label="Type">{org.businessType ?? "—"}</InfoRow>
        <InfoRow label="Joined">{formatDate(org.createdAt)}</InfoRow>
        <InfoRow label="Last activity">{s.lastSeenAt ? timeAgo(s.lastSeenAt) : "No sessions"}</InfoRow>
      </dl>
      <div className="mt-4 flex gap-2">
        {org.owner?.email && <a href={`mailto:${org.owner.email}`} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-2xl bg-lavender-100 text-sm font-medium text-navy-900 hover:bg-lavender-200"><Mail className="size-4" /> Email owner</a>}
        {(org.phone ?? org.owner?.phone) && <a href={`tel:${(org.phone ?? org.owner?.phone ?? "").replace(/\s/g, "")}`} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-2xl bg-lavender-100 text-sm font-medium text-navy-900 hover:bg-lavender-200"><Phone className="size-4" /> Call</a>}
      </div>
    </Card>
  );

  const team = (
    <Card>
      <CardHeader title={`Team (${org.staff.length})`} action={<span className="text-sm text-muted">{org.tenantLogins} tenant login{org.tenantLogins === 1 ? "" : "s"}</span>} />
      <ul className="divide-y divide-lavender-200">
        {org.staff.map((m) => (
          <li key={m.id}>
            <Link href={`/admin/users/${m.user.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
              <Avatar name={m.user.fullName} src={m.user.avatarUrl} size={40} round />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-navy-900">{m.user.fullName}</span>
                <span className="block truncate text-xs text-muted">{m.role.name} · {m.user.email}</span>
              </span>
              <span className="hidden text-xs text-muted sm:block">{m.user.lastLoginAt ? timeAgo(m.user.lastLoginAt) : "Never signed in"}</span>
              {m.status !== "ACTIVE" ? <Badge tone="gray">{m.status === "INVITED" ? "Invited" : "Inactive"}</Badge> : <PersonStatusBadge suspended={!!m.user.suspendedAt} admin={m.user.isPlatformAdmin} />}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );

  const activity = (
    <Card>
      <CardHeader title="Recent activity inside the organization" />
      {org.activity.length === 0 ? <p className="text-sm text-muted">Nothing recorded yet.</p> : (
        <ul className="divide-y divide-lavender-200 text-sm">
          {org.activity.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0 truncate text-navy-900">{activityLabel(a.action)}{a.actor && <span className="text-muted"> · {a.actor.fullName}</span>}</span>
              <span className="shrink-0 text-xs text-muted">{timeAgo(a.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  const history = org.history.length > 0 && (
    <Card>
      <CardHeader title="Standing history" />
      <ul className="space-y-3">
        {org.history.map((h) => (
          <li key={h.id} className="flex gap-3 text-sm">
            <span className={h.action.endsWith("suspend") ? "mt-1.5 size-2.5 shrink-0 rounded-full bg-danger-600" : "mt-1.5 size-2.5 shrink-0 rounded-full bg-success-600"} />
            <span className="min-w-0">
              <span className="font-medium text-navy-900">{h.action.endsWith("suspend") ? "Suspended" : "Reactivated"}</span>
              <span className="text-muted"> by {h.actor?.fullName ?? "Command line"} · {formatDate(h.createdAt)}</span>
              {h.reason && <span className="block break-words text-navy-700">&ldquo;{h.reason}&rdquo;</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );

  return (
    <Screen title={org.name} subtitle="Read-only view of this organization, with its standing on the platform." back="/admin/organizations" home="/admin" mobileSearch={false}
      actions={<OrgStatusBadge status={org.status} sample={org.isSample} />}>
      {notice}
      {/* ── Phone ── */}
      <div className="space-y-4 lg:hidden">
        <div className="flex items-center gap-3 rounded-3xl bg-white/85 px-4 py-4 shadow-card">
          <Avatar name={org.name} size={54} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-navy-900">{org.name}</p>
            <p className="flex items-center gap-1 truncate text-sm text-muted"><MapPin className="size-3.5 shrink-0" />{place || org.country}</p>
          </div>
          <OrgStatusBadge status={org.status} sample={org.isSample} />
        </div>
        {standing}
        <div className="space-y-3">
          <StatRow icon={CreditCard} tone="teal" title="Collected this month" caption={`${s.paymentsThisMonth} payments`} value={formatRWF(s.collectedThisMonth)} />
          <StatRow icon={Building2} tone="violet" title="Properties" caption={`${s.units} units`} value={s.properties} />
          <StatRow icon={DoorOpen} tone="amber" title="Occupancy" caption={`${s.occupied} of ${s.units} let`} value={`${s.occupancy}%`} />
          <StatRow icon={FileText} tone="blue" title="Active leases" caption={`${s.tenants} active tenants`} value={s.activeLeases} />
        </div>
        {contact}
        {team}
        {history}
        {activity}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden grid-cols-3 gap-6 lg:grid">
        <div className="col-span-2 space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard compact icon={Building2} tone="violet" label="Properties" value={s.properties} caption={`${s.units} units`} />
            <StatCard compact icon={DoorOpen} tone="amber" label="Occupancy" value={`${s.occupancy}%`} caption={`${s.occupied} of ${s.units} let`} />
            <StatCard compact icon={FileText} tone="blue" label="Active leases" value={s.activeLeases} caption={`${s.tenants} active tenants`} />
            <StatCard compact icon={CreditCard} tone="teal" label="Collected this month" value={formatRWF(s.collectedThisMonth)} caption={`${s.paymentsThisMonth} payments · ${s.pendingPayments} awaiting check`} />
          </div>
          {team}
          <div className="grid grid-cols-2 gap-6">
            {activity}
            <Card>
              <CardHeader title="Operations" />
              <dl className="divide-y divide-lavender-200">
                <InfoRow label="Open repair requests"><span className="inline-flex items-center gap-1.5"><Wrench className="size-4 text-muted" />{s.openRepairs}</span></InfoRow>
                <InfoRow label="Payments awaiting verification">{s.pendingPayments}</InfoRow>
                <InfoRow label="Tenants with a portal login">{org.tenantLogins}</InfoRow>
                <InfoRow label="Times suspended">{org.history.filter((h) => h.action.endsWith("suspend")).length}</InfoRow>
              </dl>
            </Card>
          </div>
        </div>
        <div className="space-y-6">
          {standing}
          {contact}
          {history || (
            <Card><p className="flex items-center gap-2 text-sm text-muted"><History className="size-4" /> Never suspended.</p></Card>
          )}
          {suspended && <p className="flex items-center gap-2 px-2 text-xs text-muted"><Ban className="size-3.5" /> Sign-ins are refused while suspended.</p>}
        </div>
      </div>
    </Screen>
  );
}
