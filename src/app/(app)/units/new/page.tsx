import { Screen } from "@/components/layout/screen";
import { UnitForm } from "@/components/forms/unit-form";
import { requireActor } from "@/server/auth/current";
import { listPropertyOptions } from "@/server/services/dashboard";
import { createUnitsAction } from "../actions";

export const metadata = { title: "Add Unit" };

export default async function NewUnitPage({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const actor = await requireActor("units.manage");
  const [{ property }, properties] = await Promise.all([searchParams, listPropertyOptions(actor)]);
  const chosen = properties.find((p) => p.id === property);
  return (
    <Screen title="Add Unit" subtitle={chosen ? `New unit in ${chosen.name}` : "Add one unit, or several similar ones at once."} back={chosen ? `/properties/${chosen.id}` : "/units"} mobileSearch={false}>
      <UnitForm
        mode="create"
        action={createUnitsAction}
        properties={properties}
        initial={{ propertyId: chosen?.id ?? (properties.length === 1 ? properties[0].id : ""), rentAmount: chosen?.rentMin ? String(chosen.rentMin) : "" }}
        submitLabel="Save Unit"
      />
    </Screen>
  );
}
