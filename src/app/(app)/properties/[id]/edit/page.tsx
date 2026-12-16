import { notFound } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { PropertyForm } from "@/components/forms/property-form";
import { requireActor } from "@/server/auth/current";
import { NotFoundError } from "@/server/auth/context";
import { getProperty, listPropertyTypes } from "@/server/services/properties";
import { updatePropertyAction } from "../../actions";
import { ArchiveProperty } from "./archive";

export const metadata = { title: "Edit Property" };

export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("properties.manage");
  const { id } = await params;
  const [data, types] = await Promise.all([getProperty(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e))), listPropertyTypes(actor)]);
  if (!data) notFound();
  const p = data.property;
  const str = (n: number | null) => (n == null ? "" : String(n));
  return (
    <Screen title="Edit Property" subtitle={`${p.name} · ${p.code}`} back={`/properties/${id}`} mobileSearch={false}>
      <PropertyForm
        action={updatePropertyAction.bind(null, id)}
        types={types}
        photoUrl={p.coverImageUrl}
        submitLabel="Save Changes"
        initial={{ name: p.name, address: p.address ?? "", district: p.district ?? "", sector: p.sector ?? "", description: p.description ?? "", propertyTypeId: p.propertyTypeId ?? "", plannedUnits: str(p.plannedUnits), rentMin: str(p.rentMin), rentMax: str(p.rentMax) }}
      />
      {actor.permissions.has("properties.archive") && <ArchiveProperty id={id} />}
    </Screen>
  );
}
