import Link from "next/link";
import { notFound } from "next/navigation";
import { KeyRound, Mail, Phone, ShieldAlert, ShieldCheck } from "lucide-react";
import { reactivateUserAction, suspendUserAction } from "@/app/admin/actions";
import { InfoRow, OrgStatusBadge, PersonStatusBadge } from "@/components/admin/bits";
import { ReactivateForm, SuspendForm } from "@/components/admin/standing-forms";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { formatDate, timeAgo } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requirePlatformAdmin } from "@/server/auth/current";
import { getUserForAdmin } from "@/server/services/platform";

export const metadata = { title: "Person" };

const LOGIN_LABEL: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.login_failed": "Wrong password",
  "auth.login_blocked": "Sign-in refused (suspended)",
  "auth.locked": "Locked after failed attempts",
};

export default async function AdminUserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const admin = await requirePlatformAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const u = await getUserForAdmin(admin, id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const suspended = !!u.suspendedAt;
  const self = u.id === admin.userId;
  const phoneOnly = u.email.endsWith(".invalid");

  const notice = sp.done === "suspended" ? <Notice>{u.fullName} is suspended and was signed out everywhere.</Notice>
    : sp.done === "reactivated" ? <Notice>{u.fullName} can sign in again.</Notice> : null;

  const standing = (
    <Card>
      <CardHeader title="Account standing" action={<PersonStatusBadge suspended={suspended} admin={u.isPlatformAdmin} inactive={!u.isActive} />} />
      {suspended ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-danger-50 px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-danger-600"><ShieldAlert className="size-4" /> Suspended {u.suspendedAt ? timeAgo(u.suspendedAt) : ""}</p>
            {u.suspendedReason && <p className="mt-1 break-words text-navy-900">&ldquo;{u.suspendedReason}&rdquo;</p>}
            <p className="mt-1 text-xs text-muted">by {u.suspendedByName ?? "a platform admin"} · {formatDate(u.suspendedAt)}</p>
          </div>
          <ReactivateForm action={reactivateUserAction.bind(null, u.id)} label="Reactivate account" consequence="They can sign in again straight away, into every organization that is itself active." />
        </div>
      ) : self ? (
        <p className="rounded-2xl bg-lavender-100 px-4 py-3 text-sm text-navy-700">This is your own account.</p>
      ) : u.isPlatformAdmin ? (
        <p className="flex gap-2 rounded-2xl bg-lavender-100 px-4 py-3 text-sm text-navy-700"><ShieldCheck className="size-4 shrink-0" /> Platform admins can&apos;t be suspended here. Remove their admin rights first with <code className="text-xs">npm run admin:revoke</code>.</p>
      ) : (
        <SuspendForm
          action={suspendUserAction.bind(null, u.id)}
          label="Suspend account"
          consequence={`${u.fullName} is signed out of ${u.liveSessions} open session${u.liveSessions === 1 ? "" : "s"} now and can't sign in to any organization. They see that their account is suspended and to contact Ituze. Their records stay as they are.`}
        />
      )}
    </Card>
  );

  const details = (
    <Card>
      <CardHeader title="Details" />
      <dl className="divide-y divide-lavender-200">
        <InfoRow label="Email">{phoneOnly ? "Signs in by phone" : u.email}</InfoRow>
        <InfoRow label="Phone">{u.phone ?? "—"}</InfoRow>
        <InfoRow label="Email confirmed">{u.emailVerifiedAt ? formatDate(u.emailVerifiedAt) : "No"}</InfoRow>
        <InfoRow label="Account created">{formatDate(u.createdAt)}</InfoRow>
        <InfoRow label="Last sign-in">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "Never"}</InfoRow>
        <InfoRow label="Open sessions">{u.liveSessions}</InfoRow>
        {u.lockedUntil && u.lockedUntil > new Date() && <InfoRow label="Locked until">{formatDate(u.lockedUntil)}</InfoRow>}
      </dl>
      <div className="mt-4 flex gap-2">
        {!phoneOnly && <a href={`mailto:${u.email}`} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-2xl bg-lavender-100 text-sm font-medium text-navy-900 hover:bg-lavender-200"><Mail className="size-4" /> Email</a>}
        {u.phone && <a href={`tel:${u.phone.replace(/\s/g, "")}`} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-2xl bg-lavender-100 text-sm font-medium text-navy-900 hover:bg-lavender-200"><Phone className="size-4" /> Call</a>}
      </div>
    </Card>
  );

  const orgs = (
    <Card>
      <CardHeader title={`Organizations (${u.memberships.length})`} />
      {u.memberships.length === 0 ? <p className="text-sm text-muted">{u.isPlatformAdmin ? "A platform-only account, not part of any organization." : "Not part of any organization."}</p> : (
        <ul className="divide-y divide-lavender-200">
          {u.memberships.map((m) => (
            <li key={m.id}>
              <Link href={`/admin/organizations/${m.organization.id}`} className="flex flex-wrap items-center gap-3 py-3 hover:opacity-80">
                <Avatar name={m.organization.name} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-navy-900">{m.organization.name}</span>
                  <span className="block truncate text-xs text-muted">{m.title && m.title !== m.role.name ? `${m.title} · ` : ""}{m.role.name} · since {formatDate(m.createdAt)}</span>
                </span>
                {m.status !== "ACTIVE" && <Badge tone="gray">{m.status === "INVITED" ? "Invited" : "Inactive in org"}</Badge>}
                <OrgStatusBadge status={m.organization.status} sample={m.organization.isSample} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  const signins = (
    <Card>
      <CardHeader title="Recent sign-ins" />
      {u.logins.length === 0 ? <p className="text-sm text-muted">No sign-ins recorded.</p> : (
        <ul className="divide-y divide-lavender-200 text-sm">
          {u.logins.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="flex min-w-0 items-center gap-2 text-navy-900"><KeyRound className="size-4 shrink-0 text-muted" /><span className="truncate">{LOGIN_LABEL[l.action] ?? l.action}</span></span>
              <span className="shrink-0 text-xs text-muted">{timeAgo(l.createdAt)}{l.ipAddress ? ` · ${l.ipAddress}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  const history = u.history.length > 0 && (
    <Card>
      <CardHeader title="Standing history" />
      <ul className="space-y-3">
        {u.history.map((h) => (
          <li key={h.id} className="flex gap-3 text-sm">
            <span className={h.action.endsWith("suspend") || h.action.endsWith("revoke") ? "mt-1.5 size-2.5 shrink-0 rounded-full bg-danger-600" : "mt-1.5 size-2.5 shrink-0 rounded-full bg-success-600"} />
            <span className="min-w-0">
              <span className="font-medium text-navy-900">{{ "platform.user.suspend": "Suspended", "platform.user.reactivate": "Reactivated", "platform.admin.grant": "Made platform admin", "platform.admin.revoke": "Platform admin removed" }[h.action] ?? h.action}</span>
              <span className="text-muted"> by {h.actor?.fullName ?? "Command line"} · {formatDate(h.createdAt)}</span>
              {h.reason && <span className="block break-words text-navy-700">&ldquo;{h.reason}&rdquo;</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );

  return (
    <Screen title={u.fullName} subtitle="Everywhere this person has access, and their standing on the platform." back="/admin/users" home="/admin" mobileSearch={false}
      actions={<PersonStatusBadge suspended={suspended} admin={u.isPlatformAdmin} inactive={!u.isActive} />}>
      {notice}
      <div className="space-y-4 lg:hidden">
        <div className="flex items-center gap-3 rounded-3xl bg-white/85 px-4 py-4 shadow-card">
          <Avatar name={u.fullName} src={u.avatarUrl} size={56} round />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-navy-900">{u.fullName}</p>
            <p className="truncate text-sm text-muted">{phoneOnly ? u.phone : u.email}</p>
            <span className="mt-1 block"><PersonStatusBadge suspended={suspended} admin={u.isPlatformAdmin} inactive={!u.isActive} /></span>
          </div>
        </div>
        {standing}
        {orgs}
        {details}
        {history}
        {signins}
      </div>
      <div className="hidden grid-cols-3 gap-6 lg:grid">
        <div className="col-span-2 space-y-6">
          {orgs}
          <div className="grid grid-cols-2 gap-6">{signins}{history || <Card><CardHeader title="Standing history" /><p className="text-sm text-muted">Never suspended.</p></Card>}</div>
        </div>
        <div className="space-y-6">{standing}{details}</div>
      </div>
    </Screen>
  );
}
