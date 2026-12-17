import { Badge } from "@/components/ui/badge";
import { PillTabs } from "@/components/ui/tabs";

export function MemberStatus({ status }: { status: string }) {
  return status === "ACTIVE" ? <span className="inline-flex items-center gap-1.5 text-sm text-navy-900"><span className="size-2 rounded-full bg-success-600" />Active</span>
    : status === "INVITED" ? <span className="inline-flex items-center gap-1.5 text-sm text-navy-900"><span className="size-2 rounded-full bg-warning-600" />Invited</span>
    : <span className="inline-flex items-center gap-1.5 text-sm text-muted"><span className="size-2 rounded-full bg-subtle" />Inactive</span>;
}

export function RoleBadge({ name }: { name: string }) {
  return <Badge tone="violet" className="whitespace-nowrap">{name}</Badge>;
}

export function TeamTabs({ active, canRoles }: { active: "members" | "roles"; canRoles: boolean }) {
  return <PillTabs items={[{ label: "Team Members", href: "/team", active: active === "members" }, ...(canRoles ? [{ label: "Roles & Permissions", href: "/team/roles", active: active === "roles" }] : [])]} />;
}

const ACTIONS: Record<string, string> = {
  "auth.login": "Signed in", "auth.password_change": "Changed password", "payment.record": "Recorded a payment", "payment.verify": "Verified a payment", "payment.reject": "Rejected a payment", "payment.reverse": "Reversed a payment",
  "lease.create": "Created a lease", "lease.approve": "Approved a lease", "lease.renew": "Renewed a lease", "lease.terminate": "Ended a lease", "lease.update": "Edited a lease",
  "tenant.create": "Added a tenant", "tenant.update": "Edited a tenant", "property.create": "Added a property", "property.update": "Edited a property", "unit.create": "Added units", "unit.update": "Edited a unit",
  "maintenance.create": "Logged a repair", "maintenance.assign": "Assigned a repair", "maintenance.status": "Updated a repair", "maintenance.photos": "Added repair photos",
  "expense.create": "Recorded an expense", "expense.approved": "Approved an expense", "expense.rejected": "Rejected an expense", "expense.void": "Voided an expense", "expense.update": "Edited an expense",
  "member.invite": "Invited a team member", "member.update": "Changed a team member", "member.deactivate": "Deactivated a team member", "member.reactivate": "Reactivated a team member", "member.join": "Joined the team",
  "role.create": "Created a role", "role.update": "Edited a role", "role.delete": "Deleted a role", "org.update": "Edited organization details", "org.settings": "Changed settings",
  "arrears.follow_up": "Logged a follow-up", "arrears.reminder": "Sent a reminder", "conversation.start": "Started a conversation", "user.profile": "Updated their profile",
};
export function activityLabel(action: string) {
  return ACTIONS[action] ?? action.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
