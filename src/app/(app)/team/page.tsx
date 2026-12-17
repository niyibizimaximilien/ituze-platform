import Link from "next/link";
import { ChevronRight, Clock, Mail, Plus, ShieldCheck, UserCheck, Users, UserX } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Fab } from "@/components/ui/misc";
import { StatCard } from "@/components/ui/stat";
import { ActionButton } from "@/components/forms/action-forms";
import { MemberStatus, RoleBadge, TeamTabs } from "@/components/team/bits";
import { formatDate, timeAgo } from "@/lib/format";
import { requireActor } from "@/server/auth/current";
import { listTeam } from "@/server/services/team";
import { revokeInviteAction } from "./actions";

export const metadata = { title: "Team & Roles" };

export default async function TeamPage() {
  const actor = await requireActor("team.view");
  const { members, invitations, roles } = await listTeam(actor);
  const canManage = actor.permissions.has("team.manage");
  const canRoles = actor.permissions.has("roles.manage");
  const active = members.filter((m) => m.status === "ACTIVE");
  const addBtn = canManage && <ButtonLink href="/team/invite" icon={<Plus className="size-5" />}>Add Member</ButtonLink>;
  const access = (m: (typeof members)[number]) => (m.allProperties ? "All properties" : `${m._count.propertyAccess} ${m._count.propertyAccess === 1 ? "property" : "properties"}`);

  const invites = invitations.length > 0 && (
    <Card>
      <CardHeader title={`Pending invitations (${invitations.length})`} />
      <ul className="divide-y divide-lavender-200">
        {invitations.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-warning-50 text-warning-600"><Mail className="size-5" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium text-navy-900">{i.fullName ?? i.email}</span><span className="block truncate text-sm text-muted">{i.fullName ? `${i.email} · ` : ""}{i.role.name} · expires {formatDate(i.expiresAt)}</span></span>
            {canManage && <ActionButton action={revokeInviteAction.bind(null, i.id)} label="Cancel" variant="secondary" />}
          </li>
        ))}
      </ul>
    </Card>
  );

  return (
    <Screen title="Team & Roles" mobileTitle="Team" subtitle="Invite staff and manage what they can do." actions={addBtn}>
      {/* ── Phone ── */}
      <div className="lg:hidden">
        <div className="mb-4 overflow-x-auto"><TeamTabs active="members" canRoles={canRoles} /></div>
        <ul className="space-y-3">
          {members.map((m) => (
            <li key={m.id}>
              <Link href={`/team/${m.id}`} className="flex items-center gap-3 rounded-3xl bg-lavender-100/80 px-3 py-3">
                <Avatar name={m.user.fullName} src={m.user.avatarUrl} size={48} round />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-semibold text-navy-900">{m.user.fullName}{m.userId === actor.userId && <span className="text-sm font-normal text-muted"> (you)</span>}</span>
                  <span className="block truncate text-sm text-muted">{m.title ?? m.role.name} · {access(m)}</span>
                </span>
                <MemberStatus status={m.status} />
                <ChevronRight className="size-5 text-subtle" />
              </Link>
            </li>
          ))}
        </ul>
        {invites && <div className="mt-6">{invites}</div>}
        {canManage && <Fab href="/team/invite" label="Invite team member" />}
      </div>

      {/* ── Desktop ── */}
      <div className="hidden lg:block">
        <div className="mb-6"><TeamTabs active="members" canRoles={canRoles} /></div>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard compact icon={Users} tone="violet" label="Team members" value={String(members.length)} />
          <StatCard compact icon={UserCheck} tone="green" label="Active" value={String(active.length)} />
          <StatCard compact icon={Clock} tone="amber" label="Pending invitations" value={String(invitations.length)} />
          <StatCard compact icon={ShieldCheck} tone="blue" label="Roles" value={String(roles.length)} caption={canRoles ? <Link href="/team/roles" className="text-coral-600">Manage roles →</Link> : undefined} />
        </div>
        <Card className="mt-6">
          <CardHeader title={`Team Members (${members.length})`} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted [&>th]:pb-3 [&>th]:font-normal"><th>Member</th><th>Role</th><th>Phone</th><th>Property access</th><th>Last active</th><th>Status</th><th /></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="border-t border-lavender-200 [&>td]:py-3 [&>td]:pr-3">
                    <td><Link href={`/team/${m.id}`} className="flex items-center gap-3 hover:opacity-80"><Avatar name={m.user.fullName} src={m.user.avatarUrl} size={40} round /><span><span className="block font-medium text-navy-900">{m.user.fullName}{m.userId === actor.userId && <span className="font-normal text-muted"> (you)</span>}</span><span className="block text-xs text-muted">{m.user.email}</span></span></Link></td>
                    <td><RoleBadge name={m.role.name} />{m.title && m.title !== m.role.name && <span className="mt-1 block text-xs text-muted">{m.title}</span>}</td>
                    <td className="whitespace-nowrap text-navy-900">{m.user.phone ?? "—"}</td>
                    <td className="text-navy-900">{access(m)}</td>
                    <td className="whitespace-nowrap text-muted">{m.user.lastLoginAt ? timeAgo(m.user.lastLoginAt) : "Never"}</td>
                    <td><MemberStatus status={m.status} /></td>
                    <td className="text-right"><Link href={`/team/${m.id}`} className="text-coral-600">View →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        {invites && <div className="mt-6">{invites}</div>}
        {members.some((m) => m.status === "DEACTIVATED") && <p className="mt-4 flex items-center gap-2 text-sm text-muted"><UserX className="size-4" />Inactive members can&apos;t sign in. Open one to reactivate them.</p>}
      </div>
    </Screen>
  );
}
