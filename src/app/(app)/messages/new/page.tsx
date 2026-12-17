import { Screen } from "@/components/layout/screen";
import { NewConversationForm } from "@/components/messages/composer";
import { requireActor } from "@/server/auth/current";
import { messageOptions } from "@/server/services/messages";
import { startConversationAction } from "../actions";

export const metadata = { title: "New Message" };

export default async function NewMessagePage({ searchParams }: { searchParams: Promise<{ tenant?: string; team?: string }> }) {
  const actor = await requireActor("messages.use");
  const [sp, opts] = await Promise.all([searchParams, messageOptions(actor)]);
  const tenantId = opts.tenants.some((t) => t.id === sp.tenant) ? sp.tenant : undefined;
  return (
    <Screen title="New Message" subtitle="Write to a tenant or to your team." back={tenantId ? `/tenants/${tenantId}` : "/messages"} mobileSearch={false}>
      <NewConversationForm action={startConversationAction} tenants={opts.tenants} staff={opts.staff} initial={{ to: sp.team ? "team" : tenantId ? "tenant" : undefined, tenantId }} />
    </Screen>
  );
}
