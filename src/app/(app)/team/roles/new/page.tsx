import { Screen } from "@/components/layout/screen";
import { RoleForm } from "@/components/forms/team-forms";
import { requireActor } from "@/server/auth/current";
import { permissionMatrix } from "@/server/services/team";
import { saveRoleAction } from "../../actions";

export const metadata = { title: "New Role" };

export default async function NewRolePage() {
  await requireActor("roles.manage");
  return (
    <Screen title="New Role" subtitle="For example an Agent who shows units and registers tenants." back="/team/roles" mobileSearch={false}>
      <div className="lg:rounded-[1.75rem] lg:bg-white/70 lg:p-8 lg:shadow-card">
        <RoleForm action={saveRoleAction.bind(null, null)} matrix={permissionMatrix()} initial={{ name: "", description: "", permissions: ["dashboard.view", "properties.view", "units.view", "tenants.view"] }} submitLabel="Create Role" />
      </div>
    </Screen>
  );
}
