import Link from "next/link";
import { checkPasswordResetToken } from "@/server/services/auth";
import { AuthFrame } from "../auth-frame";
import { ResetPasswordForm } from "../forms";

export const metadata = { title: "Reset password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const valid = token ? await checkPasswordResetToken(token) : false;
  return (
    <AuthFrame title="Set a new password" footer={<Link href="/login" className="font-medium text-coral-500">Back to sign in</Link>}>
      {valid && token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-4">
          <p className="rounded-2xl bg-danger-50 px-4 py-3 text-danger-600">This reset link is invalid or has expired.</p>
          <Link href="/forgot-password" className="font-medium text-coral-500">Request a new link</Link>
        </div>
      )}
    </AuthFrame>
  );
}
