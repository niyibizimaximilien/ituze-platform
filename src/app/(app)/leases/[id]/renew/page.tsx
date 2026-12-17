import { notFound, redirect } from "next/navigation";
import { Screen } from "@/components/layout/screen";
import { RenewForm } from "@/components/forms/lease-forms";
import { addDays } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { NotFoundError } from "@/server/auth/context";
import { requireActor } from "@/server/auth/current";
import { addMonthsClamped, toDateOnly } from "@/server/domain/rent";
import { getLease } from "@/server/services/leases";
import { renewLeaseAction } from "../../actions";

export const metadata = { title: "Renew Lease" };

export default async function RenewLeasePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("leases.manage");
  const { id } = await params;
  const data = await getLease(actor, id).catch((e) => (e instanceof NotFoundError ? null : Promise.reject(e)));
  if (!data) notFound();
  const l = data.lease;
  if (l.renewedTo || (l.status !== "ACTIVE" && l.status !== "EXPIRED")) redirect(`/leases/${id}`);
  const start = addDays(toDateOnly(l.endDate), 1);
  const end = addDays(addMonthsClamped(start, 12), -1);
  return (
    <Screen title="Renew Lease" subtitle={`${l.tenant.fullName} · ${l.property.name} · Unit ${l.unit.name} · current lease ends ${formatDate(l.endDate)}`} back={`/leases/${id}`} mobileSearch={false}>
      <RenewForm
        action={renewLeaseAction.bind(null, id)}
        startsOn={formatDate(start)}
        initial={{ endDate: end.toISOString().slice(0, 10), rentAmount: String(l.rentAmount), gracePeriodDays: String(l.gracePeriodDays), terms: l.terms ?? "" }}
      />
    </Screen>
  );
}
