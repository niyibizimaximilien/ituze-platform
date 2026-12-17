import Link from "next/link";
import { ChevronRight, Lock, Plus, Shield } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { ButtonLink } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { Fab, Notice } from "@/components/ui/misc";
import { TeamTabs } from "@/components/team/bits";
import { requireActor } from "@/server/auth/current";
import { listRoles } from "@/server/services/team";
import { ALL_PERMISSIONS } from "@/server/auth/permissions";

export const metadata = { title: "Roles & Permissions" };

export default async function RolesPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const actor = await requireActor("roles.manage");
  const [roles, sp] = await Promise.all([listRoles(actor), searchParams]);
  const total = ALL_PERMISSIONS.length - 1; // minus tenant-portal permission
  const addBtn = <ButtonLink href="/team/roles/new" icon={<Plus className="size-5" />}>New Role</ButtonLink>;
  const cards = (
    <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {roles.map((r) => (
        <li key={r.id}>
          <Link href={`/team/roles/${r.id}`} className="flex h-full items-start gap-4 rounded-3xl bg-white/75 p-5 shadow-card transition-opacity hover:opacity-90">
            <IconTile icon={r.key === "owner" ? Lock : Shield} tone={r.isSystem ? "violet" : "coral"} />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-semibold text-navy-900">{r.name}</span>
              {r.description && <span className="block text-sm text-muted">{r.description}</span>}
              <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span>{r._count.memberships} {r._count.memberships === 1 ? "member" : "members"}</span>
                <span>{r.key === "owner" ? "Every permission" : `${r._count.permissions} of ${total} permissions`}</span>
                <span>{r.isSystem ? "Built-in" : "Custom"}</span>
              </span>
            </span>
            <ChevronRight className="size-5 text-subtle" />
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <Screen title="Roles & Permissions" mobileTitle="Roles" subtitle="Decide what each role can see and do." back="/team" actions={addBtn}>
      {sp.deleted && <Notice>Role deleted.</Notice>}
      <div className="mb-6 hidden lg:block"><TeamTabs active="roles" canRoles /></div>
      {cards}
      <Fab href="/team/roles/new" label="New role" />
    </Screen>
  );
}
