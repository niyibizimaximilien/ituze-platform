import { Screen } from "@/components/layout/screen";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { PaymentDetailsForm } from "@/components/forms/settings-forms";
import { SettingsTabs } from "@/components/settings/bits";
import { requireActor } from "@/server/auth/current";
import { getAccount } from "@/server/services/settings";
import { updatePaymentDetailsAction } from "../actions";

export const metadata = { title: "Payment Settings" };

export default async function PaymentSettingsPage() {
  const actor = await requireActor();
  const { settings } = await getAccount(actor);
  const canEdit = actor.permissions.has("org.manage");
  const initial = Object.fromEntries(Object.entries(settings.payment).map(([k, v]) => [k, v ?? ""]));
  return (
    <Screen title="Payment Settings" mobileTitle="Payment Methods" subtitle="Where tenants pay rent. Printed on every receipt." back="/settings" mobileSearch={false}>
      <div className="mb-6 hidden lg:block"><SettingsTabs active="payments" team={actor.permissions.has("team.view")} /></div>
      {!canEdit && <Notice tone="info">Only an admin can change these.</Notice>}
      <Card><CardHeader title="How tenants pay you" /><PaymentDetailsForm action={updatePaymentDetailsAction} initial={initial} canEdit={canEdit} /></Card>
    </Screen>
  );
}
