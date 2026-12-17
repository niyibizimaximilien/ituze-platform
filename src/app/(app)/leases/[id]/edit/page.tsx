import { notFound, redirect } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { LeaseTermsForm } from "@/components/forms/lease-forms";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { getLease } from "@/server/services/leases";
import { updateLeaseTermsAction } from "../../actions";

export const metadata = { title: "Edit Lease" };

export default async function EditLeasePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("leases.manage");
  const { id } = await params;
  const data = await getLease(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const l = data.lease;
  if (l.status !== "ACTIVE" && l.status !== "PENDING_APPROVAL") redirect(`/leases/${id}`);
  return (
    <Screen title="Edit Lease" subtitle={`${l.code} · ${l.tenant.fullName} · ${l.property.name} · Unit ${l.unit.name}`} back={`/leases/${id}`} mobileSearch={false}>
      <LeaseTermsForm
        action={updateLeaseTermsAction.bind(null, id)}
        initial={{ depositAmount: String(l.depositAmount), gracePeriodDays: String(l.gracePeriodDays), occupants: String(l.occupants), terms: l.terms ?? "" }}
      />
    </Screen>
  );
}
