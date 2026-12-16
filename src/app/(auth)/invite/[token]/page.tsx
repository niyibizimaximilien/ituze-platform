import { getInvitation } from "@/server/services/auth";
import { AuthFrame } from "../../auth-frame";
import { AcceptInviteForm } from "../../forms";

export const metadata = { title: "Join your team" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await getInvitation(token);
  if (!inv) {
    return (
      <AuthFrame title="Invitation not valid">
        <p className="rounded-2xl bg-danger-50 px-4 py-3 text-danger-600">This invitation is invalid, already used or expired. Ask your administrator to send a new one.</p>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame title={`Join ${inv.organization.name}`} subtitle={`You've been invited as ${inv.role.name}.`}>
      <AcceptInviteForm token={token} email={inv.email} hasAccount={inv.hasAccount} fullName={inv.fullName} />
    </AuthFrame>
  );
}
