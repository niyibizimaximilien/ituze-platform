import { Screen } from "@/components/layout/screen";
import { Card, CardHeader } from "@/components/ui/card";
import { PasswordForm, ProfileForm } from "@/components/forms/settings-forms";
import { requireActor } from "@/server/auth/current";
import { getAccount } from "@/server/services/settings";
import { changePasswordAction, updateProfileAction } from "../actions";

export const metadata = { title: "Account Settings" };

export default async function ProfilePage() {
  const actor = await requireActor();
  const { user, roleName } = await getAccount(actor);
  const profile = <ProfileForm action={updateProfileAction} email={user.email} initial={{ fullName: user.fullName, phone: user.phone ?? "", avatarUrl: user.avatarUrl }} />;
  return (
    <Screen title="Account Settings" mobileTitle="Account" subtitle={`${roleName} · ${user.email}`} back="/settings" mobileSearch={false}>
      <div className="space-y-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
        <Card><CardHeader title="My Profile" />{profile}</Card>
        <Card><CardHeader title="Change Password" /><PasswordForm action={changePasswordAction} /></Card>
      </div>
    </Screen>
  );
}
