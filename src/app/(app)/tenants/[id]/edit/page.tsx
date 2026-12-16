import { notFound } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { TenantForm } from "@/components/forms/tenant-form";
import { kigaliToday } from "@/lib/dates";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getTenant } from "@/server/services/tenants";
import { updateTenantAction } from "../../actions";

export const metadata = { title: "Edit Tenant" };

export default async function EditTenantPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("tenants.manage");
  const { id } = await params;
  const data = await getTenant(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const t = data.tenant;
  return (
    <Screen title={`Edit ${t.fullName}`} subtitle={t.code} back={`/tenants/${id}`} mobileSearch={false}>
      <TenantForm
        mode="edit"
        action={updateTenantAction.bind(null, id)}
        photoUrl={t.photoUrl}
        today={kigaliToday().toISOString().slice(0, 10)}
        submitLabel="Save Changes"
        initial={{
          fullName: t.fullName, phone: t.phone, email: t.email ?? "", nationalIdNumber: actor.permissions.has("tenants.view_sensitive") ? (t.nationalIdNumber ?? "") : "", occupation: t.occupation ?? "",
          emergencyContactName: t.emergencyContactName ?? "", emergencyContactPhone: t.emergencyContactPhone ?? "", notes: t.notes ?? "",
        }}
      />
    </Screen>
  );
}
