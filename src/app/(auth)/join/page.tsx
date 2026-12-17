import Link from "next/link";
import { getTenantLink } from "@/server/services/tenant-access";
import { AuthFrame } from "../auth-frame";
import { JoinPortalForm } from "../forms";

export const metadata = { title: "Open your tenant account" };

/** Where a tenant lands from the link their property manager shared. */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const link = token ? await getTenantLink(token) : null;
  if (!link || !token) {
    return (
      <AuthFrame title="Link expired" footer={<Link href="/login" className="font-medium text-coral-500">Go to sign in</Link>}>
        <p className="rounded-2xl bg-danger-50 px-4 py-3 text-danger-600">This link is invalid, already used or expired. Ask your property manager to send you a new one.</p>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      title={`Muraho, ${link.fullName.split(" ")[0]}`}
      subtitle={`${link.orgName} invited you to your tenant account${link.place ? ` for ${link.place}` : ""}. Pay rent, get receipts, report repairs and message your manager.`}
      footer={<>Already set your password? <Link href="/login" className="font-medium text-coral-500">Sign in</Link></>}
    >
      <JoinPortalForm token={token} signInWith={link.signInWith} />
    </AuthFrame>
  );
}
