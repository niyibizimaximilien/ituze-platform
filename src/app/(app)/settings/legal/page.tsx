import { Screen } from "@/components/layout/screen";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Legal & Policies" };

/** Plain statements of how this app handles data, all true of the code as built. */
const POINTS: [string, string][] = [
  ["Your data stays yours", "Everything you record (properties, tenants, leases, payments, expenses, repairs) belongs to your organization. Other organizations on Ituze can never see it."],
  ["Who can see what", "Each team member only sees what their role allows, and staff limited to some properties only see those properties. You decide this on Team & Roles."],
  ["Passwords", "Passwords are never stored. Ituze keeps only a one-way hash (Argon2), so not even an admin can read them. Accounts lock for a while after repeated wrong passwords."],
  ["Tenant ID numbers", "National ID numbers are shown masked to anyone without the “See full national ID numbers” permission."],
  ["A record of changes", "Payments, leases, expenses, repairs, settings and team changes are written to an audit log with who did it and when. Payments are never deleted: a mistake is reversed, and the original stays."],
  ["Files and photos", "Photos and receipts are private. They are served only to signed-in members of your organization."],
  ["Messages to tenants", "WhatsApp and SMS buttons open your own phone's app with the text filled in. Ituze doesn't send anything to tenants on its own."],
];

export default async function LegalPage() {
  return (
    <Screen title="Legal & Policies" mobileTitle="Legal" subtitle="How Ituze keeps your organization's data." back="/settings" mobileSearch={false}>
      <Card>
        <ul className="space-y-5">
          {POINTS.map(([t, b]) => <li key={t}><p className="font-semibold text-navy-900">{t}</p><p className="mt-1 text-[15px] text-muted">{b}</p></li>)}
        </ul>
      </Card>
    </Screen>
  );
}
