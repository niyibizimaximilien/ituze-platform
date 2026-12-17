import Link from "next/link";
import { notFound } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { Notice } from "@/components/ui/misc";
import { ActionButton } from "@/components/forms/action-forms";
import { RoleForm } from "@/components/forms/team-forms";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getRole, permissionMatrix } from "@/server/services/team";
import { deleteRoleAction, resetRoleAction, saveRoleAction } from "../../actions";

export const metadata = { title: "Edit Role" };

export default async function RolePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; reset?: string }> }) {
  const actor = await requireActor("roles.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const data = await getRole(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const { role, granted, locked } = data;
  const members = role._count.memberships;
  return (
    <Screen title={role.name} mobileTitle="Role" subtitle={`${role.isSystem ? "Built-in role" : "Custom role"} · ${members} ${members === 1 ? "member" : "members"}`} back="/team/roles" mobileSearch={false}>
      {sp.saved && <Notice>Role saved. Members get the new rights on their next page.</Notice>}
      {sp.reset && <Notice>Role put back to Ituze&apos;s defaults.</Notice>}
      {locked && <Notice tone="info">The Admin role always has every permission, so it can&apos;t be edited.</Notice>}
      <div className="lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
        <RoleForm action={saveRoleAction.bind(null, role.id)} matrix={permissionMatrix()} locked={locked}
          initial={{ name: role.name, description: role.description ?? "", permissions: [...granted] }} submitLabel="Save Role" />
      </div>
      {!locked && (
        <div className="mt-6 flex flex-wrap items-center gap-4">
          {role.isSystem && <ActionButton action={resetRoleAction.bind(null, role.id)} label="Reset to defaults" variant="secondary" />}
          {!role.isSystem && (members === 0 && role._count.invitations === 0
            ? <ActionButton action={deleteRoleAction.bind(null, role.id)} label="Delete role" variant="outline" />
            : <p className="text-sm text-muted">To delete this role, first move its members to another role on <Link href="/team" className="text-coral-600">Team</Link>.</p>)}
        </div>
      )}
    </Screen>
  );
}
