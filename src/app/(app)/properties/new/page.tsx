import { Screen } from "@/components/layout/screen";
import { PropertyForm } from "@/components/forms/property-form";
import { requireActor } from "@/server/auth/current";
import { listPropertyTypes } from "@/server/services/properties";
import { createPropertyAction } from "../actions";

export const metadata = { title: "Add Property" };

export default async function NewPropertyPage() {
  const actor = await requireActor("properties.manage");
  const types = await listPropertyTypes(actor);
  return (
    <Screen title="Add Property" subtitle="Register a building. Units and tenants come next." back="/properties" mobileSearch={false}>
      <PropertyForm action={createPropertyAction} types={types} submitLabel="Save Property" />
    </Screen>
  );
}
