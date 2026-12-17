import { Screen } from "@/components/layout/screen";
import { Card } from "@/components/ui/card";
import { PreferencesForm } from "@/components/forms/settings-forms";
import { SettingsTabs } from "@/components/settings/bits";
import { requireActor } from "@/server/auth/current";
import { getPreferences } from "@/server/services/notifications";
import { savePreferencesAction } from "../actions";

export const metadata = { title: "Notification Preferences" };

export default async function NotificationPrefsPage() {
  const actor = await requireActor();
  const prefs = await getPreferences(actor);
  return (
    <Screen title="Notification Preferences" mobileTitle="Notifications" subtitle="Choose what updates you want to receive." back="/settings" mobileSearch={false}>
      <div className="mb-6 hidden lg:block"><SettingsTabs active="notifications" team={actor.permissions.has("team.view")} /></div>
      <Card><PreferencesForm action={savePreferencesAction} prefs={prefs} /></Card>
    </Screen>
  );
}
