import { Screen } from "@/components/layout/screen";
import { RequestForm } from "@/components/forms/maintenance-forms";
import { requireActor } from "@/server/auth/current";
import { requestFormOptions } from "@/server/services/maintenance";
import { createRequestAction } from "../actions";

export const metadata = { title: "New Maintenance Request" };

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ unit?: string; property?: string }> }) {
  const actor = await requireActor("maintenance.create");
  const [sp, { properties, units }] = await Promise.all([searchParams, requestFormOptions(actor)]);
  const unit = units.find((u) => u.id === sp.unit);
  const initial: Record<string, string> = unit ? { propertyId: unit.propertyId, unitId: unit.id } : properties.some((p) => p.id === sp.property) ? { propertyId: sp.property! } : {};
  return (
    <Screen title="New Maintenance Request" mobileTitle="New Request" subtitle="Log a repair for a unit or a shared area." back={unit ? `/units/${unit.id}` : "/maintenance"} mobileSearch={false}>
      <RequestForm action={createRequestAction} properties={properties} units={units} initial={initial} />
    </Screen>
  );
}
