import { Screen } from "@/components/layout/screen";
import { LeaseForm } from "@/components/forms/lease-forms";
import { orgSettings } from "@/server/services/settings";
import { kigaliToday } from "@/lib/dates";
import { requireActor } from "@/server/auth/current";
import { leaseFormOptions } from "@/server/services/leases";
import { createLeaseAction } from "../actions";

export const metadata = { title: "Create Lease" };

export default async function NewLeasePage({ searchParams }: { searchParams: Promise<{ tenant?: string; unit?: string }> }) {
  const actor = await requireActor("leases.manage");
  const [sp, { tenants, units }, settings] = await Promise.all([searchParams, leaseFormOptions(actor), orgSettings(actor.organizationId)]);
  const unit = units.find((u) => u.id === sp.unit);
  const initial: Record<string, string> = {
    gracePeriodDays: String(settings.gracePeriodDays),
    ...(tenants.some((t) => t.id === sp.tenant) ? { tenantId: sp.tenant! } : {}),
    ...(unit ? { unitId: unit.id, rentAmount: String(unit.rentAmount) } : {}),
  };
  return (
    <Screen title="Create Lease" subtitle="Put a tenant in a vacant unit and set their rent schedule." back={sp.tenant ? `/tenants/${sp.tenant}` : unit ? `/units/${unit.id}` : "/leases"} mobileSearch={false}>
      <LeaseForm action={createLeaseAction} tenants={tenants} units={units} initial={initial} today={kigaliToday().toISOString().slice(0, 10)} canApprove={actor.permissions.has("leases.approve")} />
    </Screen>
  );
}
