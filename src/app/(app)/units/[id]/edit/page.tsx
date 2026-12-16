import { notFound } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { UnitForm } from "@/components/forms/unit-form";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getUnit } from "@/server/services/units";
import { updateUnitAction } from "../../actions";

export const metadata = { title: "Edit Unit" };

export default async function EditUnitPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("units.manage");
  const { id } = await params;
  const data = await getUnit(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const u = data.unit;
  const s = (n: number | null) => (n == null ? "" : String(n));
  return (
    <Screen title={`Edit Unit ${u.name}`} subtitle={u.property.name} back={`/units/${id}`} mobileSearch={false}>
      <UnitForm
        mode="edit"
        action={updateUnitAction.bind(null, id)}
        photoUrl={u.imageUrl}
        occupied={u.status === "OCCUPIED"}
        submitLabel="Save Changes"
        initial={{ name: u.name, floor: u.floor ?? "", section: u.section ?? "", unitType: u.unitType ?? "", bedrooms: s(u.bedrooms), bathrooms: s(u.bathrooms), sizeSqm: s(u.sizeSqm), rentAmount: String(u.rentAmount), status: u.status, description: u.description ?? "" }}
      />
    </Screen>
  );
}
