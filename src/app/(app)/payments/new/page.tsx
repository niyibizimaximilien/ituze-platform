import { Screen } from "@/components/layout/screen";
import { EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { PaymentForm } from "@/components/forms/payment-form";
import { Wallet } from "lucide-react";
import { kigaliToday } from "@/lib/dates";
import { requireActor } from "@/server/auth/current";
import { paymentFormOptions } from "@/server/services/payments";
import { recordPaymentAction } from "../actions";

export const metadata = { title: "Record Payment" };

export default async function RecordPaymentPage({ searchParams }: { searchParams: Promise<{ lease?: string }> }) {
  const actor = await requireActor("payments.record");
  const [sp, leases] = await Promise.all([searchParams, paymentFormOptions(actor)]);
  const lease = leases.find((l) => l.id === sp.lease);
  return (
    <Screen title="Record Payment" subtitle="Add a payment received from a tenant. It is applied to their rent schedule and a receipt is issued." back={lease ? `/leases/${lease.id}` : "/payments"} mobileSearch={false}>
      {leases.length === 0 ? (
        <EmptyState icon={Wallet} title="No leases to pay against" body="Rent can be recorded once a tenant has a lease." action={<ButtonLink href="/leases/new">Create Lease</ButtonLink>} />
      ) : (
        <PaymentForm action={recordPaymentAction} leases={leases} today={kigaliToday().toISOString().slice(0, 10)} initialLeaseId={lease?.id} canVerify={actor.permissions.has("payments.verify")} />
      )}
    </Screen>
  );
}
