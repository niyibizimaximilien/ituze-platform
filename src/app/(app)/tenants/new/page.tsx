import { Screen } from "@/components/layout/screen";
import { TenantForm } from "@/components/forms/tenant-form";
import { kigaliToday } from "@/lib/dates";
import { requireActor } from "@/server/auth/current";
import { listAssignableUnits } from "@/server/services/units";
import { createTenantAction } from "../actions";

export const metadata = { title: "Add Tenant" };

export default async function NewTenantPage({ searchParams }: { searchParams: Promise<{ unit?: string }> }) {
  const actor = await requireActor("tenants.manage");
  const canLease = actor.permissions.has("leases.manage");
  const [{ unit }, units] = await Promise.all([searchParams, canLease ? listAssignableUnits(actor) : Promise.resolve([])]);
  const preset = units.find((u) => u.id === unit);
  return (
    <Screen title="Add Tenant" subtitle="Register a tenant and, if they're moving in, start their lease." back={preset ? `/units/${preset.id}` : "/tenants"} mobileSearch={false}>
      <TenantForm
        mode="create"
        action={createTenantAction}
        units={units}
        canLease={canLease}
        today={kigaliToday().toISOString().slice(0, 10)}
        initial={preset ? { unitId: preset.id, rentAmount: String(preset.rentAmount) } : {}}
        submitLabel="Save Tenant"
      />
    </Screen>
  );
}
