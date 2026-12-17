import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CalendarDays, Clock, Mail, MessageSquare, Phone, Shield, UserPlus, Wrench } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { ActionButton } from "@/components/forms/action-forms";
import { MemberForm } from "@/components/forms/team-forms";
import { MaintBadge } from "@/components/maintenance/bits";
import { MemberStatus, RoleBadge, activityLabel } from "@/components/team/bits";
import { formatDate, timeAgo } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { db } from "@/server/db/client";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getMember, listRoles } from "@/server/services/team";
import { deactivateMemberAction, reactivateMemberAction, updateMemberAction } from "../actions";

export const metadata = { title: "Staff Profile" };

type Search = { saved?: string; deactivated?: string; reactivated?: string };

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const actor = await requireActor("team.view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getMember(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { member: m, activity, jobs, invitedBy, isSelf } = data;
  const canManage = actor.permissions.has("team.manage") && (m.role.key !== "owner" || actor.roleKey === "owner");
  const [roles, properties] = canManage
    ? await Promise.all([listRoles(actor), db.property.findMany({ where: { organizationId: actor.organizationId, status: { not: "ARCHIVED" } }, orderBy: { name: "asc" }, select: { id: true, name: true } })])
    : [[], []];
  const allowedRoles = roles.filter((r) => r.key !== "owner" || actor.roleKey === "owner");
  const access = m.allProperties ? "All properties" : m.propertyAccess.map((a) => a.property.name).join(", ") || "No properties";
  const canMessage = actor.permissions.has("messages.use") && !isSelf && m.role.permissions.some((p) => p.permissionKey === "messages.use") && m.status === "ACTIVE";

  const profile = (
    <div className="flex flex-col items-center text-center">
      <Avatar name={m.user.fullName} src={m.user.avatarUrl} size={112} />
      <p className="mt-4 text-2xl font-semibold text-navy-900">{m.user.fullName}{isSelf && <span className="text-base font-normal text-muted"> (you)</span>}</p>
      <p className="text-muted">{m.title ?? m.role.name}</p>
      <div className="mt-2 flex items-center gap-3"><RoleBadge name={m.role.name} /><MemberStatus status={m.status} /></div>
    </div>
  );
  const facts = (
    <ul className="space-y-2.5 text-sm">
      <Fact icon={Mail}><a href={`mailto:${m.user.email}`} className="hover:text-coral-600">{m.user.email}</a></Fact>
      <Fact icon={Phone}>{m.user.phone ? <a href={`tel:${m.user.phone}`} className="hover:text-coral-600">{formatPhone(m.user.phone)}</a> : "No phone"}</Fact>
      <Fact icon={Building2}>{access}</Fact>
      <Fact icon={Clock}>{m.user.lastLoginAt ? `Last signed in ${timeAgo(m.user.lastLoginAt)}` : "Hasn't signed in yet"}</Fact>
      <Fact icon={CalendarDays}>Joined {formatDate(m.createdAt)}</Fact>
      {invitedBy && <Fact icon={UserPlus}>Invited by {invitedBy}</Fact>}
    </ul>
  );
  const jobsCard = jobs.length > 0 && (
    <Card>
      <CardHeader title={`Open jobs (${jobs.length})`} />
      <ul className="divide-y divide-lavender-200">
        {jobs.map((j) => <li key={j.id}><Link href={`/maintenance/${j.id}`} className="flex items-center gap-3 py-3 hover:opacity-80"><Wrench className="size-4 text-coral-500" /><span className="min-w-0 flex-1 truncate text-sm text-navy-900">{j.code} · {j.title} <span className="text-muted">· {j.property.name}</span></span><MaintBadge status={j.status} /></Link></li>)}
      </ul>
    </Card>
  );
  const activityCard = (
    <Card>
      <CardHeader title="Recent activity" />
      {activity.length === 0 ? <p className="text-sm text-muted">Nothing recorded yet.</p> : (
        <ol className="space-y-3">
          {activity.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 border-l-2 border-lavender-300 pl-3 text-sm"><span className="text-navy-900">{activityLabel(a.action)}</span><span className="shrink-0 text-xs text-muted">{timeAgo(a.createdAt)}</span></li>)}
        </ol>
      )}
    </Card>
  );
  const manage = canManage && (
    <Card>
      <CardHeader title="Role & access" />
      <MemberForm action={updateMemberAction.bind(null, m.id)} roles={allowedRoles} properties={properties} lockRole={isSelf ? "You can't change your own role." : undefined}
        initial={{ roleId: m.roleId, title: m.title ?? "", allProperties: m.allProperties, propertyIds: m.propertyAccess.map((a) => a.property.id) }} />
      {!isSelf && (
        <div className="mt-5 border-t border-lavender-200 pt-5">
          {m.status === "ACTIVE"
            ? <ActionButton action={deactivateMemberAction.bind(null, m.id)} label="Deactivate member" variant="outline" />
            : <ActionButton action={reactivateMemberAction.bind(null, m.id)} label="Reactivate member" variant="navy" />}
          <p className="mt-2 text-xs text-muted">{m.status === "ACTIVE" ? "They are signed out at once and can't sign in. Their records stay." : "They can sign in again with their old password."}</p>
        </div>
      )}
    </Card>
  );
  const notices = (
    <>
      {sp.saved && <Notice>Changes saved.</Notice>}
      {sp.deactivated && <Notice>{m.user.fullName} was deactivated and signed out.</Notice>}
      {sp.reactivated && <Notice>{m.user.fullName} can sign in again.</Notice>}
    </>
  );
  const msgBtn = canMessage && <ButtonLink href="/messages/new?team=1" variant="secondary" icon={<MessageSquare className="size-4" />}>Message</ButtonLink>;
  const roleLink = actor.permissions.has("roles.manage") && <Link href={`/team/roles/${m.roleId}`} className="inline-flex items-center gap-2 text-sm text-coral-600"><Shield className="size-4" />See what {m.role.name} can do</Link>;

  return (
    <Screen title={m.user.fullName} mobileTitle="Staff Profile" subtitle={`${m.title ?? m.role.name} · ${m.user.email}`} back="/team" mobileSearch={false} actions={msgBtn}>
      {notices}
      <div className="lg:hidden space-y-5">
        <div className="rounded-[1.75rem] bg-white/70 p-5">{profile}<div className="mt-5">{facts}</div><div className="mt-4 flex items-center justify-between">{roleLink}{msgBtn}</div></div>
        {jobsCard}
        {manage}
        {activityCard}
      </div>
      <div className="hidden lg:grid lg:grid-cols-[340px_1fr] lg:gap-6 2xl:grid-cols-[360px_1fr_400px]">
        <div className="space-y-6"><Card>{profile}<div className="mt-6">{facts}</div>{roleLink && <div className="mt-5">{roleLink}</div>}</Card></div>
        <div className="min-w-0 space-y-6">{jobsCard}{activityCard}<div className="2xl:hidden">{manage}</div></div>
        <div className="hidden space-y-6 2xl:block">{manage}</div>
      </div>
    </Screen>
  );
}

function Fact({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return <li className="flex items-center gap-3 rounded-2xl bg-lavender-100/80 px-4 py-2.5 text-navy-900"><Icon className="size-4 shrink-0 text-lavender-600" /><span className="min-w-0 break-words">{children}</span></li>;
}
