import { Screen } from "@/components/layout/screen";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/misc";
import { OrganizationForm, RentRulesForm } from "@/components/forms/settings-forms";
import { requireActor } from "@/server/auth/current";
import { getAccount } from "@/server/services/settings";
import { updateOrganizationAction, updateRentRulesAction } from "../actions";

export const metadata = { title: "Property Preferences" };

export default async function OrganizationPage() {
  const actor = await requireActor();
  const { org, settings } = await getAccount(actor);
  const canEdit = actor.permissions.has("org.manage");
  const initial = { name: org.name, businessType: org.businessType ?? "", email: org.email ?? "", phone: org.phone ?? "", address: org.address ?? "", district: org.district ?? "", sector: org.sector ?? "", city: org.city ?? "", ...(org.logoUrl ? { logoUrl: org.logoUrl } : {}) };
  return (
    <Screen title="Property Preferences" mobileTitle="Preferences" subtitle="Organization details and the rules new leases start from." back="/settings" mobileSearch={false}>
      {!canEdit && <Notice tone="info">Only an admin can change these.</Notice>}
      <div className="space-y-6 xl:grid xl:grid-cols-[1.5fr_1fr] xl:items-start xl:gap-6 xl:space-y-0">
        <Card><CardHeader title="Organization Details" /><OrganizationForm action={updateOrganizationAction} initial={initial} canEdit={canEdit} /></Card>
        <Card><CardHeader title="Rent Rules" /><RentRulesForm action={updateRentRulesAction} initial={{ gracePeriodDays: settings.gracePeriodDays }} canEdit={canEdit} /></Card>
      </div>
    </Screen>
  );
}
